import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getProducts } from "@/lib/storage";
import { groupProductsForImages } from "@/lib/product-grouping";
import {
  getImageCandidatesManifest,
  saveImageCandidatesManifest,
  fetchSerperImageCandidates,
} from "@/lib/image-candidates-storage";

/**
 * POST /api/admin/image-sourcing
 * Fetches candidate images from Serper.dev for a single groupKey or a batch of unfetched groups.
 */
export async function POST(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please sign in to the CMS." }, { status: 401 });
  }

  if (!(process.env.SERPER_API_KEY || "").trim()) {
    return NextResponse.json(
      {
        error:
          "SERPER_API_KEY is not configured. Add SERPER_API_KEY to your environment variables (or run `npm run images:fetch` locally with SERPER_API_KEY in .env.local).",
      },
      { status: 400 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { groupKey, query, batchSize = 10, refresh = false } = body || {};

    const [products, manifest] = await Promise.all([
      getProducts(),
      getImageCandidatesManifest(),
    ]);
    const groups = groupProductsForImages(products);

    // Mode 1: Single group re-search
    if (groupKey) {
      const target = groups.find((g) => g.groupKey === groupKey);
      if (!target) {
        return NextResponse.json({ error: "Product group not found." }, { status: 404 });
      }

      const effectiveQuery =
        (query && String(query).trim()) ||
        manifest.groups[groupKey]?.query ||
        target.searchQuery;

      const candidates = await fetchSerperImageCandidates(effectiveQuery, 6);
      manifest.groups[groupKey] = {
        ...(manifest.groups[groupKey] || {}),
        query: effectiveQuery,
        candidates,
        fetchedAt: new Date().toISOString(),
        status: manifest.groups[groupKey]?.status === "skipped" ? "ready" : manifest.groups[groupKey]?.status || "ready",
      };

      await saveImageCandidatesManifest(manifest);

      return NextResponse.json({
        success: true,
        fetchedCount: 1,
        remainingPending: 0,
        groupKey,
        query: effectiveQuery,
        candidates,
      });
    }

    // Mode 2: Batch fetch for unfetched groups missing images
    const safeBatchSize = Math.min(Math.max(Number(batchSize) || 10, 1), 25);
    const pendingGroups = groups.filter((g) => {
      const hasMissing = g.products.some((p) => !p.image || !p.image.trim());
      if (!hasMissing) return false;
      const saved = manifest.groups[g.groupKey];
      if (!refresh && saved?.candidates?.length > 0) return false;
      if (!refresh && saved?.status === "skipped") return false;
      return true;
    });

    const slice = pendingGroups.slice(0, safeBatchSize);
    let fetchedCount = 0;

    for (const g of slice) {
      const effectiveQuery = manifest.groups[g.groupKey]?.query || g.searchQuery;
      const candidates = await fetchSerperImageCandidates(effectiveQuery, 6);
      manifest.groups[g.groupKey] = {
        ...(manifest.groups[g.groupKey] || {}),
        query: effectiveQuery,
        candidates,
        fetchedAt: new Date().toISOString(),
        status: "ready",
      };
      fetchedCount += 1;
    }

    if (fetchedCount > 0) {
      await saveImageCandidatesManifest(manifest);
    }

    return NextResponse.json({
      success: true,
      fetchedCount,
      remainingPending: Math.max(pendingGroups.length - slice.length, 0),
    });
  } catch (error) {
    console.error("Image sourcing error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch image candidates." },
      { status: 500 }
    );
  }
}
