import type { Json } from "@platform/contracts";

export type Difference = { field: string; expected: Json; actual: Json };
// Inputs are bounded, validated JSON snapshots. Compare array order and signed
// zero exactly and report a deterministic JSON pointer irrespective of key order.
export function firstDifference(
  expected: Json,
  actual: Json,
  field = "",
): Difference | null {
  if (Object.is(expected, actual)) return null;
  if (
    expected === null ||
    actual === null ||
    typeof expected !== "object" ||
    typeof actual !== "object" ||
    Array.isArray(expected) !== Array.isArray(actual)
  )
    return { field, expected, actual };
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  for (const key of Array.isArray(expected) ? keys : [...keys].sort()) {
    const path = field + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1");
    const a = Object.hasOwn(expected, key),
      b = Object.hasOwn(actual, key);
    const left = a ? Reflect.get(expected, key) : { missing: true },
      right = b ? Reflect.get(actual, key) : { missing: true };
    if (!a || !b) return { field: path, expected: left, actual: right };
    const difference = firstDifference(left, right, path);
    if (difference) return difference;
  }
  return null;
}
