import { SelectedBike, SparePart } from '../types';

export interface BikeBrandGroup {
  brand: string;
  models: string[];
}

export const MASTER_BIKE_BRANDS: BikeBrandGroup[] = [
  {
    brand: 'Hero',
    models: [
      'Splendor Plus BS4',
      'Splendor Plus BS6',
      'HF Deluxe BS4',
      'HF Deluxe BS6',
      'Passion Pro',
      'Glamour',
      'Xpulse 200',
    ],
  },
  {
    brand: 'Honda',
    models: [
      'Activa 3G/4G/5G',
      'Activa 6G',
      'Shine 125 BS4',
      'Shine 125 BS6',
      'Unicorn 150/160',
      'Hornet 2.0',
    ],
  },
  {
    brand: 'Bajaj',
    models: [
      'Pulsar 150 (UG3/UG4/BS6)',
      'Pulsar 180',
      'Pulsar NS200',
      'Platina 100/110',
      'CT 100',
      'Avenger 160/220',
    ],
  },
  {
    brand: 'TVS',
    models: [
      'Apache RTR 160/180 (Carb/FI)',
      'Jupiter BS4',
      'Jupiter BS6',
      'Raider 125',
      'XL 100',
      'Radeon BS6',
      'Star City Plus BS6',
    ],
  },
  {
    brand: 'Royal Enfield',
    models: [
      'Classic 350 (Old/UCE)',
      'Classic 350 (Reborn/J-Series)',
      'Bullet 350',
      'Hunter 350',
      'Meteor 350',
    ],
  },
  {
    brand: 'Yamaha',
    models: ['FZ-S V3', 'R15 V3/V4', 'MT-15'],
  },
  {
    brand: 'Suzuki',
    models: ['Access 125', 'Gixxer 150'],
  },
  {
    brand: 'KTM',
    models: ['Duke 200', 'Duke 250', 'Duke 390', 'RC 200', 'RC 390'],
  },
];

export type BikeFitmentStatus = 'exact' | 'universal' | 'none';

const KNOWN_BRAND_PREFIXES = MASTER_BIKE_BRANDS.map((g) => g.brand.toLowerCase());

interface BikeDetectionRule {
  fullBike: string;
  brand: string;
  patterns: RegExp[];
  emission?: 'bs4' | 'bs6';
  engineGen?: 'uce' | 'jseries';
}

/**
 * Detection rules linking real-world Indian spare part titles & descriptions
 * (including hyphens, abbreviations, and common spellings like "Splendor+", "Unicon", "CT-100", "XL-100", "CB Shine")
 * to canonical compatible bike models.
 */
