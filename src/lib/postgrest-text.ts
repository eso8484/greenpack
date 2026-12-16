/**
 * Typed text made safe inside a PostgREST filter string, such as
 * `.or(`name.ilike.%${likeTerm(q)}%,description.ilike.%${likeTerm(q)}%`)`.
 *
 * In that string a comma starts another condition and brackets group them, so
 * a search for `x,is_verified.eq.true` used to add a filter of its own. Those
 * characters, quotes, backslashes and PostgREST's `*` wildcard become spaces;
 * the LIKE wildcards `%` and `_` are escaped so they match themselves.
 * Client-safe.
 */
export function likeTerm(text: string, maxLength = 100): string {
  return text
    .replace(/[,()"\\*]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength)
    .replace(/[%_]/g, "\\$&");
}
