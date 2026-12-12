/**
 * Deterministic reader for a sale written as free text in Spanish (Bloque 2A,
 * Flujo 1). It needs no network and no API key. It returns what it can read and
 * leaves the rest to the dialog. Amounts are integer minor units (centavos) and
 * never pass through floating point.
 */

export type SaleTextBilling = "pending_invoice" | "no_invoice";

export type ParsedSaleText = {
  /** A sale verb (vendí, cerré, venta, ...) is present. */
  readonly intent: boolean;
  readonly customerName: string | null;
  readonly description: string | null;
  readonly amountMinor: bigint | null;
  readonly billingStatus: SaleTextBilling | null;
};

const SALE_VERB = /\b(vendi|vendimos|cerre|cerramos|venta|facture|facturamos)\b/;
const NO_INVOICE = /\b(sin factur\w*|en negro|informal(es)?|sin blanco)\b/;
const WITH_INVOICE = /\b(con factur\w*|factur(ada|ado|ar)|a facturar|factura [abc]\b|con fact\b)/;
const UNIT_WORDS = /^(meses?|dias?|horas?|semanas?|anos?|cuotas?|unidades?|veces|x)\b/;
const LEGAL_SUFFIX_TOKENS = new Set(["sa", "srl", "sas", "ltd", "sau", "scs"]);

/**
 * Amount in ARS as minor units. Accepts "$450.000", "450000", "450.000,50",
 * "$180k", "180 mil", "1,5 M", "1.5 millones". Returns null when no amount is
 * readable. Used directly for an answer to the amount question.
 */
export function parseArsAmount(text: string): bigint | null {
  const trimmed = text.trim();
  const whole = /^\$?\s*(\d[\d.,]*)\s*(mil|millones|millón|millon|k|m)?$/i.exec(trimmed);
  if (whole === null) {
    return null;
  }
  return amountFrom(whole[1] ?? "", whole[2] ?? null);
}

export function parseSaleText(text: string): ParsedSaleText {
  const folded = foldText(text);
  const verb = SALE_VERB.exec(folded);
  const amount = pickAmount(text);
  const billingStatus = billingOf(folded);
  if (verb === null) {
    return {
      intent: false,
      customerName: null,
      description: null,
      amountMinor: amount?.minor ?? null,
      billingStatus,
    };
  }
  const afterVerb = verb.index + verb[0].length;
  const marker = /\b(a|con|para)\s+/g;
  marker.lastIndex = afterVerb;
  const found = marker.exec(folded);
  if (found === null) {
    return {
      intent: true,
      customerName: null,
      description: null,
      amountMinor: amount?.minor ?? null,
      billingStatus,
    };
  }
  const nameStart = found.index + found[0].length;
  const nameEnd = clientEnd(folded, nameStart);
  const customerName = cleanName(text.slice(nameStart, nameEnd));
  let rest = text.slice(nameEnd);
  if (amount !== null) {
    rest = rest.slice(0, amount.start - nameEnd) + " " + rest.slice(amount.end - nameEnd);
  }
  const description = descriptionFrom(rest);
  return {
    intent: true,
    customerName: customerName === "" ? null : customerName,
    description,
    amountMinor: amount?.minor ?? null,
    billingStatus,
  };
}

/** Lowercase, no accents, legal suffixes removed. Used to compare names. */
export function normalizeName(value: string): string {
  const tokens = foldText(value)
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((token) => token !== "");
  const kept: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? "";
    if (LEGAL_SUFFIX_TOKENS.has(token)) {
      continue;
    }
    if (token === "s" && tokens[index + 1] === "a") {
      index += 1;
      continue;
    }
    if (token === "s" && tokens[index + 1] === "r" && tokens[index + 2] === "l") {
      index += 2;
      continue;
    }
    kept.push(token);
  }
  return kept.join(" ");
}

export type NameCandidate = { readonly id: string; readonly name: string };

/**
 * Customers that could be the one the user means, best first. An exact normalized
 * name wins. A name that contains the other, or a small typo, also counts.
 */
export function rankNameMatches(
  query: string,
  candidates: readonly NameCandidate[],
  limit = 5,
): NameCandidate[] {
  const wanted = normalizeName(query);
  if (wanted === "") {
    return [];
  }
  const scored = candidates
    .map((candidate) => ({ candidate, score: nameScore(wanted, normalizeName(candidate.name)) }))
    .filter((entry) => entry.score >= 0.6)
    .sort((a, b) => b.score - a.score || a.candidate.name.localeCompare(b.candidate.name));
  return scored.slice(0, limit).map((entry) => entry.candidate);
}

