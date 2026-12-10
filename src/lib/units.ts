/**
 * Quantities as people read them. Client-safe, no imports.
 *
 * A catalogue item is sold by a unit ("1 kg", "500 ml", "tin", "half crate
 * (15 eggs)") and a package line holds N of them. These helpers turn "N units"
 * back into what a shopper expects to see — "25 kg", "1.5 litres", "6 tins" —
 * and, in the admin editor, work out N from a quantity the owner already wrote.
 */

type Measure = { amount: number; dim: "g" | "ml" } | { amount: number; dim: "count"; noun: string };

const MASS_VOLUME = /^(\d+(?:\.\d+)?)\s*(kg|g|grams?|l|litres?|liters?|ml)$/i;

/** "1 kg" → 1000 g, "500 ml" → 500 ml, "tin" → 1 tin, "3 tins" → 3 tins. Null if unreadable. */
export function parseMeasure(text: string): Measure | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const m = MASS_VOLUME.exec(t);
  if (m) {
    const n = Number(m[1]);
    const unit = m[2];
    if (unit === "kg") return { amount: n * 1000, dim: "g" };
    if (unit === "g" || unit.startsWith("gram")) return { amount: n, dim: "g" };
    if (unit === "ml") return { amount: n, dim: "ml" };
    return { amount: n * 1000, dim: "ml" }; // l / litre(s) / liter(s)
  }
  // "tin", "pack" — one of a thing.
  if (/^[a-z]+$/.test(t)) return { amount: 1, dim: "count", noun: singular(t) };
  // "3 tins", "10 packs", "25" (a bare count).
  const c = /^(\d+)(?:\s+([a-z]+))?$/.exec(t);
  if (c) return { amount: Number(c[1]), dim: "count", noun: c[2] ? singular(c[2]) : "" };
  return null;
}

function singular(word: string): string {
  if (word.endsWith("es") && /(?:s|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function plural(word: string, n: number): string {
  if (n === 1) return word;
  return /(?:s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
}

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/**
 * N units of an item, as a shopper reads it: 25 × "1 kg" → "25 kg",
 * 12 × "100 g" → "1.2 kg", 3 × "500 ml" → "1.5 litres", 6 × "tin" → "6 tins",
 * 2 × "pack of 25" → "2 × pack of 25".
 */
export function formatUnits(units: number, unitLabel: string): string {
  const label = unitLabel.trim();
  if (!label) return String(units);
  const m = parseMeasure(label);
  if (m && m.dim === "g") {
    const total = units * m.amount;
    return total >= 1000 ? `${trimNumber(total / 1000)} kg` : `${trimNumber(total)} g`;
  }
  if (m && m.dim === "ml") {
    const total = units * m.amount;
    if (total >= 1000) {
      const litres = total / 1000;
      return `${trimNumber(litres)} ${litres === 1 ? "litre" : "litres"}`;
    }
    return `${trimNumber(total)} ml`;
  }
  if (m && m.dim === "count" && m.amount === 1 && m.noun) return `${units} ${plural(m.noun, units)}`;
  return `${units} × ${label}`;
}

/**
 * How many units of `unitLabel` make `quantityText`, when that is a whole
 * number: ("25 kg", "1 kg") → 25, ("1.5 litres", "500 ml") → 3,
 * ("10 packs", "pack") → 10. Null when the two can't be compared.
 */
export function unitsFromQuantity(quantityText: string, unitLabel: string): number | null {
  const q = parseMeasure(quantityText);
  const u = parseMeasure(unitLabel);
  if (!q || !u || q.dim !== u.dim || u.amount <= 0) return null;
  if (q.dim === "count" && u.dim === "count" && q.noun && u.noun && q.noun !== u.noun) return null;
  const n = q.amount / u.amount;
  return Number.isInteger(n) && n >= 1 ? n : null;
}
