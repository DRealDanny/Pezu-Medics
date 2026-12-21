import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getProducts, saveProducts, saveUploadedImage } from "@/lib/storage";
import {
  downloadImageBuffer,
  optimizeImageToWebP,
  makeWebpFilename,
} from "@/lib/image-processing";
import {
  getImageCandidatesManifest,
  saveImageCandidatesManifest,
  fetchSerperImageCandidates,
} from "@/lib/image-candidates-storage";
import { getVariantGroupKey, buildSearchQuery } from "@/lib/product-grouping";

/**
 * POST /api/admin/image-approval
 * Optimizes an approved image (URL or uploaded file) to WebP, saves it once to storage,
 * and applies it to all specified productIds in a single atomic catalog update.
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
      const fallbackUrl = String(body?.fallbackUrl || "").trim();
      sourceFilename = groupKey || "product-image";

      if (!imageUrl) {
        return NextResponse.json({ error: "imageUrl is required." }, { status: 400 });
      }

      try {
        rawBuffer = await downloadImageBuffer(imageUrl);
      } catch (primaryErr) {
        if (fallbackUrl && fallbackUrl !== imageUrl) {
          console.warn(`Primary download failed (${primaryErr.message}), using fallback thumbnail.`);
          rawBuffer = await downloadImageBuffer(fallbackUrl);
        } else {
          throw primaryErr;
        }
      }
    }

    const idSet = new Set(productIds.map((id) => String(id)));
    if (idSet.size === 0) {
      return NextResponse.json({ error: "At least one productId is required." }, { status: 400 });
    }

    const optimized = await optimizeImageToWebP(rawBuffer);
    const filename = makeWebpFilename(sourceFilename);
    const publicUrl = await saveUploadedImage({
      filename,
      buffer: optimized.buffer,
      contentType: "image/webp",
    });

    const products = await getProducts();
    let updatedCount = 0;

    const updatedProducts = products.map((product) => {
      if (idSet.has(String(product.id))) {
        updatedCount += 1;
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

    await saveProducts(updatedProducts);

    if (groupKey) {
      const manifest = await getImageCandidatesManifest();
      const existingGroup = manifest.groups[groupKey] || {};
      const remainingMissing = updatedProducts.filter(
        (p) => getVariantGroupKey(p.name) === groupKey && (!p.image || !p.image.trim())
      );

      if (remainingMissing.length > 0) {
        const nextTarget = remainingMissing[0];
        const nextQuery = buildSearchQuery(nextTarget.name, nextTarget.category);
        let nextCandidates = existingGroup.candidates || [];

        if ((process.env.SERPER_API_KEY || "").trim()) {
          try {
            nextCandidates = await fetchSerperImageCandidates(nextQuery, 6);
          } catch (fetchErr) {
            console.warn("Could not auto-fetch leftover variant candidates:", fetchErr.message);
          }
        }

        manifest.groups[groupKey] = {
          ...existingGroup,
          query: nextQuery,
          candidates: nextCandidates,
          fetchedAt: new Date().toISOString(),
          status: nextCandidates.length > 0 ? "ready" : "pending",
          approvedUrl: null,
          approvedAt: null,
        };
      } else {
        manifest.groups[groupKey] = {
          ...existingGroup,
          status: "approved",
          approvedUrl: publicUrl,
          approvedAt: new Date().toISOString(),
        };
      }
      await saveImageCandidatesManifest(manifest);
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      updatedCount,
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
