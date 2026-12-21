import path from "node:path";
import sharp from "sharp";

const MAX_DIMENSION = 1200;
const WEBP_QUALITY = 80;

/**
 * Convert an image buffer to an optimized WebP buffer (max 1200x1200, quality 80).
 */
export async function optimizeImageToWebP(buffer) {
  if (!buffer || buffer.length === 0) {
    throw new Error("Image buffer is empty.");
  }

  let webpBuffer;
  try {
    webpBuffer = await sharp(buffer)
      .rotate()
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: WEBP_QUALITY,
        effort: 4,
      })
      .toBuffer();
  } catch (primaryErr) {
    console.warn("Primary Sharp conversion with rotate failed, trying fallback:", primaryErr.message);
    webpBuffer = await sharp(buffer)
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  }

  return {
    buffer: webpBuffer,
    originalKb: Math.round(buffer.length / 1024),
    optimizedKb: Math.round(webpBuffer.length / 1024),
  };
}

/**
 * Create a clean unique WebP filename from an original name or slug.
 */
export function makeWebpFilename(sourceName = "product-image") {
  const ext = path.extname(sourceName);
  const cleanBase =
    path
      .basename(sourceName, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .replace(/_+/g, "_")
      .slice(0, 36) || "product";
  return `${Date.now()}-${cleanBase}.webp`;
}

/**
 * Reject local/private hostnames to avoid SSRF when fetching external image URLs.
 */
function assertPublicHttpUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid image URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Invalid image URL. Must start with http:// or https://");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error("Private or local network URLs are not allowed.");
  }
  return parsed.toString();
}

/**
 * Download an external image URL into a Buffer with timeout and content-type validation.
 */
export async function downloadImageBuffer(imageUrl, timeoutMs = 15000) {
  const safeUrl = assertPublicHttpUrl(imageUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(safeUrl, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });

    if (res.url) {
      assertPublicHttpUrl(res.url);
    }

    if (!res.ok) {
      throw new Error(`Image server responded with HTTP ${res.status}`);
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType && !contentType.startsWith("image/") && !contentType.includes("octet-stream")) {
      throw new Error(`URL did not return an image (content-type: ${contentType})`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length === 0) {
      throw new Error("Downloaded image is empty.");
    }
    if (buffer.length > 25 * 1024 * 1024) {
      throw new Error("Downloaded image exceeds 25MB limit.");
    }

    return buffer;
  } finally {
    clearTimeout(timer);
  }
}
