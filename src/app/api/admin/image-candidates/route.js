import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getProducts } from "@/lib/storage";
import { groupProductsForImages, buildSearchQuery, normalizeText } from "@/lib/product-grouping";
import {
  getImageCandidatesManifest,
  saveImageCandidatesManifest,
} from "@/lib/image-candidates-storage";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
};

/**
 * GET /api/admin/image-candidates
 * Returns grouped products merged with candidate search results & approval status.
 */
export async function GET(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please sign in to the CMS." }, { status: 401 });
  }

  try {
    const [products, manifest] = await Promise.all([
      getProducts(),
      getImageCandidatesManifest(),
    ]);

    const rawGroups = groupProductsForImages(products);
    const savedGroups = manifest?.groups || {};
    let healedStaleManifest = false;

    const groups = rawGroups.map((group) => {
      const saved = savedGroups[group.groupKey] || {};
      const missingProducts = group.products.filter((p) => !p.image || !p.image.trim());
      const missingCount = missingProducts.length;
      const withImageCount = group.products.length - missingCount;
      const activeImage = group.products.find((p) => p.image && p.image.trim())?.image || "";
      const hasCandidates = Array.isArray(saved.candidates) && saved.candidates.length > 0;
      const isPartialLeftover = withImageCount > 0 && missingCount > 0;

      // Focus title & default search query on the remaining missing variant when partially covered
      const focusProduct = isPartialLeftover ? missingProducts[0] : group.products[0];
      const focusDisplayName = focusProduct ? normalizeText(focusProduct.name) : group.displayName;
      const focusDefaultQuery = focusProduct
        ? buildSearchQuery(focusProduct.name, focusProduct.category)
        : group.searchQuery;

      // Auto-heal stale approvedUrl/status if all images in this group were removed from catalog
      if (withImageCount === 0 && (saved.approvedUrl || saved.status === "approved")) {
        manifest.groups[group.groupKey] = {
          ...saved,
          approvedUrl: null,
          approvedAt: null,
          status: hasCandidates ? "ready" : "pending",
        };
        healedStaleManifest = true;
      }

      return {
        groupKey: group.groupKey,
        displayName: focusDisplayName,
        category: group.category,
        searchQuery: saved.query || focusDefaultQuery,
        defaultSearchQuery: focusDefaultQuery,
        products: group.products,
        totalCount: group.products.length,
        missingCount,
        withImageCount,
        candidates: Array.isArray(saved.candidates) ? saved.candidates : [],
        status:
          missingCount === 0
            ? "approved"
            : saved.status === "skipped"
            ? "skipped"
            : hasCandidates
            ? "ready"
            : "pending",
        fetchedAt: saved.fetchedAt || null,
        approvedUrl: activeImage || null,
      };
    });

    if (healedStaleManifest) {
      saveImageCandidatesManifest(manifest).catch((err) =>
        console.warn("Could not persist healed image-candidates manifest:", err.message)
      );
    }

    return NextResponse.json(
      {
        totalProducts: products.length,
        missingProducts: products.filter((p) => !p.image || !p.image.trim()).length,
        totalGroups: groups.length,
        serperConfigured: Boolean((process.env.SERPER_API_KEY || "").trim()),
        updatedAt: manifest?.updatedAt || null,
        groups,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("Error loading image candidates:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load image candidates." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/image-candidates
 * Update group status (skip / unskip) or save a custom search query.
 */
export async function PATCH(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please sign in to the CMS." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { groupKey, status, query } = body || {};

    if (!groupKey || typeof groupKey !== "string") {
      return NextResponse.json({ error: "groupKey is required." }, { status: 400 });
    }

    const manifest = await getImageCandidatesManifest();
    const current = manifest.groups[groupKey] || {};

    const updated = {
      ...current,
      ...(status !== undefined ? { status } : {}),
      ...(query !== undefined ? { query: String(query).trim() } : {}),
    };

    manifest.groups[groupKey] = updated;
    await saveImageCandidatesManifest(manifest);

    return NextResponse.json({ success: true, groupKey, data: updated });
  } catch (error) {
    console.error("Error updating candidate state:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update group state." },
      { status: 500 }
    );
  }
}
