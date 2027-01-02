// Canonical v1 uses the JSON number token -0 instead of stringifying it to 0.
export function canonical(x: unknown) {
  return serialize(x, true);
}
// Trace artifacts keep the public driver field order while preserving -0.
export function serialize(x: unknown, sort = false): string {
  if (Object.is(x, -0)) return "-0";
  if (Array.isArray(x))
    return "[" + x.map((v) => serialize(v, sort)).join(",") + "]";
  if (x && typeof x === "object")
    return (
      "{" +
      Object.entries(x)
        .sort(([a], [b]) => (!sort ? 0 : a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => JSON.stringify(k) + ":" + serialize(v, sort))
        .join(",") +
      "}"
    );
  if (typeof x === "number" && !Number.isFinite(x)) throw Error("nonfinite");
  return JSON.stringify(x);
}
export function bounded(
  text: string,
  mode: "canonical" | "trace" | "native" = "canonical",
) {
  let depth = 0,
    count = 0,
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted && ch === "\\") {
      i++;
      continue;
    }
    if (ch === '"') quoted = !quoted;
    else if (!quoted) {
      if (ch === "[" || ch === "{") {
        depth++;
        count++;
      }
      if (ch === "]" || ch === "}") depth--;
      if (ch === ",") count++;
      if (depth > 64 || count > 100000) throw Error("structure-limit");
    }
  }
  const data = JSON.parse(text, (key, value) => {
    if (["__proto__", "prototype", "constructor"].includes(key))
      throw Error("unsafe-key");
    return value;
  });
  if (
    (mode === "native"
      ? JSON.stringify(data)
      : serialize(data, mode === "canonical")) !== text
  )
    throw Error("noncanonical-or-duplicate");
  return data;
}
