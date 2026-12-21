import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Load .env.local into process.env without requiring extra dependencies.
 */
function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const { groupProductsForImages } = await import("../src/lib/product-grouping.js");
const {
  getImageCandidatesManifest,
  saveImageCandidatesManifest,
  fetchSerperImageCandidates,
} = await import("../src/lib/image-candidates-storage.js");
const { getProducts } = await import("../src/lib/storage.js");

const args = process.argv.slice(2);
const refreshAll = args.includes("--refresh");
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = limitArg ? parseInt(limitArg.split("=")[1], 10) : Infinity;

if (!(process.env.SERPER_API_KEY || "").trim()) {
  console.error("❌ Missing SERPER_API_KEY in .env.local or environment.");
  console.error("   Get a free API key (2,500 Google Image queries) at https://serper.dev");
  console.error("   Then add SERPER_API_KEY=your_key_here to .env.local and re-run: npm run images:fetch");
  process.exit(1);
}

async function run() {
  console.log("Loading catalog and existing candidate manifest...");
  const [products, manifest] = await Promise.all([
    getProducts(),
    getImageCandidatesManifest(),
  ]);

  const groups = groupProductsForImages(products);
  const pending = groups.filter((g) => {
    const hasMissing = g.products.some((p) => !p.image || !p.image.trim());
    if (!hasMissing) return false;
    const saved = manifest.groups[g.groupKey];
    if (!refreshAll && saved?.candidates?.length > 0) return false;
    if (!refreshAll && saved?.status === "skipped") return false;
    return true;
  });

  const targets = pending.slice(0, Number.isFinite(limit) ? limit : pending.length);
  console.log(
    `Found ${products.length} products in ${groups.length} groups. ${targets.length} group(s) queued to fetch.`
  );

  if (targets.length === 0) {
    console.log("✅ Nothing to fetch. All missing groups already have candidates.");
    return;
  }

  let done = 0;
  let failed = 0;
  const localOut = path.join(process.cwd(), "src", "data", "image-candidates.json");
  mkdirSync(path.dirname(localOut), { recursive: true });

  const CONCURRENCY = 4;
  let cursor = 0;

  async function worker() {
    while (cursor < targets.length) {
      const idx = cursor++;
      const g = targets[idx];
      const query = manifest.groups[g.groupKey]?.query || g.searchQuery;
      try {
        const candidates = await fetchSerperImageCandidates(query, 6);
        manifest.groups[g.groupKey] = {
          ...(manifest.groups[g.groupKey] || {}),
          query,
          candidates,
          fetchedAt: new Date().toISOString(),
          status: "ready",
        };
        done += 1;
        console.log(`[${done + failed}/${targets.length}] ✔ ${g.displayName} (${candidates.length} candidates)`);

        if (done % 25 === 0) {
          manifest.updatedAt = new Date().toISOString();
          writeFileSync(localOut, JSON.stringify(manifest, null, 2), "utf-8");
        }
      } catch (err) {
        failed += 1;
        console.warn(`[${done + failed}/${targets.length}] ✖ ${g.displayName}: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  if (done > 0) {
    console.log("Saving candidate manifest to storage (Vercel Blob + local disk)...");
    await saveImageCandidatesManifest(manifest);
  }
  console.log(`✅ Finished! Fetched ${done} group(s), ${failed} failed. Open /pezu-admin/image-approval to review.`);
}

run().catch((err) => {
  console.error("❌ Fatal error:", err);
  process.exit(1);
});
