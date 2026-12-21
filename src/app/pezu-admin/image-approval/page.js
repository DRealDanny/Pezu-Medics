"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import ScrollToTop from "@/components/ScrollToTop/ScrollToTop";
import { PRODUCT_CATEGORIES, getCategoryBadge } from "@/lib/categories";
import {
  AdminLoginView,
  AdminHeader,
  AdminToastList,
} from "@/components/AdminChrome/AdminChrome";
import adminStyles from "@/app/pezu-admin/admin.module.css";
import styles from "./approval.module.css";

const PAGE_SIZE = 24;

function GroupApprovalCard({
  group,
  busyKey,
  serperConfigured,
  onRequestApproveUrl,
  onRequestUploadFile,
  onResearch,
  onSkipToggle,
  onNotify,
}) {
  const [expanded, setExpanded] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => {
    const missing = group.products.filter((p) => !p.image || !p.image.trim()).map((p) => p.id);
    return missing.length > 0 ? missing : group.products.map((p) => p.id);
  });
  const [queryText, setQueryText] = useState(group.searchQuery || "");
  const [customUrl, setCustomUrl] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState({});
  const fileRef = useRef(null);

  useEffect(() => {
    setQueryText(group.searchQuery || "");
  }, [group.searchQuery]);

  useEffect(() => {
    const missing = group.products.filter((p) => !p.image || !p.image.trim()).map((p) => p.id);
    setSelectedIds(missing.length > 0 ? missing : group.products.map((p) => p.id));
  }, [group.products]);

  const badge = getCategoryBadge(group.category);
  const isBusy = busyKey === group.groupKey;
  const activePreviewUrl =
    group.products.find((p) => p.image && p.image.trim())?.image || "";

  const toggleProductId = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedProducts = useMemo(
    () => group.products.filter((p) => selectedIds.includes(p.id)),
    [group.products, selectedIds]
  );

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          onRequestUploadFile(group, selectedProducts, file);
          return;
        }
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onRequestUploadFile(group, selectedProducts, file);
    } else {
      onNotify("Drop an image file (PNG, JPG, WEBP).", "error");
    }
  };

  return (
    <article
      className={`${styles.groupCard} ${dragOver ? styles.groupCardDragOver : ""} ${
        group.missingCount === 0 ? styles.groupCardApproved : ""
      }`}
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      tabIndex={0}
      id={`approval-card-${group.groupKey}`}
    >
      {/* Card Header */}
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <div className={styles.cardBadges}>
            <span
              className={adminStyles.categoryTag}
              style={{
                color: badge.color,
                backgroundColor: badge.bg,
                border: `1px solid ${badge.border}`,
              }}
              title={badge.full}
            >
              {badge.short}
            </span>
            {group.totalCount > 1 && (
              <span className={styles.variantBadge}>
                {group.totalCount} variants ({group.missingCount} missing)
              </span>
            )}
            {group.missingCount === 0 && (
              <span className={styles.approvedBadge}>All Covered</span>
            )}
            {group.status === "skipped" && group.missingCount > 0 && (
              <span className={styles.skippedBadge}>Skipped</span>
            )}
          </div>
          <h3 className={styles.cardTitle}>{group.displayName}</h3>
        </div>

        <div className={styles.cardHeaderActions}>
          <button
            type="button"
            className={styles.tinyBtn}
            disabled={isBusy}
            onClick={() =>
              onSkipToggle(group.groupKey, group.status === "skipped" ? "ready" : "skipped")
            }
          >
            {group.status === "skipped" ? "Restore" : "Skip"}
          </button>
        </div>
      </div>

      {/* Active Image Banner if already assigned */}
      {activePreviewUrl && (
        <div
          className={styles.activeImageBanner}
          style={
            group.missingCount > 0
              ? { background: "#fffbeb", borderColor: "#fde68a" }
              : undefined
          }
        >
          <img
            src={activePreviewUrl}
            alt={group.displayName}
            className={styles.activeImageThumb}
            style={group.missingCount > 0 ? { borderColor: "#fde68a" } : undefined}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: group.missingCount > 0 ? "#92400e" : "#047857",
              }}
            >
              {group.missingCount > 0
                ? `${group.withImageCount}/${group.totalCount} variant(s) covered — ${group.missingCount} remaining`
                : `Active Catalog Image (${group.withImageCount}/${group.totalCount} products covered)`}
            </div>
            <div
              style={{
                fontSize: "0.7rem",
                color: group.missingCount > 0 ? "#b45309" : "#065f46",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {group.missingCount > 0
                ? "Approving below will only update the unchecked/missing variant(s)."
                : activePreviewUrl}
            </div>
          </div>
        </div>
      )}

      {/* Multi-variant selector */}
      {group.totalCount > 1 && (
        <div className={styles.variantsBox}>
          <button
            type="button"
            className={styles.variantsToggle}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <span>
              Applying to {selectedIds.length} of {group.totalCount} variant(s)
            </span>
            <span>{expanded ? "Hide ▲" : "Choose Variants ▼"}</span>
          </button>

          {expanded && (
            <div className={styles.variantsList}>
              {group.products.map((prod) => (
                <div key={prod.id} className={styles.variantRow}>
                  <label className={styles.variantCheckLabel}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(prod.id)}
                      onChange={() => toggleProductId(prod.id)}
                    />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {prod.name}
                    </span>
                  </label>
                  {prod.image ? (
                    <img src={prod.image} alt={prod.name} className={styles.variantThumbMini} />
                  ) : (
                    <span style={{ fontSize: "0.68rem", color: "#b45309", flexShrink: 0 }}>
                      No image
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search Query + Re-search */}
      <form
        className={styles.queryBar}
        onSubmit={(e) => {
          e.preventDefault();
          onResearch(group.groupKey, queryText);
        }}
      >
        <input
          type="text"
          className={styles.queryInput}
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search query for this product…"
          aria-label={`Search query for ${group.displayName}`}
        />
        <button
          type="submit"
          className={styles.tinyBtn}
          disabled={isBusy}
          title={
            serperConfigured
              ? "Fetch fresh candidates with this query"
              : "Requires SERPER_API_KEY in environment variables"
          }
        >
          {isBusy ? "Searching…" : "Re-search"}
        </button>
      </form>

      {/* Candidate Thumbnails */}
      {group.candidates.length > 0 ? (
        <div className={styles.candidatesGrid}>
          {group.candidates.map((cand, idx) => {
            const previewSrc =
              cand.thumbnailUrl || `/api/admin/image-proxy?url=${encodeURIComponent(cand.imageUrl)}`;
            const isBroken = brokenThumbs[cand.imageUrl];
            return (
              <button
                key={`${cand.imageUrl}-${idx}`}
                type="button"
                className={styles.candidateCard}
                disabled={isBusy || selectedIds.length === 0}
                onClick={() =>
                  onRequestApproveUrl(group, selectedProducts, {
                    imageUrl: cand.imageUrl,
                    fallbackUrl: cand.thumbnailUrl || "",
                    previewSrc,
                    source: cand.source || "",
                    width: cand.width || null,
                    height: cand.height || null,
                    title: cand.title || group.displayName,
                  })
                }
                title={`Click to preview & confirm for ${selectedIds.length} product(s)\nSource: ${cand.source || cand.imageUrl}`}
              >
                <span className={styles.candidatePickTag}>
                  {isBusy ? "Saving…" : "Preview"}
                </span>
                {isBroken ? (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "0.7rem",
                      color: "#94a3b8",
                      padding: "8px",
                      textAlign: "center",
                    }}
                  >
                    Preview unavailable (click to try)
                  </div>
                ) : (
                  <img
                    src={previewSrc}
                    alt={cand.title || group.displayName}
                    className={styles.candidateImg}
                    loading="lazy"
                    onError={() =>
                      setBrokenThumbs((prev) => ({ ...prev, [cand.imageUrl]: true }))
                    }
                  />
                )}
                <div className={styles.candidateOverlay}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {cand.source || "Web"}
                  </span>
                  {cand.width && cand.height ? (
                    <span style={{ flexShrink: 0 }}>
                      {cand.width}×{cand.height}
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className={styles.emptyCandidates}>
          No candidates fetched yet. Drop/paste an image here, paste a URL below, or click{" "}
          <strong>Fetch Next Batch</strong> above.
        </div>
      )}

      {/* Manual URL / Upload / Paste Drop Bar */}
      <div className={styles.manualBar}>
        <input
          type="url"
          className={styles.queryInput}
          placeholder="Paste image URL or Ctrl+V an image onto card…"
          value={customUrl}
          onChange={(e) => setCustomUrl(e.target.value)}
        />
        <button
          type="button"
          className={styles.tinyBtn}
          disabled={isBusy || !customUrl.trim() || selectedIds.length === 0}
          onClick={() => {
            const trimmed = customUrl.trim();
            onRequestApproveUrl(group, selectedProducts, {
              imageUrl: trimmed,
              fallbackUrl: "",
              previewSrc: `/api/admin/image-proxy?url=${encodeURIComponent(trimmed)}`,
              source: "Custom URL",
              title: group.displayName,
            });
            setCustomUrl("");
          }}
        >
          Apply URL
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onRequestUploadFile(group, selectedProducts, f);
            if (fileRef.current) fileRef.current.value = "";
          }}
        />
        <button
          type="button"
          className={styles.tinyBtn}
          disabled={isBusy || selectedIds.length === 0}
          onClick={() => fileRef.current?.click()}
        >
          Upload
        </button>
      </div>
    </article>
  );
}

export default function ImageApprovalPage() {
  const [authState, setAuthState] = useState({ checking: true, loggedIn: false, user: null });
  const [loginForm, setLoginForm] = useState({ identifier: "", password: "" });
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  const [data, setData] = useState({
    totalProducts: 0,
    missingProducts: 0,
    totalGroups: 0,
    serperConfigured: false,
    groups: [],
  });
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState(null);
  const [fetchingBatch, setFetchingBatch] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("needs_image");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pendingApproval, setPendingApproval] = useState(null);
  const [confirmingSave, setConfirmingSave] = useState(false);
  const [modalPreviewError, setModalPreviewError] = useState(false);
  const [toasts, setToasts] = useState([]);

  const showToast = (message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  async function loadCandidates() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/image-candidates", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (res.status === 401) {
        setAuthState({ checking: false, loggedIn: false, user: null });
        return;
      }
      const json = await res.json();
      if (res.ok) {
        setData(json);
      } else {
        showToast(json.error || "Failed to load image approval data", "error");
      }
    } catch {
      showToast("Network error loading image approval data", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/auth/status", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (res.ok) {
          const auth = await res.json();
          setAuthState({ checking: false, loggedIn: true, user: auth.user });
          loadCandidates();
        } else {
          setAuthState({ checking: false, loggedIn: false, user: null });
        }
      } catch {
        setAuthState({ checking: false, loggedIn: false, user: null });
      }
    }
    checkAuth();
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setAuthState({ checking: false, loggedIn: true, user: json.user });
        showToast("Signed in to Pezu Medics CMS.");
        loadCandidates();
      } else {
        setLoginError(json.error || "Authentication failed.");
      }
    } catch {
      setLoginError("Network error. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {}
    setAuthState({ checking: false, loggedIn: false, user: null });
  }

  function closeConfirmModal() {
    if (confirmingSave) return;
    if (pendingApproval?.kind === "file" && pendingApproval.objectUrl) {
      URL.revokeObjectURL(pendingApproval.objectUrl);
    }
    setPendingApproval(null);
    setModalPreviewError(false);
  }

  useEffect(() => {
    if (!pendingApproval) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        closeConfirmModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingApproval, confirmingSave]);

  function openConfirmUrl(group, selectedProducts, meta) {
    if (!selectedProducts || selectedProducts.length === 0) {
      showToast("Select at least one product variant first.", "error");
      return;
    }
    setModalPreviewError(false);
    setPendingApproval({
      kind: "url",
      groupKey: group.groupKey,
      groupDisplayName: group.displayName,
      productIds: selectedProducts.map((p) => p.id),
      products: selectedProducts,
      imageUrl: meta.imageUrl,
      fallbackUrl: meta.fallbackUrl || "",
      previewSrc: meta.previewSrc,
      source: meta.source || "",
      width: meta.width || null,
      height: meta.height || null,
      title: meta.title || group.displayName,
    });
  }

  function openConfirmFile(group, selectedProducts, file) {
    if (!selectedProducts || selectedProducts.length === 0) {
      showToast("Select at least one product variant first.", "error");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setModalPreviewError(false);
    setPendingApproval({
      kind: "file",
      groupKey: group.groupKey,
      groupDisplayName: group.displayName,
      productIds: selectedProducts.map((p) => p.id),
      products: selectedProducts,
      file,
      objectUrl,
      previewSrc: objectUrl,
      source: `Local file (${file.name})`,
      title: group.displayName,
    });
  }

  async function handleConfirmApproval() {
    if (!pendingApproval || confirmingSave) return;
    setConfirmingSave(true);
    try {
      const ok =
        pendingApproval.kind === "file"
          ? await handleUploadFile(
              pendingApproval.groupKey,
              pendingApproval.productIds,
              pendingApproval.file
            )
          : await handleApproveUrl(
              pendingApproval.groupKey,
              pendingApproval.productIds,
              pendingApproval.imageUrl,
              pendingApproval.fallbackUrl
            );

      if (ok) {
        if (pendingApproval.kind === "file" && pendingApproval.objectUrl) {
          URL.revokeObjectURL(pendingApproval.objectUrl);
        }
        setPendingApproval(null);
        setModalPreviewError(false);
      }
    } finally {
      setConfirmingSave(false);
    }
  }

  function applyApprovalLocally(groupKey, json) {
    const updatedIdSet = new Set((json.updatedProductIds || []).map((id) => String(id)));
    setData((prev) => {
      let nextMissingTotal = 0;
      const nextGroups = prev.groups.map((g) => {
        if (g.groupKey !== groupKey) {
          nextMissingTotal += g.missingCount;
          return g;
        }

        const nextProducts = g.products.map((p) =>
          updatedIdSet.has(String(p.id)) ? { ...p, image: json.url } : p
        );
        const nextMissingCount = nextProducts.filter((p) => !p.image || !p.image.trim()).length;
        const nextWithImageCount = nextProducts.length - nextMissingCount;
        nextMissingTotal += nextMissingCount;

        return {
          ...g,
          products: nextProducts,
          missingCount: nextMissingCount,
          withImageCount: nextWithImageCount,
          displayName: json.leftoverDisplayName || g.displayName,
          searchQuery: json.leftoverQuery || g.searchQuery,
          candidates: Array.isArray(json.leftoverCandidates)
            ? json.leftoverCandidates
            : g.candidates,
          status:
            nextMissingCount === 0
              ? "approved"
              : (json.leftoverCandidates?.length || g.candidates.length) > 0
              ? "ready"
              : "pending",
          approvedUrl: json.url,
        };
      });

      return {
        ...prev,
        missingProducts: nextMissingTotal,
        groups: nextGroups,
      };
    });
  }

  async function handleApproveUrl(groupKey, productIds, imageUrl, fallbackUrl = "") {
    setBusyKey(groupKey);
    try {
      const res = await fetch("/api/admin/image-approval", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupKey, productIds, imageUrl, fallbackUrl }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        applyApprovalLocally(groupKey, json);
        showToast(
          `Saved WebP (${json.optimizedSize}) & applied to ${json.updatedCount} product(s).`
        );
        return true;
      } else {
        showToast(json.error || "Could not process selected image.", "error");
        return false;
      }
    } catch {
      showToast("Error saving approved image.", "error");
      return false;
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUploadFile(groupKey, productIds, file) {
    setBusyKey(groupKey);
    try {
      const formData = new FormData();
      formData.append("groupKey", groupKey);
      formData.append("productIds", JSON.stringify(productIds));
      formData.append("file", file);

      const res = await fetch("/api/admin/image-approval", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        applyApprovalLocally(groupKey, json);
        showToast(
          `Uploaded WebP (${json.optimizedSize}) & applied to ${json.updatedCount} product(s).`
        );
        return true;
      } else {
        showToast(json.error || "Failed to upload image.", "error");
        return false;
      }
    } catch {
      showToast("Error uploading image.", "error");
      return false;
    } finally {
      setBusyKey(null);
    }
  }

  async function handleResearch(groupKey, query) {
    if (!data.serperConfigured) {
      showToast(
        "Re-search requires SERPER_API_KEY in Vercel Environment Variables.",
        "error"
      );
      return;
    }
    setBusyKey(groupKey);
    try {
      const res = await fetch("/api/admin/image-sourcing", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupKey, query }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        // Immediately update group candidates & query in UI without waiting for Blob roundtrip
        setData((prev) => ({
          ...prev,
          groups: prev.groups.map((g) =>
            g.groupKey === groupKey
              ? {
                  ...g,
                  searchQuery: json.query || query,
                  candidates: Array.isArray(json.candidates) ? json.candidates : g.candidates,
                  status: g.status === "skipped" ? "ready" : g.status,
                }
              : g
          ),
        }));
        showToast(
          `Loaded ${json.candidates?.length || 0} fresh candidate(s) for "${json.query}" (page ${json.searchPage || 1}).`
        );
      } else {
        showToast(json.error || "Failed to fetch candidates.", "error");
      }
    } catch {
      showToast("Network error fetching candidates.", "error");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFetchBatch(batchSize = 15) {
    setFetchingBatch(true);
    try {
      const res = await fetch("/api/admin/image-sourcing", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchSize }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        showToast(
          `Fetched candidates for ${json.fetchedCount} group(s). ${json.remainingPending} remaining.`
        );
        await loadCandidates();
      } else {
        showToast(json.error || "Batch fetch failed.", "error");
      }
    } catch {
      showToast("Network error during batch fetch.", "error");
    } finally {
      setFetchingBatch(false);
    }
  }

  async function handleSkipToggle(groupKey, status) {
    const previousGroup = data.groups.find((g) => g.groupKey === groupKey);
    const prevStatus = previousGroup?.status;

    // Optimistic instant update
    setData((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.groupKey === groupKey
          ? {
              ...g,
              status:
                status === "skipped"
                  ? "skipped"
                  : g.missingCount === 0
                  ? "approved"
                  : g.candidates.length > 0
                  ? "ready"
                  : "pending",
            }
          : g
      ),
    }));
    showToast(status === "skipped" ? "Group skipped for later." : "Group restored.");

    try {
      const res = await fetch("/api/admin/image-candidates", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupKey, status }),
      });
      if (!res.ok) {
        throw new Error("PATCH failed");
      }
    } catch {
      // Revert on failure
      if (prevStatus !== undefined) {
        setData((prev) => ({
          ...prev,
          groups: prev.groups.map((g) =>
            g.groupKey === groupKey ? { ...g, status: prevStatus } : g
          ),
        }));
      }
      showToast("Could not update group status.", "error");
    }
  }

  const summary = useMemo(() => {
    const groups = data.groups || [];
    const readyCount = groups.filter(
      (g) => g.missingCount > 0 && g.status !== "skipped" && g.candidates.length > 0
    ).length;
    const coveredGroups = groups.filter((g) => g.missingCount === 0).length;
    return { readyCount, coveredGroups };
  }, [data.groups]);

  const filteredGroups = useMemo(() => {
    const groups = data.groups || [];
    return groups.filter((g) => {
      if (statusFilter === "needs_image" && (g.missingCount === 0 || g.status === "skipped")) {
        return false;
      }
      if (
        statusFilter === "ready" &&
        (g.missingCount === 0 || g.status === "skipped" || g.candidates.length === 0)
      ) {
        return false;
      }
      if (statusFilter === "covered" && g.missingCount > 0) {
        return false;
      }
      if (statusFilter === "skipped" && g.status !== "skipped") {
        return false;
      }

      if (categoryFilter !== "all") {
        const badge = getCategoryBadge(g.category);
        if (badge.full !== categoryFilter && badge.id !== categoryFilter) {
          return false;
        }
      }

      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase().trim();
        const matchGroup =
          g.displayName.toLowerCase().includes(term) ||
          g.searchQuery.toLowerCase().includes(term) ||
          g.products.some((p) => p.name.toLowerCase().includes(term));
        if (!matchGroup) return false;
      }

      return true;
    });
  }, [data.groups, statusFilter, categoryFilter, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, categoryFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredGroups.length / PAGE_SIZE));
  const pagedGroups = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredGroups.slice(start, start + PAGE_SIZE);
  }, [filteredGroups, currentPage]);

  if (authState.checking) {
    return (
      <div className={adminStyles.loginContainer}>
        <p style={{ color: "var(--color-text-secondary)" }}>Verifying CMS credentials…</p>
      </div>
    );
  }

  if (!authState.loggedIn) {
    return (
      <AdminLoginView
        loginForm={loginForm}
        setLoginForm={setLoginForm}
        loginError={loginError}
        loginLoading={loginLoading}
        onSubmit={handleLogin}
      />
    );
  }

  return (
    <div className={adminStyles.adminWrapper}>
      <AdminHeader
        activeTab="image-approval"
        missingImagesCount={data.missingProducts}
        user={authState.user}
        onLogout={handleLogout}
      />

      <main className={`container ${adminStyles.dashboardMain}`}>
        {/* KPI Row */}
        <section className={styles.statsRow} aria-label="Image Approval Statistics">
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Missing Images</span>
            <span className={styles.kpiValue}>{data.missingProducts}</span>
            <span className={styles.kpiSub}>of {data.totalProducts} total products</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Variant Groups</span>
            <span className={styles.kpiValue}>{data.totalGroups}</span>
            <span className={styles.kpiSub}>grouped by size &amp; pack variants</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Candidates Ready</span>
            <span className={styles.kpiValue}>{summary.readyCount}</span>
            <span className={styles.kpiSub}>groups awaiting 1-click approval</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Covered Groups</span>
            <span className={styles.kpiValue}>{summary.coveredGroups}</span>
            <span className={styles.kpiSub}>optimized WebP assigned</span>
          </div>
        </section>

        {/* Search & Batch Controls */}
        <section className={adminStyles.controlsBar}>
          <div className={adminStyles.searchFilterGroup}>
            <div className={adminStyles.searchInputWrap}>
              <span className={adminStyles.searchIcon}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="text"
                className={adminStyles.searchInput}
                placeholder="Search product or variant group…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className={adminStyles.categoryFilterWrap}>
              <select
                className={adminStyles.categoryFilterSelect}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter groups by category"
              >
                <option value="all">All Categories</option>
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.full}>
                    {cat.full}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={styles.batchActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={loadCandidates}
              disabled={loading}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={fetchingBatch || !data.serperConfigured}
              onClick={() => handleFetchBatch(15)}
              id="btn-fetch-batch"
            >
              {fetchingBatch ? "Fetching Batch…" : "Fetch Next Batch (15)"}
            </button>
          </div>
        </section>

        {/* Status Filter Pills */}
        <div className={styles.filterRow}>
          <div className={styles.statusPills}>
            {[
              { id: "needs_image", label: "Needs Image" },
              { id: "ready", label: `Candidates Ready (${summary.readyCount})` },
              { id: "covered", label: `Covered (${summary.coveredGroups})` },
              { id: "skipped", label: "Skipped" },
              { id: "all", label: `All Groups (${data.totalGroups})` },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                className={`${styles.statusPill} ${
                  statusFilter === pill.id ? styles.statusPillActive : ""
                }`}
                onClick={() => setStatusFilter(pill.id)}
              >
                {pill.label}
              </button>
            ))}
          </div>
          <span style={{ fontSize: "0.8rem", color: "var(--color-text-secondary)" }}>
            Showing {pagedGroups.length} of {filteredGroups.length} group(s)
          </span>
        </div>

        {/* Approval Cards Grid */}
        {loading && data.groups.length === 0 ? (
          <div className={adminStyles.tableCard} style={{ padding: "48px", textAlign: "center" }}>
            Loading grouped products &amp; image candidates…
          </div>
        ) : pagedGroups.length === 0 ? (
          <div className={adminStyles.tableCard}>
            <div className={adminStyles.emptyState}>
              <h3>No matching product groups</h3>
              <p>Try switching status filters or clearing your search query.</p>
            </div>
          </div>
        ) : (
          <div className={styles.cardsGrid}>
            {pagedGroups.map((group) => (
              <GroupApprovalCard
                key={group.groupKey}
                group={group}
                busyKey={busyKey}
                serperConfigured={data.serperConfigured}
                onRequestApproveUrl={openConfirmUrl}
                onRequestUploadFile={openConfirmFile}
                onResearch={handleResearch}
                onSkipToggle={handleSkipToggle}
                onNotify={showToast}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className={styles.paginationBar}>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              ← Previous
            </button>
            <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Next →
            </button>
          </div>
        )}
      </main>

      {/* ── CONFIRM IMAGE APPROVAL MODAL ── */}
      {pendingApproval && (
        <div
          className={adminStyles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-image-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeConfirmModal();
          }}
        >
          <div className={adminStyles.modalCard}>
            <div className={adminStyles.modalHeader}>
              <h2 id="confirm-image-modal-title" className={adminStyles.modalTitle}>
                Confirm Product Image
              </h2>
              <button
                type="button"
                onClick={closeConfirmModal}
                className={adminStyles.modalCloseBtn}
                disabled={confirmingSave}
                aria-label="Close confirmation dialog"
              >
                ✕
              </button>
            </div>

            <div className={styles.confirmPreviewBox}>
              {modalPreviewError ? (
                <span style={{ fontSize: "0.85rem", color: "#64748b", textAlign: "center" }}>
                  Preview failed to load in browser, but server can still try downloading on confirm.
                </span>
              ) : (
                <img
                  src={pendingApproval.previewSrc}
                  alt={pendingApproval.title || pendingApproval.groupDisplayName}
                  className={styles.confirmPreviewImg}
                  onError={() => setModalPreviewError(true)}
                />
              )}
            </div>

            <div className={styles.confirmMetaBox}>
              <div>
                <strong>Target Group:</strong> {pendingApproval.groupDisplayName}
              </div>
              {(pendingApproval.source || (pendingApproval.width && pendingApproval.height)) && (
                <div>
                  <strong>Source:</strong> {pendingApproval.source || "Web"}{" "}
                  {pendingApproval.width && pendingApproval.height
                    ? `(${pendingApproval.width}×${pendingApproval.height})`
                    : ""}
                </div>
              )}
              <div>
                <strong>
                  Applying to {pendingApproval.products.length} product
                  {pendingApproval.products.length === 1 ? "" : "s"}:
                </strong>
              </div>
              <ul className={styles.confirmProductList}>
                {pendingApproval.products.map((prod) => (
                  <li key={prod.id}>{prod.name}</li>
                ))}
              </ul>
            </div>

            {pendingApproval.products.some((p) => p.image && p.image.trim()) && (
              <div className={styles.confirmWarning}>
                One or more selected products already have an image — confirming will replace it with this new WebP image.
              </div>
            )}

            <div className={adminStyles.modalActions} style={{ marginTop: "20px" }}>
              <button
                type="button"
                onClick={closeConfirmModal}
                className={adminStyles.cancelBtn}
                disabled={confirmingSave}
                id="btn-cancel-image-approval"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApproval}
                className={adminStyles.saveBtn}
                disabled={confirmingSave}
                id="btn-confirm-image-approval"
              >
                {confirmingSave
                  ? "Optimizing & Saving…"
                  : `Confirm & Save Image${
                      pendingApproval.products.length > 1
                        ? ` (${pendingApproval.products.length})`
                        : ""
                    }`}
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminToastList toasts={toasts} />
      <ScrollToTop />
    </div>
  );
}