const BIKE_DETECTION_RULES: BikeDetectionRule[] = [
  // Hero
  {
    fullBike: 'Hero Splendor Plus BS4',
    brand: 'Hero',
    emission: 'bs4',
    patterns: [/\bsplendor\s*(plus|\+|pro|nxg|ismart)?\b/i, /\bsuper\s*splendor\b/i, /\bcd\s*100\b/i, /\bcd\s*(dawn|down)\b/i],
  },
  {
    fullBike: 'Hero Splendor Plus BS6',
    brand: 'Hero',
    emission: 'bs6',
    patterns: [/\bsplendor\s*(plus|\+|pro|xtec)?\b/i, /\bsuper\s*splendor\b/i],
  },
  {
    fullBike: 'Hero HF Deluxe BS4',
    brand: 'Hero',
    emission: 'bs4',
    patterns: [/\bhf[\s-]*deluxe\b/i, /\bhf[\s-]*100\b/i, /\bhf[\s-]*dawn\b/i],
  },
  {
    fullBike: 'Hero HF Deluxe BS6',
    brand: 'Hero',
    emission: 'bs6',
    patterns: [/\bhf[\s-]*deluxe\b/i, /\bhf[\s-]*100\b/i],
  },
  {
    fullBike: 'Hero Passion Pro',
    brand: 'Hero',
    patterns: [/\bpassion(\s*(pro|plus|xpro|hz))?\b/i],
  },
  {
    fullBike: 'Hero Glamour',
    brand: 'Hero',
    patterns: [/\bglamour\b/i],
  },
  {
    fullBike: 'Hero Xpulse 200',
    brand: 'Hero',
    patterns: [/\bx[\s-]*pulse(\s*200)?\b/i, /\bimpulse\b/i],
  },

  // Honda
  {
    fullBike: 'Honda Activa 3G/4G/5G',
    brand: 'Honda',
    emission: 'bs4',
    patterns: [/\bactiva\s*(3g|4g|5g|old|het)?\b/i, /\bhonda\s*dio\b/i],
  },
  {
    fullBike: 'Honda Activa 6G',
    brand: 'Honda',
    emission: 'bs6',
    patterns: [/\bactiva\s*(6g|new|125|h[\s-]*smart)?\b/i],
  },
  {
    fullBike: 'Honda Shine 125 BS4',
    brand: 'Honda',
    emission: 'bs4',
    patterns: [/\b(cb\s*)?shine(\s*125)?\b/i, /\bdream\s*yuga\b/i, /\bd\/yuga\b/i],
  },
  {
    fullBike: 'Honda Shine 125 BS6',
    brand: 'Honda',
    emission: 'bs6',
    patterns: [/\b(cb\s*)?shine(\s*125)?\b/i, /\bsp[\s-]*125\b/i],
  },
  {
    fullBike: 'Honda Unicorn 150/160',
    brand: 'Honda',
    patterns: [/\b(cb\s*)?unico[rn]n?(\s*(150|160))?\b/i],
  },
  {
    fullBike: 'Honda Hornet 2.0',
    brand: 'Honda',
    patterns: [/\bhornet(\s*(2\.0|160r?))?\b/i],
  },

  // Bajaj
  {
    fullBike: 'Bajaj Pulsar 150 (UG3/UG4/BS6)',
    brand: 'Bajaj',
    patterns: [/\bpulsar\s*150\b/i, /\bpulsar\s*ug[\s-]*[345]\b/i, /\bpulsar\s*(old|dtsi|twin\s*disc)\b/i],
  },
  {
    fullBike: 'Bajaj Pulsar 180',
    brand: 'Bajaj',
    patterns: [/\bpulsar\s*180\b/i],
  },
  {
    fullBike: 'Bajaj Pulsar NS200',
    brand: 'Bajaj',
    patterns: [/\b(pulsar\s*)?ns[\s-]*200\b/i, /\b(pulsar\s*)?ns[\s-]*160\b/i, /\b(pulsar\s*)?as[\s-]*150\b/i],
  },
  {
    fullBike: 'Bajaj Platina 100/110',
    brand: 'Bajaj',
    patterns: [/\bplatina(\s*(100|110))?\b/i],
  },
  {
    fullBike: 'Bajaj CT 100',
    brand: 'Bajaj',
    patterns: [/\bct[\s-]*100\b/i, /\bct[\s-]*110\b/i],
  },
  {
    fullBike: 'Bajaj Avenger 160/220',
    brand: 'Bajaj',
    patterns: [/\bavenger(\s*(150|160|220))?\b/i],
  },

  // TVS
  {
    fullBike: 'TVS Apache RTR 160/180 (Carb/FI)',
    brand: 'TVS',
    patterns: [/\bapache(\s*rtr)?(\s*(160|180|200|4v|2v|fi))?\b/i],
  },
  {
    fullBike: 'TVS Jupiter BS4',
    brand: 'TVS',
    emission: 'bs4',
    patterns: [/\bjupiter(\s*(old|classic|zx|bs4))?\b/i],
  },
  {
    fullBike: 'TVS Jupiter BS6',
    brand: 'TVS',
    emission: 'bs6',
    patterns: [/\bjupiter(\s*(bs6|125|new|zx|classic))?\b/i],
  },
  {
    fullBike: 'TVS Raider 125',
    brand: 'TVS',
    patterns: [/\braider(\s*125)?\b/i],
  },
  {
    fullBike: 'TVS XL 100',
    brand: 'TVS',
    patterns: [/\bxl[\s-]*100\b/i],
  },
  {
    fullBike: 'TVS Radeon BS6',
    brand: 'TVS',
    patterns: [/\bradeon\b/i],
  },
  {
    fullBike: 'TVS Star City Plus BS6',
    brand: 'TVS',
    patterns: [/\bstar\s*city(\s*plus|\+)?\b/i, /\bstar\s*sport\b/i, /\btvs\s*sport\b/i, /\bphoenix\s*125\b/i],
  },

  // Royal Enfield
  {
    fullBike: 'Royal Enfield Classic 350 (Old/UCE)',
    brand: 'Royal Enfield',
    engineGen: 'uce',
    patterns: [/\bclassic\s*350\b/i, /\broyal\s*enfield(\s*classic)?\b/i],
  },
  {
    fullBike: 'Royal Enfield Classic 350 (Reborn/J-Series)',
    brand: 'Royal Enfield',
    engineGen: 'jseries',
    patterns: [/\bclassic\s*350\b/i, /\broyal\s*enfield(\s*classic)?\b/i],
  },
  {
    fullBike: 'Royal Enfield Bullet 350',
    brand: 'Royal Enfield',
    patterns: [/\bbullet(\s*(350|500|standard|electra))?\b/i],
  },
  {
    fullBike: 'Royal Enfield Hunter 350',
    brand: 'Royal Enfield',
    patterns: [/\bhunter\s*350\b/i],
  },
  {
    fullBike: 'Royal Enfield Meteor 350',
    brand: 'Royal Enfield',
    patterns: [/\bmeteor\s*350\b/i],
  },

  // Yamaha
  {
    fullBike: 'Yamaha FZ-S V3',
    brand: 'Yamaha',
    patterns: [/\bfz[\s-]*s?(\s*(v2|v3|v4|16|25))?\b/i],
  },
  {
    fullBike: 'Yamaha R15 V3/V4',
    brand: 'Yamaha',
    patterns: [/\br[\s-]*15(\s*(v2|v3|v4|m))?\b/i],
  },
  {
    fullBike: 'Yamaha MT-15',
    brand: 'Yamaha',
    patterns: [/\bmt[\s-]*15\b/i],
  },

  // Suzuki
  {
    fullBike: 'Suzuki Access 125',
    brand: 'Suzuki',
    patterns: [/\baccess\s*125\b/i],
  },
  {
    fullBike: 'Suzuki Gixxer 150',
    brand: 'Suzuki',
    patterns: [/\bgixxer(\s*(150|155|250|sf))?\b/i],
  },

  // KTM
  {
    fullBike: 'KTM Duke 200',
    brand: 'KTM',
    patterns: [/\bduke\s*200\b/i],
  },
  {
    fullBike: 'KTM Duke 250',
    brand: 'KTM',
    patterns: [/\bduke\s*250\b/i],
  },
  {
    fullBike: 'KTM Duke 390',
    brand: 'KTM',
    patterns: [/\bduke\s*390\b/i],
  },
  {
    fullBike: 'KTM RC 200',
    brand: 'KTM',
    patterns: [/\brc\s*200\b/i],
  },
  {
    fullBike: 'KTM RC 390',
    brand: 'KTM',
    patterns: [/\brc\s*390\b/i],
  },
];

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Normalizes punctuation, hyphens, plus signs, and common spelling variants
 * so searching "ct 100", "ct-100", "splendor plus", "splendor+", "unicorn", or "unicon" always matches.
 */
