import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getProducts, saveProducts, saveUploadedImage } from "@/lib/storage";
import {
  downloadImageBuffer,
  optimizeImageToWebP,
  makeWebpFilename,
} from "@/lib/image-processing";
import {
  getImageApprovalState,
  saveImageApprovalState,
  fetchSerperImageCandidates,
} from "@/lib/image-candidates-storage";
import { getVariantGroupKey, buildSearchQuery, normalizeText } from "@/lib/product-grouping";

/**
 * POST /api/admin/image-approval
 * Optimizes an approved image (URL or uploaded file) to WebP, saves it once to storage,
 * and updates all specified productIds in parallel. Never rewrites the 2MB candidates file.
 */
export async function POST(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please sign in to the CMS." }, { status: 401 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let groupKey = "";
    let productIds = [];
    let imageUrl = "";
    let fallbackUrl = "";
    let rawBuffer = null;
    let sourceFilename = "product-image";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      groupKey = String(formData.get("groupKey") || "").trim();
      const rawIds = String(formData.get("productIds") || "[]");
      try {
        productIds = JSON.parse(rawIds);
      } catch {
        productIds = [];
      }
      const file = formData.get("file");
      if (!file || typeof file === "string") {
        return NextResponse.json({ error: "No image file provided." }, { status: 400 });
      }
      rawBuffer = Buffer.from(await file.arrayBuffer());
      sourceFilename = file.name || groupKey || "product-image";
    } else {
      const body = await request.json();
      groupKey = String(body?.groupKey || "").trim();
      productIds = Array.isArray(body?.productIds) ? body.productIds : [];
      imageUrl = String(body?.imageUrl || "").trim();
      fallbackUrl = String(body?.fallbackUrl || "").trim();
      sourceFilename = groupKey || "product-image";

      if (!imageUrl) {
        return NextResponse.json({ error: "imageUrl is required." }, { status: 400 });
      }
    }

    const idSet = new Set(productIds.map((id) => String(id)));
    if (idSet.size === 0) {
      return NextResponse.json({ error: "At least one productId is required." }, { status: 400 });
    }

    async function processAndUploadImage() {
      let buf = rawBuffer;
      if (!buf) {
        try {
          buf = await downloadImageBuffer(imageUrl);
        } catch (primaryErr) {
          if (fallbackUrl && fallbackUrl !== imageUrl) {
            console.warn(`Primary download failed (${primaryErr.message}), using fallback thumbnail.`);
            buf = await downloadImageBuffer(fallbackUrl);
          } else {
            throw primaryErr;
          }
        }
      }
      const optimized = await optimizeImageToWebP(buf);
      const filename = makeWebpFilename(sourceFilename);
      const publicUrl = await saveUploadedImage({
        filename,
        buffer: optimized.buffer,
        contentType: "image/webp",
      });
      return { publicUrl, optimized };
    }

    // Run catalog read + lightweight state read + image download/WebP/upload in parallel
    const [products, approvalState, uploadResult] = await Promise.all([
      getProducts(),
      groupKey ? getImageApprovalState() : Promise.resolve(null),
      processAndUploadImage(),
    ]);

    const { publicUrl, optimized } = uploadResult;
    let updatedCount = 0;
    const updatedProductIds = [];

    const updatedProducts = products.map((product) => {
      if (idSet.has(String(product.id))) {
        updatedCount += 1;
        updatedProductIds.push(product.id);
        return {
          ...product,
          image: publicUrl,
        };
      }
      return product;
    });

    if (updatedCount === 0) {
      return NextResponse.json({ error: "No matching products found to update." }, { status: 404 });
    }

    let leftoverDisplayName = null;
    let leftoverQuery = null;
    let leftoverCandidates = null;
    let remainingMissingCount = 0;

    if (groupKey && approvalState) {
      const remainingMissing = updatedProducts.filter(
        (p) => getVariantGroupKey(p.name) === groupKey && (!p.image || !p.image.trim())
      );
      remainingMissingCount = remainingMissing.length;

      if (remainingMissing.length > 0) {
        const nextTarget = remainingMissing[0];
        leftoverDisplayName = normalizeText(nextTarget.name);
        leftoverQuery = buildSearchQuery(nextTarget.name, nextTarget.category);

        if ((process.env.SERPER_API_KEY || "").trim()) {
          try {
            leftoverCandidates = await fetchSerperImageCandidates(leftoverQuery, 6);
          } catch (fetchErr) {
            console.warn("Could not auto-fetch leftover variant candidates:", fetchErr.message);
          }
        }

        approvalState.groups[groupKey] = {
          ...(approvalState.groups[groupKey] || {}),
          skipped: false,
          query: leftoverQuery,
          ...(leftoverCandidates ? { candidates: leftoverCandidates } : {}),
          fetchedAt: new Date().toISOString(),
        };

        await Promise.all([saveProducts(updatedProducts), saveImageApprovalState(approvalState)]);
      } else if (approvalState.groups[groupKey]) {
        delete approvalState.groups[groupKey];
        await Promise.all([saveProducts(updatedProducts), saveImageApprovalState(approvalState)]);
      } else {
        await saveProducts(updatedProducts);
      }
    } else {
      await saveProducts(updatedProducts);
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      updatedCount,
      updatedProductIds,
      remainingMissingCount,
      leftoverDisplayName,
      leftoverQuery,
      leftoverCandidates,
      originalSize: `${optimized.originalKb} KB`,
      optimizedSize: `${optimized.optimizedKb} KB`,
    });
  } catch (error) {
    console.error("Image approval error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to approve and save image." },
      { status: 500 }
    );
  }
}
