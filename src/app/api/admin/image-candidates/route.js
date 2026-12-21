import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getProducts } from "@/lib/storage";
import { groupProductsForImages, buildSearchQuery, normalizeText } from "@/lib/product-grouping";
import {
  getImageCandidatesManifest,
  getImageApprovalState,
  saveImageApprovalState,
} from "@/lib/image-candidates-storage";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
};

/**
 * GET /api/admin/image-candidates
 * Returns grouped products merged with candidate search results & lightweight approval state.
 */
export async function GET(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please sign in to the CMS." }, { status: 401 });
  }

  try {
    const [products, manifest, approvalState] = await Promise.all([
      getProducts(),
      getImageCandidatesManifest(),
      getImageApprovalState(),
    ]);

    const rawGroups = groupProductsForImages(products);
    const savedGroups = manifest?.groups || {};
    const stateGroups = approvalState?.groups || {};

    const groups = rawGroups.map((group) => {
      const saved = savedGroups[group.groupKey] || {};
      const override = stateGroups[group.groupKey] || {};

      const missingProducts = group.products.filter((p) => !p.image || !p.image.trim());
      const missingCount = missingProducts.length;
      const withImageCount = group.products.length - missingCount;
      const activeImage = group.products.find((p) => p.image && p.image.trim())?.image || "";

      const candidates = Array.isArray(override.candidates)
        ? override.candidates
        : Array.isArray(saved.candidates)
        ? saved.candidates
        : [];
      const hasCandidates = candidates.length > 0;
      const isPartialLeftover = withImageCount > 0 && missingCount > 0;

      const focusProduct = isPartialLeftover ? missingProducts[0] : group.products[0];
      const focusDisplayName = focusProduct ? normalizeText(focusProduct.name) : group.displayName;
      const focusDefaultQuery = focusProduct
        ? buildSearchQuery(focusProduct.name, focusProduct.category)
        : group.searchQuery;

      const isSkipped =
        override.skipped !== undefined ? Boolean(override.skipped) : saved.status === "skipped";

      return {
        groupKey: group.groupKey,
        displayName: focusDisplayName,
        category: group.category,
        searchQuery: override.query || saved.query || focusDefaultQuery,
        defaultSearchQuery: focusDefaultQuery,
        products: group.products,
        totalCount: group.products.length,
        missingCount,
        withImageCount,
        candidates,
        status:
          missingCount === 0
            ? "approved"
            : isSkipped
            ? "skipped"
            : hasCandidates
            ? "ready"
            : "pending",
        fetchedAt: override.fetchedAt || saved.fetchedAt || null,
        approvedUrl: activeImage || null,
      };
    });

    return NextResponse.json(
      {
        totalProducts: products.length,
        missingProducts: products.filter((p) => !p.image || !p.image.trim()).length,
        totalGroups: groups.length,
        serperConfigured: Boolean((process.env.SERPER_API_KEY || "").trim()),
        updatedAt: approvalState?.updatedAt || manifest?.updatedAt || null,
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
 * Fast lightweight update for group skip/restore or custom search query (<5KB state file).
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

    const state = await getImageApprovalState();
    const current = state.groups[groupKey] || {};

    const updated = {
      ...current,
      ...(status !== undefined ? { skipped: status === "skipped" } : {}),
      ...(query !== undefined ? { query: String(query).trim() } : {}),
    };

    state.groups[groupKey] = updated;
    await saveImageApprovalState(state);

    return NextResponse.json({ success: true, groupKey, data: updated });
  } catch (error) {
    console.error("Error updating candidate state:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update group state." },
      { status: 500 }
    );
  }
}
