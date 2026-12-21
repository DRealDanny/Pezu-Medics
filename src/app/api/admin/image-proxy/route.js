import { verifyAdminSession } from "@/lib/auth";
import { downloadImageBuffer } from "@/lib/image-processing";

/**
 * GET /api/admin/image-proxy?url=...
 * Authenticated proxy so hotlink-protected external candidate thumbnails display reliably in the CMS.
 */
export async function GET(request) {
  if (!verifyAdminSession(request)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get("url");

  if (!targetUrl) {
    return new Response("Missing url parameter", { status: 400 });
  }

  try {
    const buffer = await downloadImageBuffer(targetUrl, 10000);
    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("Could not load external image", { status: 502 });
  }
}