export function nameScore(wanted: string, actual: string): number {
  if (actual === "" || wanted === "") {
    return 0;
  }
  if (wanted === actual) {
    return 1;
  }
  if (
    wanted.length >= 4 &&
    actual.length >= 4 &&
    (actual.includes(wanted) || wanted.includes(actual))
  ) {
    return 0.9;
  }
  const a = wanted.split(" ");
  const b = actual.split(" ");
  const shared = a.filter((token) => b.includes(token)).length;
  const jaccard = shared / new Set([...a, ...b]).size;
  if (jaccard >= 0.5) {
    return 0.75;
  }
  if (Math.max(wanted.length, actual.length) >= 6) {
    const distance = levenshtein(wanted, actual);
    if (distance <= 2) {
      return 0.7;
    }
  }
  return 0;
}

/**
 * Amount found in a sentence. A "$" wins, then a suffix (k, mil, M, millones),
 * then a plain number of at least 1000 that is not followed by a unit word.
 */
export function pickAmount(text: string): { minor: bigint; start: number; end: number } | null {
  const pattern =
    /(\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:,\d{1,2})?|\d+(?:\.\d{1,2})?)(?:\s*(mil|millones|millón|millon|k|m)(?![a-záéíóúñ]))?/giu;
  const candidates: Array<{ minor: bigint; start: number; end: number; rank: number }> = [];
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const digits = match[2] ?? "";
    const suffix = match[3] ?? null;
    const minor = amountFrom(digits, suffix);
    if (minor === null || minor <= 0n) {
      continue;
    }
    const afterWord = text.slice(end).trimStart().toLowerCase();
    if (match[1] !== undefined) {
      candidates.push({ minor, start, end, rank: 3 });
    } else if (suffix !== null) {
      candidates.push({ minor, start, end, rank: 2 });
    } else if (!UNIT_WORDS.test(afterWord) && minor >= 100000n) {
      candidates.push({ minor, start, end, rank: 1 });
    }
  }
  if (candidates.length === 0) {
    return null;
  }
  candidates.sort((a, b) => b.rank - a.rank || b.start - a.start);
  const best = candidates[0];
  return best === undefined ? null : { minor: best.minor, start: best.start, end: best.end };
}

/** Converts a numeric token to minor units without floating point. */
export function amountFrom(raw: string, suffix: string | null): bigint | null {
  let integer: string;
  let fraction = "";
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(raw)) {
    const [whole = "", decimals = ""] = raw.split(",");
    integer = whole.replace(/\./g, "");
    fraction = decimals;
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(raw)) {
    const [whole = "", decimals = ""] = raw.split(".");
    integer = whole.replace(/,/g, "");
    fraction = decimals;
  } else if (raw.includes(",")) {
    const [whole = "", decimals = ""] = raw.split(",");
    integer = whole;
    fraction = decimals;
  } else if (raw.includes(".")) {
    const [whole = "", decimals = ""] = raw.split(".");
    integer = whole;
    fraction = decimals;
  } else {
    integer = raw;
  }
  if (!/^\d+$/.test(integer) || !/^\d{0,2}$/.test(fraction)) {
    return null;
  }
  const multiplier = multiplierOf(suffix);
  if (multiplier === null) {
    return null;
  }
  const cents = BigInt(integer) * 100n + BigInt(fraction.padEnd(2, "0") || "0");
  return cents * multiplier;
}

function multiplierOf(suffix: string | null): bigint | null {
  if (suffix === null) {
    return 1n;
  }
  const value = foldText(suffix);
  if (value === "k" || value === "mil") {
    return 1000n;
  }
  if (value === "m" || value === "millon" || value === "millones") {
    return 1000000n;
  }
  return null;
}

function billingOf(folded: string): SaleTextBilling | null {
  if (NO_INVOICE.test(folded)) {
    return "no_invoice";
  }
  if (WITH_INVOICE.test(folded)) {
    return "pending_invoice";
  }
  return null;
}

/** Ends the customer name at the first connector, amount or digit. */
function clientEnd(folded: string, from: number): number {
  const stops = /\s+(por|con|sin|en|y|a facturar)\b|[$,;]|\d/g;
  stops.lastIndex = from;
  const stop = stops.exec(folded);
  return stop === null ? folded.length : stop.index;
}

function descriptionFrom(rest: string): string | null {
  const cut = rest.search(/\s+(por|con|sin|en|a facturar)\b|[$,;]|\b(en negro|informal)/i);
  const value = (cut === -1 ? rest : rest.slice(0, cut)).replace(/\s+/g, " ").trim();
  return value === "" ? null : value;
}

function cleanName(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/[.\-–]+$/, "")
    .trim();
}

/** Lowercase and accent-free, one character at a time so indexes line up. */
function foldText(value: string): string {
  let out = "";
  for (const char of value) {
    const base = char.normalize("NFD").replace(/\p{M}/gu, "");
    out += base.length === char.length ? base.toLowerCase() : char.toLowerCase();
  }
  return out;
}

function levenshtein(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0] ?? 0;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j] ?? 0;
      row[j] = Math.min(
        (row[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return row[b.length] ?? 0;
}
