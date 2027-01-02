/**
 * Automatic matching between a manual reminder's title and the vehicle's
 * existing maintenance records — the "Mantenimiento anterior" suggestion
 * engine.
 *
 * Design rules (product requirements):
 * - Matching is locale-independent: it runs on normalized tokens, never on
 *   translated labels, so Spanish and English inputs cross-match.
 * - Normalization: lowercase, accents stripped, crude singular stemming.
 * - STRONG matches (full coverage of the query's distinctive tokens)
 *   auto-select; WEAK ones (partial coverage) are only ever suggestions
 *   the user picks by hand. Dangerous generic matches are impossible by
 *   construction: connector words (cambio, correa, kit…) never count, so
 *   "correa de distribución" can never match "correa auxiliar" — they
 *   share no distinctive token.
 * - Semantic families cover the catalog components (batería, bujías,
 *   bobina, cables, delco) plus distribution-kit, coolant and valvulina
 *   synonyms, bilingual. A record that changed the part alongside OTHER
 *   parts still changed the part — extra families never degrade a match.
 * - Ordering is pure recency: the latest time the part was touched is
 *   always the best baseline candidate.
 */

import type { MaintenanceRecord } from '@/features/maintenance/types';

/* ---- normalization ---------------------------------------------------- */

/** Lowercase, accents stripped (NFD diacritics), single spaces. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ñ/g, 'n') // ñ survives NFD stripping as n+~ — keep it plain n
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Crude singular stemming — strip ONE trailing 's' from tokens longer than
 * three chars ("cables"→"cable", "bujias"→"bujia", "plugs"→"plug"). Not a
 * linguistics engine: Spanish plurals in -es and irregulars survive
 * half-stemmed, which is fine because both sides of the comparison stem
 * the same way. Short tokens like "mes" are untouched.
 */
function stem(token: string): string {
  return token.length > 3 && token.endsWith('s') ? token.slice(0, -1) : token;
}

/* Words that never carry meaning for matching — connectors, generic
 * maintenance verbs and part-category nouns. "correa"/"belt" live here by
 * design: they are what makes the distribution/auxiliar collision
 * impossible. */
const GENERIC_TOKENS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'y',
  'e',
  'o',
  'u',
  'en',
  'con',
  'para',
  'por',
  'un',
  'una',
  'al',
  'of',
  'the',
  'and',
  'for',
  'with',
  'a',
  'an',
  'to',
  'cambio',
  'cambiar',
  'sustitucion',
  'revision',
  'mantenimiento',
  'kit',
  'correa',
  'pieza',
  'piezas',
  'repuesto',
  'change',
  'replace',
  'replacement',
  'service',
  'maintenance',
  'belt',
  'part',
  'parts',
]);

/** Stemmed tokens with generics removed — the query's distinctive core. */
export function distinctiveTokens(text: string): Set<string> {
  const tokens = normalizeText(text)
    .split(' ')
    .filter(Boolean)
    .map(stem)
    .filter((token) => !GENERIC_TOKENS.has(token) && token.length > 1);
  return new Set(tokens);
}

/* ---- semantic families ------------------------------------------------- */

/**
 * Bilingual token families. A family is "hit" when ANY of its tokens is
 * present; hitting one member covers the whole family (a "spark plugs"
 * query covers the bujía family and vice versa).
 */
const FAMILIES: { id: string; tokens: string[] }[] = [
  { id: 'battery', tokens: ['bateria', 'battery'] },
  { id: 'sparkPlugs', tokens: ['bujia', 'spark', 'plug'] },
  { id: 'coil', tokens: ['bobina', 'coil'] },
  { id: 'cables', tokens: ['cable'] },
  { id: 'distributor', tokens: ['delco', 'distributor'] },
  { id: 'distribution', tokens: ['distribucion', 'distribution', 'timing'] },
  { id: 'coolant', tokens: ['refrigerante', 'anticongelante', 'coolant', 'antifreeze'] },
  { id: 'valvulina', tokens: ['valvulina'] },
];

/* Canonical representative per family token — synonyms collapse to one
 * token on BOTH sides of the comparison, so "anticongelante" in the query
 * and "refrigerante" in the record meet in the middle (coverage stays a
 * strict subset check, no weakening). */
const TOKEN_TO_CANONICAL = new Map<string, string>();
for (const family of FAMILIES) {
  for (const token of family.tokens) {
    TOKEN_TO_CANONICAL.set(token, `f:${family.id}`);
  }
}

