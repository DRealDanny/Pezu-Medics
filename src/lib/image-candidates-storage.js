import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { isVercelBlobEnabled } from "./storage.js";

const LOCAL_CANDIDATES_FILE = path.join(process.cwd(), "src", "data", "image-candidates.json");
const BLOB_CANDIDATES_PATH = "data/image-candidates.json";

const LOCAL_STATE_FILE = path.join(process.cwd(), "src", "data", "image-approval-state.json");
const BLOB_STATE_PATH = "data/image-approval-state.json";

const blobUrlCache = new Map();

/**
 * Watermarked / low-trust stock domains to exclude automatically from search results.
 */
const BLOCKED_STOCK_DOMAINS = [
  "shutterstock.com",
  "alamy.com",
  "istockphoto.com",
  "gettyimages.com",
  "dreamstime.com",
  "123rf.com",
  "depositphotos.com",
  "vecteezy.com",
  "stock.adobe.com",
  "freepik.com",
  "pngtree.com",
  "clipartmax.com",
  "pinterest.com",
  "pinimg.com",
];

function createEmptyManifest() {
  return {
    updatedAt: null,
    groups: {},
  };
}

async function readBlobOrLocalJson(blobPath, localFile) {
  if (isVercelBlobEnabled()) {
    try {
      let cachedUrl = blobUrlCache.get(blobPath);
      if (!cachedUrl) {
        const { list } = await import("@vercel/blob");
        const { blobs } = await list({ prefix: blobPath });
        if (blobs && blobs.length > 0) {
          const exact = blobs.find((b) => b.pathname === blobPath) || blobs[0];
          cachedUrl = exact.url;
          blobUrlCache.set(blobPath, cachedUrl);
        }
      }

      if (cachedUrl) {
        const res = await fetch(`${cachedUrl}?t=${Date.now()}`, {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache, no-store, must-revalidate" },
        });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === "object" && data.groups) {
            return data;
          }
        }
      }
    } catch (err) {
      console.warn(`Vercel Blob read error for ${blobPath}:`, err.message);
    }
  }

  try {
    const raw = await readFile(localFile, "utf-8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.groups) {
      return parsed;
    }
  } catch {
    // File does not exist yet
  }

  return createEmptyManifest();
}

async function writeBlobAndLocalJson(blobPath, localFile, manifest, pretty = false) {
  const payload = {
    updatedAt: new Date().toISOString(),
    groups: manifest?.groups || {},
  };
  const serialized = pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);

  if (isVercelBlobEnabled()) {
    const { put } = await import("@vercel/blob");
    const blob = await put(blobPath, serialized, {
      access: "public",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0,
    });
    blobUrlCache.set(blobPath, blob.url);
  }

  try {
    await mkdir(path.dirname(localFile), { recursive: true });
    await writeFile(localFile, serialized, "utf-8");
  } catch (fsErr) {
    if (!isVercelBlobEnabled()) {
      throw fsErr;
    }
  }

  return payload;
}

/**
 * Load candidate search results from Vercel Blob or local src/data/image-candidates.json.
 */
export function getImageCandidatesManifest() {
  return readBlobOrLocalJson(BLOB_CANDIDATES_PATH, LOCAL_CANDIDATES_FILE);
}

/**
 * Save candidate search results (used by batch fetch and Re-search).
 */
export function saveImageCandidatesManifest(manifest) {
  return writeBlobAndLocalJson(BLOB_CANDIDATES_PATH, LOCAL_CANDIDATES_FILE, manifest, false);
}

/**
 * Load lightweight per-group state overrides (skipped, custom query, leftover candidates).
 */
export function getImageApprovalState() {
  return readBlobOrLocalJson(BLOB_STATE_PATH, LOCAL_STATE_FILE);
}

/**
 * Save lightweight per-group state overrides (<5KB, instant writes on Skip/Approve/Remove).
 */
export function saveImageApprovalState(state) {
  return writeBlobAndLocalJson(BLOB_STATE_PATH, LOCAL_STATE_FILE, state, true);
}

/**
 * Query Serper.dev Google Images API for clean, unwatermarked product candidates.
 */
export async function fetchSerperImageCandidates(
  query,
  maxResults = 6,
  { page = 1, excludeUrls = [] } = {}
) {
  const apiKey = (process.env.SERPER_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "SERPER_API_KEY is not configured. Add a free key from serper.dev to your environment variables."
    );
  }

  const res = await fetch("https://google.serper.dev/images", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      q: query,
      num: 15,
      page: Math.max(1, Number(page) || 1),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Serper API error (${res.status}): ${errText || res.statusText}`);
  }

  const data = await res.json();
  const images = Array.isArray(data?.images) ? data.images : [];

  const filtered = [];
  const seenUrls = new Set(excludeUrls);

  for (const item of images) {
    const url = String(item?.imageUrl || "").trim();
    if (!url || !/^https?:\/\//i.test(url)) continue;
    if (seenUrls.has(url)) continue;

    const lowerUrl = url.toLowerCase();
    const lowerSource = String(item?.domain || item?.source || "").toLowerCase();
    const isBlocked = BLOCKED_STOCK_DOMAINS.some(
      (domain) => lowerUrl.includes(domain) || lowerSource.includes(domain)
    );
    if (isBlocked) continue;

    if (lowerUrl.endsWith(".svg") || lowerUrl.startsWith("data:")) continue;
    if (item.imageWidth && item.imageWidth < 200) continue;
    if (item.imageHeight && item.imageHeight < 200) continue;

    seenUrls.add(url);
    filtered.push({
      imageUrl: url,
      thumbnailUrl: item.thumbnailUrl || url,
      title: String(item.title || "").slice(0, 120),
      source: item.domain || item.source || "",
      width: item.imageWidth || null,
      height: item.imageHeight || null,
    });

    if (filtered.length >= maxResults) break;
  }

  return filtered;
}