function normalizeSearchableText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\bsplendor\+/g, 'splendor plus')
    .replace(/\bunicon\b/g, 'unicorn')
    .replace(/\bd\/yuga\b/g, 'dream yuga')
    .replace(/[\/|_(),–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripVariantParentheses(value: string): string {
  return value
    .replace(/\([^)]*\)/g, '')
    .replace(/\bbs[46]\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEmissionTag(value: string): 'bs4' | 'bs6' | null {
  const lower = value.toLowerCase();
  const hasBs4 = /\bbs[\s-]*4\b/.test(lower) || /\bold\s*model\b/.test(lower) || /\b3g\b|\b4g\b|\b5g\b/.test(lower);
  const hasBs6 = /\bbs[\s-]*6\b/.test(lower) || /\bnew\s*model\b/.test(lower) || /\b6g\b/.test(lower);
  if (hasBs4 && !hasBs6) return 'bs4';
  if (hasBs6 && !hasBs4) return 'bs6';
  return null;
}

function extractEngineGenTag(value: string): 'uce' | 'jseries' | null {
  const lower = value.toLowerCase();
  const hasUce = lower.includes('old/uce') || /\buce\b/.test(lower) || /\bold\s*model\b/.test(lower);
  const hasJ = lower.includes('reborn') || lower.includes('j-series') || lower.includes('j series');
  if (hasUce && !hasJ) return 'uce';
  if (hasJ && !hasUce) return 'jseries';
  return null;
}

/**
 * Extracts canonical compatible bike models directly from a spare part's name & description.
 * Respects BS4/BS6 and Old/Reborn emission/generation cues when explicitly present.
 */
export function extractCompatibleBikesFromText(name?: string, description?: string): string[] {
  const combined = `${name || ''} ${description || ''}`.trim();
  if (!combined) return [];

  const textEmission = extractEmissionTag(combined);
  const textGen = extractEngineGenTag(combined);
  const detected: string[] = [];

  for (const rule of BIKE_DETECTION_RULES) {
    if (rule.emission && textEmission && rule.emission !== textEmission) {
      continue;
    }
    if (rule.engineGen && textGen && rule.engineGen !== textGen) {
      continue;
    }
    if (rule.patterns.some((rx) => rx.test(combined))) {
      if (!detected.includes(rule.fullBike)) {
        detected.push(rule.fullBike);
      }
    }
  }

  return detected;
}

/**
 * Merges bikes detected from a part's name & description with its explicitly tagged compatibleBikes,
 * putting name/description-verified bikes first so customers and search always see accurate fitment.
 */
export function getEffectiveCompatibleBikes(
  product: Pick<SparePart, 'compatibleBikes'> & Partial<Pick<SparePart, 'name' | 'description'>>
): string[] {
  const detected = extractCompatibleBikesFromText(product.name, product.description);
  const explicit = Array.isArray(product.compatibleBikes) ? product.compatibleBikes : [];

  const result: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (bike: string) => {
    const clean = bike.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  };

  detected.forEach(pushUnique);
  explicit.forEach(pushUnique);

  return result;
}

/**
 * Checks whether a single product compatibility tag matches a selected bike.
 * Supports exact BS4/BS6 and J-Series/UCE matching while remaining backward-compatible
 * with legacy Firestore tags like "Hero Splendor Plus" or "Royal Enfield Classic 350".
 */
export function doesBikeTagMatch(tag: string, selectedBike: SelectedBike): boolean {
  const cleanTag = normalizeText(tag);
  if (!cleanTag) return false;

  const brand = normalizeText(selectedBike.brand);
  const model = normalizeText(selectedBike.model);
  const fullSelected = normalizeText(`${selectedBike.brand} ${selectedBike.model}`);

  // 1. Exact full or exact model match
  if (cleanTag === fullSelected || cleanTag === model) {
    return true;
  }

  // 2. Respect conflicting explicit emission or engine-generation tags (e.g., BS4 vs BS6, UCE vs Reborn)
  const tagEmission = extractEmissionTag(cleanTag);
  const selEmission = extractEmissionTag(model);
  if (tagEmission && selEmission && tagEmission !== selEmission) {
    return false;
  }

  const tagGen = extractEngineGenTag(cleanTag);
  const selGen = extractEngineGenTag(model);
  if (tagGen && selGen && tagGen !== selGen) {
    return false;
  }

  // 3. Direct substring match when tags don't conflict
  const normTag = normalizeSearchableText(cleanTag);
  const normModel = normalizeSearchableText(model);
  const normFull = normalizeSearchableText(fullSelected);

  if (normTag.includes(normModel) || normFull.includes(normTag)) {
    // Prevent matching just the brand name alone (e.g. tag = "hero")
    if (normTag !== brand && normTag.length >= 4) {
      return true;
    }
  }

  // 4. Handle slash-grouped variants like "Unicorn 150/160", "R15 V3/V4", "Apache RTR 160/180 (Carb/FI)"
  const baseSelectedModel = stripVariantParentheses(model);
  const baseTag = stripVariantParentheses(cleanTag);

  if (baseSelectedModel && baseTag) {
    const tagHasSelectedBrand = !brand || baseTag.includes(brand) || !KNOWN_BRAND_PREFIXES.some((b) => baseTag.startsWith(b));
    if (!tagHasSelectedBrand) return false;

    const baseTagWithoutBrand = brand && baseTag.startsWith(brand) ? baseTag.slice(brand.length).trim() : baseTag;

    if (
      baseTagWithoutBrand &&
      (baseTagWithoutBrand === baseSelectedModel ||
        baseSelectedModel.includes(baseTagWithoutBrand) ||
        baseTagWithoutBrand.includes(baseSelectedModel))
    ) {
      return true;
    }

    // Expand slash numbers/tokens e.g. "r15 v3/v4" -> ["r15 v3", "r15 v4"], "unicorn 150/160" -> ["unicorn 150", "unicorn 160"]
    const slashMatch = baseSelectedModel.match(/^(.*?)(\S+\/\S+)(.*)$/);
    if (slashMatch) {
      const prefix = slashMatch[1].trim();
      const options = slashMatch[2].split('/').map((s) => s.trim()).filter(Boolean);
      const suffix = slashMatch[3].trim();
      for (const opt of options) {
        const candidate = normalizeText(`${prefix} ${opt} ${suffix}`);
        if (candidate && (baseTagWithoutBrand === candidate || baseTagWithoutBrand.includes(candidate))) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Determines whether a product is universal (explicit boolean flag, legacy "Universal" tag,
 * or universal mention in name/description).
 */
export function isProductUniversal(
  product: Pick<SparePart, 'isUniversal' | 'compatibleBikes'> & Partial<Pick<SparePart, 'name' | 'description'>>
): boolean {
  if (product.isUniversal) return true;
  const bikes = Array.isArray(product.compatibleBikes) ? product.compatibleBikes : [];
  if (
    bikes.some((b) => {
      const lower = normalizeText(b);
      return lower === 'universal' || lower === 'universal fit' || lower === 'all bikes';
    })
  ) {
    return true;
  }
  const combined = `${product.name || ''} ${product.description || ''}`.toLowerCase();
  return /\buniversal\s*(fit|part)?\b/.test(combined) || /\ball\s*(2[\s-]*wheelers|two[\s-]*wheelers|bikes)\b/.test(combined);
}

/**
 * Evaluates fitment status of a product against the currently selected bike,
 * linking BOTH explicit compatibleBikes AND bikes mentioned in the part's name & description.
 */
export function getProductFitmentStatus(
  product: Pick<SparePart, 'isUniversal' | 'compatibleBikes'> & Partial<Pick<SparePart, 'name' | 'description'>>,
  selectedBike: SelectedBike | null
): BikeFitmentStatus {
  if (!selectedBike) {
    return isProductUniversal(product) ? 'universal' : 'none';
  }

  const effectiveBikes = getEffectiveCompatibleBikes(product);
  if (effectiveBikes.some((tag) => doesBikeTagMatch(tag, selectedBike))) {
    return 'exact';
  }

  // Fallback direct check on normalized name + description for custom/unlisted models
  const textBlob = normalizeSearchableText(`${product.name || ''} ${product.description || ''}`);
  if (textBlob) {
    const cleanModel = normalizeSearchableText(stripVariantParentheses(selectedBike.model));
    const textEmission = extractEmissionTag(textBlob);
    const selEmission = extractEmissionTag(selectedBike.model);
    const emissionCompatible = !textEmission || !selEmission || textEmission === selEmission;

    if (emissionCompatible && cleanModel.length >= 4 && textBlob.includes(cleanModel)) {
      return 'exact';
    }
  }

  if (isProductUniversal(product)) {
    return 'universal';
  }

  return 'none';
}

/**
 * Hindi / Hinglish & Indian two-wheeler mechanic phrase synonyms.
 * Each phrase expands to a group of canonical search terms (at least one must match).
 */
const MECHANIC_PHRASE_SYNONYMS: Array<{ phrase: string; anyOf: string[] }> = [
  { phrase: 'chain set', anyOf: ['chain', 'sprocket', 'drive kit', 'rolon'] },
  { phrase: 'chain spoket', anyOf: ['chain', 'sprocket'] },
  { phrase: 'chain sprocket', anyOf: ['chain', 'sprocket'] },
  { phrase: 'garari set', anyOf: ['sprocket', 'chain', 'gear'] },
  { phrase: 'brake shoe', anyOf: ['brake shoe', 'brake pad', 'brake', 'drum', 'liner'] },
  { phrase: 'break shoe', anyOf: ['brake shoe', 'brake pad', 'brake', 'drum', 'liner'] },
  { phrase: 'brake pad', anyOf: ['brake pad', 'disc pad', 'brake', 'rotor', 'caliper'] },
  { phrase: 'break pad', anyOf: ['brake pad', 'disc pad', 'brake', 'rotor', 'caliper'] },
  { phrase: 'disc pad', anyOf: ['brake pad', 'disc', 'rotor', 'brake', 'caliper'] },
  { phrase: 'disk pad', anyOf: ['brake pad', 'disc', 'rotor', 'brake', 'caliper'] },
  { phrase: 'brake leather', anyOf: ['brake', 'shoe', 'pad', 'liner'] },
  { phrase: 'brake wire', anyOf: ['brake cable', 'front brake', 'rear brake', 'cable'] },
  { phrase: 'clutch wire', anyOf: ['clutch cable', 'clutch'] },
  { phrase: 'cluch wire', anyOf: ['clutch cable', 'clutch'] },
  { phrase: 'clutch cable', anyOf: ['clutch cable', 'clutch'] },
  { phrase: 'cluch cable', anyOf: ['clutch cable', 'clutch'] },
  { phrase: 'clutch plate', anyOf: ['clutch plate', 'clutch', 'friction plate', 'mk'] },
  { phrase: 'cluch plate', anyOf: ['clutch plate', 'clutch', 'friction plate', 'mk'] },
  { phrase: 'race wire', anyOf: ['accelerator', 'throttle', 'race cable'] },
  { phrase: 'race cable', anyOf: ['accelerator', 'throttle'] },
  { phrase: 'accelerator wire', anyOf: ['accelerator', 'throttle'] },
  { phrase: 'meter wire', anyOf: ['speedometer', 'speedo', 'meter cable'] },
  { phrase: 'meter cable', anyOf: ['speedometer', 'speedo', 'meter'] },
  { phrase: 'kanta wire', anyOf: ['speedometer', 'speedo', 'meter'] },
  { phrase: 'engine oil', anyOf: ['engine oil', 'oil', 'lubricant', '4t', 'motul', 'castrol', 'gulf'] },
  { phrase: 'mobil oil', anyOf: ['engine oil', 'oil', 'lubricant', '4t', 'motul'] },
  { phrase: 'air filter', anyOf: ['air filter', 'filter', 'foam'] },
  { phrase: 'hawa filter', anyOf: ['air filter', 'filter'] },
  { phrase: 'oil filter', anyOf: ['oil filter', 'filter'] },
  { phrase: 'fork seal', anyOf: ['fork seal', 'oil seal', 'fork', 'suspension'] },
  { phrase: 'oil seal', anyOf: ['oil seal', 'fork seal', 'seal'] },
  { phrase: 'cone set', anyOf: ['cone', 'ball race', 'racer', 'steering', 'handle'] },
  { phrase: 'ball racer', anyOf: ['cone', 'ball race', 'steering', 'bearing'] },
  { phrase: 'ball race', anyOf: ['cone', 'ball race', 'steering', 'bearing'] },
  { phrase: 'ring piston', anyOf: ['piston', 'cylinder', 'ring'] },
  { phrase: 'piston ring', anyOf: ['piston', 'cylinder', 'ring'] },
  { phrase: 'block piston', anyOf: ['cylinder', 'piston', 'block'] },
  { phrase: 'bore kit', anyOf: ['cylinder', 'piston', 'block'] },
  { phrase: 'chakka bearing', anyOf: ['bearing', 'wheel bearing', 'hub'] },
  { phrase: 'wheel bearing', anyOf: ['bearing', 'wheel', 'tata', 'skf'] },
  { phrase: 'spark plug', anyOf: ['spark plug', 'plug', 'ignition'] },
  { phrase: 'head light', anyOf: ['headlight', 'headlamp', 'light', 'led', 'bulb'] },
  { phrase: 'side glass', anyOf: ['mirror', 'rear view'] },
];

/**
 * Single-word Hindi / Hinglish / mechanic slang synonyms.
 */
const MECHANIC_WORD_SYNONYMS: Record<string, string[]> = {
  break: ['brake'],
  brakes: ['brake'],
  shoe: ['shoe', 'pad', 'brake', 'liner'],
  shoes: ['shoe', 'pad', 'brake', 'liner'],
  pad: ['pad', 'shoe', 'brake', 'disc'],
  pads: ['pad', 'shoe', 'brake', 'disc'],
  disk: ['disc', 'rotor', 'brake'],
  cluch: ['clutch'],
  kalach: ['clutch'],
  clatch: ['clutch'],
  wire: ['cable', 'wire'],
  taar: ['cable', 'wire'],
  tar: ['cable', 'wire'],
  chane: ['chain'],
  spoket: ['sprocket'],
  garari: ['sprocket', 'chain', 'gear'],
  mobil: ['oil', 'lubricant', '4t', 'motul'],
  mobiloil: ['oil', 'lubricant', '4t', 'motul'],
  tel: ['oil', 'lubricant'],
  bering: ['bearing'],
  bairing: ['bearing'],
  chakka: ['wheel', 'hub', 'bearing', 'rim'],
  shocker: ['shock', 'suspension', 'fork', 'absorber'],
  shoker: ['shock', 'suspension', 'fork', 'absorber'],
  shockerz: ['shock', 'suspension', 'fork'],
  exilator: ['accelerator', 'throttle'],
  acelerator: ['accelerator', 'throttle'],
  speedo: ['speedometer', 'speedo', 'meter'],
  meter: ['speedometer', 'speedo', 'meter'],
  hawa: ['air'],
  paking: ['gasket', 'packing', 'seal'],
  packing: ['gasket', 'packing', 'seal'],
  sheesha: ['mirror', 'glass', 'visor'],
  shisha: ['mirror', 'glass', 'visor'],
  batri: ['battery'],
  haran: ['horn'],
  batti: ['light', 'lamp', 'headlight', 'bulb', 'led'],
  muthiya: ['grip', 'handle'],
  scooty: ['activa', 'jupiter', 'access', 'dio', 'scooter'],
  scooter: ['activa', 'jupiter', 'access', 'dio', 'scooter'],
  splender: ['splendor'],
  spalendor: ['splendor'],
  pulser: ['pulsar'],
  pluser: ['pulsar'],
  enfield: ['royal enfield', 'classic', 'bullet', 'hunter', 'meteor'],
  bulet: ['bullet', 'classic', 'royal enfield'],
  apachi: ['apache'],
  apche: ['apache'],
  aktiva: ['activa'],
  glamer: ['glamour'],
  pasion: ['passion'],
  delux: ['deluxe'],
  platin: ['platina'],
};

/**
 * Multi-token smart search linking part name, description, OEM part number (with or without dashes),
 * brand, category, Hindi/mechanic keywords (e.g. "chain set", "brake shoe"), and effective compatible bikes.
 */
export function matchesProductSearch(
  product: Pick<SparePart, 'name' | 'description' | 'partNumber' | 'brand' | 'category' | 'compatibleBikes' | 'isUniversal'>,
  rawQuery: string
): boolean {
  const normalizedQuery = normalizeSearchableText(rawQuery);
  if (!normalizedQuery) return true;

  const effectiveBikes = getEffectiveCompatibleBikes(product);
  const compactPartNumber = (product.partNumber || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const compactQuery = normalizedQuery.replace(/\s+/g, '');

  // Fast-path: direct compact OEM / SKU code match (e.g. "SCAOIL00004" matches "SCA-OIL-00004")
  if (compactQuery.length >= 3 && compactPartNumber && compactPartNumber.includes(compactQuery)) {
    return true;
  }

  const haystack = normalizeSearchableText(
    [
      product.name,
      product.description,
      product.partNumber,
      compactPartNumber,
      product.brand,
      product.category,
      ...effectiveBikes,
      isProductUniversal(product) ? 'universal all bikes' : '',
    ].join(' ')
  );

  // Extract recognized multi-word Hindi/mechanic phrases first
  let remainingQuery = normalizedQuery;
  const requiredGroups: string[][] = [];

  for (const entry of MECHANIC_PHRASE_SYNONYMS) {
    const phraseRx = new RegExp(`\\b${entry.phrase.replace(/\s+/g, '\\s+')}\\b`, 'g');
    if (phraseRx.test(remainingQuery)) {
      requiredGroups.push([entry.phrase, ...entry.anyOf]);
      remainingQuery = remainingQuery.replace(phraseRx, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // Expand remaining individual tokens with mechanic/spelling synonyms
  const remainingTokens = remainingQuery.split(' ').filter(Boolean);
  for (const token of remainingTokens) {
    const synonyms = MECHANIC_WORD_SYNONYMS[token];
    if (synonyms && synonyms.length > 0) {
      requiredGroups.push([token, ...synonyms]);
    } else {
      requiredGroups.push([token]);
    }
  }

  return requiredGroups.every((group) =>
    group.some((candidate) => haystack.includes(candidate))
  );
}

/**
 * Formats a full bike string (e.g., "Hero Splendor Plus BS6") into a compact display label ("Splendor Plus BS6").
 */
export function formatCompactBikeName(fullName: string): string {
  const trimmed = fullName.trim();
  const lower = trimmed.toLowerCase();
  for (const group of MASTER_BIKE_BRANDS) {
    const prefix = `${group.brand.toLowerCase()} `;
    if (lower.startsWith(prefix)) {
      return trimmed.slice(prefix.length).trim();
    }
  }
  return trimmed;
}

export function getSelectedBikeFullName(bike: SelectedBike): string {
  return `${bike.brand} ${bike.model}`.trim();
}

/**
 * Lightweight text-only search & bike compatibility index entry for a single spare part.
 * Deliberately excludes imageUrl, images, and heavy presentation fields so filtering 2,000+ parts
 * runs in a few milliseconds without touching image strings or re-running regex detection per keystroke.
 */
export interface ProductSearchIndexEntry {
  id: string;
  categoryLower: string;
  nameLower: string;
  brandLower: string;
  compactPartNumber: string;
  effectiveBikes: string[];
  effectiveBikesLower: string[];
  isUniversal: boolean;
  searchHaystack: string;
  normalizedNameDesc: string;
  textEmission: 'bs4' | 'bs6' | null;
}

export interface CompiledProductSearch {
  isEmpty: boolean;
  compactQuery: string;
  requiredGroups: string[][];
}

export function buildProductSearchIndex(
  product: Pick<
    SparePart,
    'id' | 'name' | 'description' | 'partNumber' | 'brand' | 'category' | 'compatibleBikes' | 'isUniversal'
  >
): ProductSearchIndexEntry {
  const effectiveBikes = getEffectiveCompatibleBikes(product);
  const compactPartNumber = (product.partNumber || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const universal = isProductUniversal(product);
  const nameAndDesc = `${product.name || ''} ${product.description || ''}`;
  const normalizedNameDesc = normalizeSearchableText(nameAndDesc);

  const searchHaystack = normalizeSearchableText(
    [
      product.name,
      product.description,
      product.partNumber,
      compactPartNumber,
      product.brand,
      product.category,
      ...effectiveBikes,
      universal ? 'universal all bikes' : '',
    ].join(' ')
  );

  return {
    id: product.id,
    categoryLower: (product.category || '').trim().toLowerCase(),
    nameLower: (product.name || '').toLowerCase(),
    brandLower: (product.brand || '').toLowerCase(),
    compactPartNumber,
    effectiveBikes,
    effectiveBikesLower: effectiveBikes.map((b) => b.toLowerCase()),
    isUniversal: universal,
    searchHaystack,
    normalizedNameDesc,
    textEmission: extractEmissionTag(normalizedNameDesc),
  };
}

/**
 * Compiles a raw user search query once per keystroke instead of recompiling 40+ regexes per product.
 */
export function compileSearchQuery(rawQuery: string): CompiledProductSearch {
  const normalizedQuery = normalizeSearchableText(rawQuery);
  if (!normalizedQuery) {
    return { isEmpty: true, compactQuery: '', requiredGroups: [] };
  }

  const compactQuery = normalizedQuery.replace(/\s+/g, '');
  let remainingQuery = normalizedQuery;
  const requiredGroups: string[][] = [];

  for (const entry of MECHANIC_PHRASE_SYNONYMS) {
    const phraseRx = new RegExp(`\\b${entry.phrase.replace(/\s+/g, '\\s+')}\\b`, 'g');
    if (phraseRx.test(remainingQuery)) {
      requiredGroups.push([entry.phrase, ...entry.anyOf]);
      remainingQuery = remainingQuery.replace(phraseRx, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  const remainingTokens = remainingQuery.split(' ').filter(Boolean);
  for (const token of remainingTokens) {
    const synonyms = MECHANIC_WORD_SYNONYMS[token];
    if (synonyms && synonyms.length > 0) {
      requiredGroups.push([token, ...synonyms]);
    } else {
      requiredGroups.push([token]);
    }
  }

  return {
    isEmpty: false,
    compactQuery,
    requiredGroups,
  };
}

export function matchesIndexedProductSearch(
  entry: ProductSearchIndexEntry,
  compiled: CompiledProductSearch
): boolean {
  if (compiled.isEmpty) return true;
  if (
    compiled.compactQuery.length >= 3 &&
    entry.compactPartNumber &&
    entry.compactPartNumber.includes(compiled.compactQuery)
  ) {
    return true;
  }
  return compiled.requiredGroups.every((group) =>
    group.some((candidate) => entry.searchHaystack.includes(candidate))
  );
}

export function getIndexedProductFitmentStatus(
  entry: ProductSearchIndexEntry,
  selectedBike: SelectedBike | null
): BikeFitmentStatus {
  if (!selectedBike) {
    return entry.isUniversal ? 'universal' : 'none';
  }

  if (entry.effectiveBikes.some((tag) => doesBikeTagMatch(tag, selectedBike))) {
    return 'exact';
  }

  if (entry.normalizedNameDesc) {
    const cleanModel = normalizeSearchableText(stripVariantParentheses(selectedBike.model));
    const selEmission = extractEmissionTag(selectedBike.model);
    const emissionCompatible =
      !entry.textEmission || !selEmission || entry.textEmission === selEmission;

    if (emissionCompatible && cleanModel.length >= 4 && entry.normalizedNameDesc.includes(cleanModel)) {
      return 'exact';
    }
  }

  return entry.isUniversal ? 'universal' : 'none';
}

