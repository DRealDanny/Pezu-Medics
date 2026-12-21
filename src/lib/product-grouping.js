/**
 * Common spelling/abbreviation fixes for cleaner image search queries
 * and accurate variant grouping. Does NOT mutate displayed product names.
 */
const QUERY_CORRECTIONS = [
  [/\bdiffibrillator\b/gi, "defibrillator"],
  [/\babs baby cort\b/gi, "ABS hospital baby cot"],
  [/\bheamotocrit\b/gi, "hematocrit"],
  [/\bviicry\b/gi, "vicryl"],
  [/\blittium heparine\b/gi, "lithium heparin blood collection"],
  [/\bprovidon[e]?\s+iodine\b/gi, "povidone iodine"],
  [/\bflouride\b/gi, "fluoride oxalate blood collection"],
  [/\bgonorrheoa\b/gi, "gonorrhea rapid test"],
  [/\bhepatits\b/gi, "hepatitis"],
  [/\bchlymedia\b/gi, "chlamydia rapid test"],
  [/\bhpylori\b/gi, "H pylori"],
  [/\belectordes\b/gi, "electrodes"],
  [/\bsecrubs\b/gi, "medical scrubs"],
  [/\bpregancy\b/gi, "pregnancy"],
  [/\bsyrings\b/gi, "syringe"],
  [/\bdipopsable\b/gi, "disposable"],
  [/\bdiposable\b/gi, "disposable"],
  [/\bpolymaesh\b/gi, "polypropylene surgical mesh"],
  [/\bmessaging gun\b/gi, "massage gun"],
  [/\bscapel\b/gi, "scalpel"],
  [/\btrsnparent\b/gi, "transparent"],
  [/\bsytem\b/gi, "system"],
  [/\binfared\b/gi, "infrared"],
  [/\bdissectiing\b/gi, "dissecting"],
  [/\bstraf\b/gi, "strap"],
  [/\bebowlegth\b/gi, "elbow length"],
  [/\bfolley\b/gi, "foley"],
  [/\bfedding\b/gi, "feeding"],
  [/\bsantizer\b/gi, "sanitizer"],
  [/\banit-bacterial\b/gi, "antibacterial"],
  [/\bsyinge\b/gi, "syringe"],
  [/\bmicoroscope\b/gi, "microscope"],
  [/\bzinc oxied\b/gi, "zinc oxide"],
  [/\bsectipon\b/gi, "section"],
  [/\bsethoscope\b/gi, "stethoscope"],
  [/\bgiven set\b/gi, "giving infusion set"],
  [/\bbreatheralyser\b/gi, "breathalyzer"],
  [/\bdisposable underdisposable underpads\b/gi, "disposable underpads"],
  [/\bpowdered free\b/gi, "powder free"],
  [/\bpower free\b/gi, "powder free"],
  [/\bpinnard\b/gi, "pinard"],
  [/\bsoffban\b/gi, "softban"],
  [/\bsuturess\b/gi, "sutures"],
  [/\bproplene\b/gi, "prolene"],
  [/\bface\/nose\b/gi, "disposable medical face mask"],
  [/\bplain bottle or urine bottle\b/gi, "sterile urine specimen container"],
  [/\bplain bottle\b/gi, "plain blood collection vacutainer tube"],
  [/\bedta bottle\b/gi, "EDTA blood collection tube"],
  [/\bclinicel\b/gi, "hematology cell counter reagent clinicel"],
  [/\be\.?d\.?t\.?a\.?\b/gi, "EDTA"],
];

/**
 * Normalize Unicode homoglyphs (e.g. Greek letters in Ε.D.Τ.Α) and spacing.
 */
export function normalizeText(raw) {
  return String(raw || "")
    .replace(/\u0395/g, "E")
    .replace(/\u03A4/g, "T")
    .replace(/\u0391/g, "A")
    .replace(/[“”"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strip size, volume, pack count, and trailing variant descriptors to derive a shared group key.
 */
export function getVariantGroupKey(rawName) {
  let name = normalizeText(rawName).toLowerCase();

  for (const [pattern, replacement] of QUERY_CORRECTIONS) {
    name = name.replace(pattern, replacement.toLowerCase());
  }

  name = name
    .replace(/\([^)]*\)/g, " ")
    .replace(/[-–]\s*(small|big|medium|large|xl|pack of.*|size\s*\d+.*|\d+\s*(ml|l|ltrs?|liters?|litters?|g|kg|cm|mm|inchs?|inches).*)$/gi, " ")
    .replace(/\bsize\s*\d+(\s*,\s*\d+)*(\s*&\s*\d+)?\b/gi, " ")
    .replace(/\bby\s*\d+\s*(%|cm|mm)\b/gi, " ")
    .replace(/\b\d+\s*(ml|l|ltrs?|liters?|litters?|g|kg|cm|mm|inchs?|inches|%)\b/gi, " ")
    .replace(/\b(small|big|big size|medium|large)\b/gi, " ")
    .replace(/\b(sterile|non\s*sterile|disposable|powder\s*free|powdered)\b/gi, " ")
    .replace(/\b(bottles?|tubes?|packs?|bags?|gloves?|masks?|syringes?|sutures?|bandages?|plasters?|cylinders?|diapers?|needles?|blades?|strips?|kits?|swabs?|sponges?|drapes?|gowns?|tapes?|pads?|aprons?|containers?|wastebins?|finders?)\b/gi, (m) =>
      m.endsWith("s") ? m.slice(0, -1) : m
    )
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return name || normalizeText(rawName).toLowerCase();
}

/**
 * Build a clean medical product image search query from a product name + category.
 */
export function buildSearchQuery(rawName, category = "") {
  let query = normalizeText(rawName);

  for (const [pattern, replacement] of QUERY_CORRECTIONS) {
    query = query.replace(pattern, replacement);
  }

  query = query
    .replace(/[\/|]+/g, " ")
    .replace(/\s*[-–]+\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const lower = query.toLowerCase();
  const hasMedicalContext =
    /(medical|hospital|surgical|laboratory|lab|clinic|diagnostic|vacutainer|stethoscope|catheter|syringe|autoclave|centrifuge|spirometer|nebulizer|oximeter|thermometer|sphygmomanometer|defibrillator|laryngoscope|speculum|suture|gauze|bandage|cannula|microscope|spectrophotometer|analyzer|test kit|rapid test)/.test(
      lower
    );

  if (!hasMedicalContext) {
    if (String(category).includes("LABORATORY")) {
      query = `${query} laboratory medical`;
    } else {
      query = `${query} medical supply`;
    }
  }

  return query;
}

/**
 * Group an array of products by normalized variant key.
 */
export function groupProductsForImages(products = []) {
  const groupMap = new Map();

  for (const product of products) {
    const key = getVariantGroupKey(product.name);
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        groupKey: key,
        displayName: normalizeText(product.name),
        category: product.category,
        searchQuery: buildSearchQuery(product.name, product.category),
        products: [],
      });
    }
    groupMap.get(key).products.push(product);
  }

  return Array.from(groupMap.values());
}
