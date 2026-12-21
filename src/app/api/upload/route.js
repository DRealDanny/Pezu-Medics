import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { saveUploadedImage } from "@/lib/storage";
import { optimizeImageToWebP, makeWebpFilename } from "@/lib/image-processing";

export async function POST(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please sign in to the CMS." }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    if (buffer.length === 0) {
      return NextResponse.json({ error: "Uploaded image file is empty." }, { status: 400 });
    }

    let optimized;
    try {
      optimized = await optimizeImageToWebP(buffer);
    } catch (conversionErr) {
      console.error("Image WebP conversion completely failed:", conversionErr);
      return NextResponse.json(
        {
          error: `Image conversion failed: ${conversionErr.message || "Invalid or unsupported image file"}. Please upload a standard image (PNG, JPG, JPEG, WEBP).`,
        },
        { status: 400 }
      );
    }

    const uniqueFilename = makeWebpFilename(file.name || "product-image");

    // Save to Vercel Blob (in cloud) or local disk (in dev)
    const publicUrl = await saveUploadedImage({
      filename: uniqueFilename,
      buffer: optimized.buffer,
      contentType: "image/webp",
    });

    return NextResponse.json({
      success: true,
      url: publicUrl,
      filename: uniqueFilename,
      format: "webp",
      originalSize: `${optimized.originalKb} KB`,
      optimizedSize: `${optimized.optimizedKb} KB`,
    });
  } catch (error) {
    console.error("File upload route error:", error);
    return NextResponse.json(
      { error: `Upload error: ${error.message || "Failed to process image."}` },
      { status: 500 }
    );
  }
}
