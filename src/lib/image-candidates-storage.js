import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { isVercelBlobEnabled } from "./storage.js";

const LOCAL_CANDIDATES_FILE = path.join(process.cwd(), "src", "data", "image-candidates.json");
const BLOB_CANDIDATES_PATH = "data/image-candidates.json";

let knownCandidatesBlobUrl = null;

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

/**
 * Load candidate & approval manifest from Vercel Blob or local src/data/image-candidates.json.
 */
export async function getImageCandidatesManifest() {
  if (isVercelBlobEnabled()) {
    try {
      const { list } = await import("@vercel/blob");
      if (!knownCandidatesBlobUrl) {
        const { blobs } = await list({ prefix: BLOB_CANDIDATES_PATH });
        if (blobs && blobs.length > 0) {
          const exact = blobs.find((b) => b.pathname === BLOB_CANDIDATES_PATH) || blobs[0];
          knownCandidatesBlobUrl = exact.url;
        }
      }

      if (knownCandidatesBlobUrl) {
        const res = await fetch(`${knownCandidatesBlobUrl}?t=${Date.now()}`, {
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
      console.warn("Vercel Blob read error for image-candidates:", err.message);
    }
  }

  try {
    const raw = await readFile(LOCAL_CANDIDATES_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.groups) {
      return parsed;
    }
  } catch {
    // File does not exist yet
  }

  return createEmptyManifest();
}

/**
 * Save candidate & approval manifest to Vercel Blob and/or local disk.
 */
export async function saveImageCandidatesManifest(manifest) {
  const payload = {
    updatedAt: new Date().toISOString(),
    groups: manifest?.groups || {},
  };

  if (isVercelBlobEnabled()) {
    const { put } = await import("@vercel/blob");
    const blob = await put(BLOB_CANDIDATES_PATH, JSON.stringify(payload, null, 2), {
      access: "public",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0,
    });
    knownCandidatesBlobUrl = blob.url;
  }

  try {
    await mkdir(path.dirname(LOCAL_CANDIDATES_FILE), { recursive: true });
    await writeFile(LOCAL_CANDIDATES_FILE, JSON.stringify(payload, null, 2), "utf-8");
  } catch (fsErr) {
    if (!isVercelBlobEnabled()) {
      throw fsErr;
    }
  }

  return payload;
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

    // Skip tiny icons or SVG/base64 placeholders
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