function canonicalize(tokens: Set<string>): Set<string> {
  return new Set([...tokens].map((token) => TOKEN_TO_CANONICAL.get(token) ?? token));
}

function familiesHit(tokens: Set<string>): Set<string> {
  const hit = new Set<string>();
  for (const family of FAMILIES) {
    if (family.tokens.some((token) => tokens.has(token))) {
      hit.add(family.id);
    }
  }
  return hit;
}

/* Catalog component keys expand to their family tokens so keyed records
 * match free-text queries in either language. */
const CATALOG_KEY_TOKENS: Record<string, string[]> = {
  battery: ['bateria', 'battery'],
  sparkPlugs: ['bujia', 'spark', 'plug'],
  coil: ['bobina', 'coil'],
  cables: ['cable'],
  distributor: ['delco', 'distributor'],
};

/* Category tokens — bilingual, matching-only (never penalize). */
const CATEGORY_TOKENS: Record<string, string[]> = {
  oil: ['aceite', 'oil'],
  brakes: ['freno', 'brake'],
  tires: ['neumatico', 'tire', 'tyre', 'rueda', 'wheel'],
  inspection: ['inspeccion', 'inspection', 'itv'],
};

/* ---- record token extraction ------------------------------------------- */

interface RecordTokenProfile {
  /** Everything matchable: components, families, category, notes, works. */
  all: Set<string>;
  /** Families spanned by the parts components — the penalty surface. */
  componentFamilies: Set<string>;
}

function stemmedTokensOf(text: string): Set<string> {
  return new Set(
    normalizeText(text)
      .split(' ')
      .filter(Boolean)
      .map(stem)
      .filter((token) => token.length > 1),
  );
}

export function recordTokenProfile(record: MaintenanceRecord): RecordTokenProfile {
  const all = new Set<string>();
  const componentTokens = new Set<string>();

  if (record.parts?.components) {
    for (const component of record.parts.components) {
      const catalog = CATALOG_KEY_TOKENS[component];
      if (catalog) {
        catalog.forEach((token) => {
          all.add(token);
          componentTokens.add(token);
        });
      } else {
        stemmedTokensOf(component).forEach((token) => {
          all.add(token);
          componentTokens.add(token);
        });
      }
    }
  }
  for (const token of CATEGORY_TOKENS[record.category] ?? []) {
    all.add(token);
  }
  if (record.notes) {
    stemmedTokensOf(record.notes).forEach((token) => all.add(token));
  }
  /* Oil details carry real data too ("5w30" etc.) — cheap to include. */
  if (record.oil?.oilType) {
    stemmedTokensOf(record.oil.oilType).forEach((token) => all.add(token));
  }

  return { all: canonicalize(all), componentFamilies: familiesHit(componentTokens) };
}

/* ---- matching ------------------------------------------------------------ */

export interface RecordMatch {
  record: MaintenanceRecord;
  strength: 'strong' | 'weak';
}

/**
 * Ranks the vehicle's records against a reminder title: strongest first,
 * most recent inside each strength. A query with no distinctive core
 * ("correa", "cambio") matches nothing — ambiguous by construction.
 */
export function matchRecordsForTitle(title: string, records: MaintenanceRecord[]): RecordMatch[] {
  const queryDistinctive = canonicalize(distinctiveTokens(title));
  if (queryDistinctive.size === 0) return [];

  const matches: RecordMatch[] = [];
  for (const record of records) {
    const profile = recordTokenProfile(record);
    const hits = [...queryDistinctive].filter((token) => profile.all.has(token));
    if (hits.length === 0) continue;

    /* Full coverage makes the match strong — a record that changed the part
     * ALONGSIDE other parts still changed the part, so extra component
     * families no longer degrade it. Weak means the query's distinctive
     * tokens are only partially covered. */
    const strong = hits.length === queryDistinctive.size;
    matches.push({ record, strength: strong ? 'strong' : 'weak' });
  }

  /* Recency dominates, always: the latest time the part was touched is the
   * best baseline candidate, strong or weak. */
  return matches.sort((a, b) => b.record.performedAt.localeCompare(a.record.performedAt));
}

/** The auto-selection candidate: the most recent STRONG match, if any. */
export function bestStrongMatch(
  title: string,
  records: MaintenanceRecord[],
): MaintenanceRecord | null {
  return matchRecordsForTitle(title, records).find((m) => m.strength === 'strong')?.record ?? null;
}
