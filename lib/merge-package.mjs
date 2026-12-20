// A three-way merge of package.json by key, so a dependency bump that conflicts needs no model. A key takes the side
// that changed it; when both changed a version range of the same form, the higher one. Anything else throws.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const RANGE = /^([\^~]?)(\d+)\.(\d+)\.(\d+)$/;

function higher(a, b) {
  const x = RANGE.exec(a), y = RANGE.exec(b);
  if (!x || !y || x[1] !== y[1]) return null;
  for (let i = 2; i <= 4; i++) if (x[i] !== y[i]) return Number(x[i]) > Number(y[i]) ? a : b;
  return a;
}

export function merge3(base, ours, theirs, path = "") {
  if (same(ours, theirs) || same(theirs, base)) return ours;
  if (same(ours, base)) return theirs;
  if (isObject(ours) && isObject(theirs)) {
    const b = isObject(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
      const v = merge3(b[k], ours[k], theirs[k], `${path}.${k}`);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  const version = higher(ours, theirs);
  if (version) return version;
  throw new Error(`both sides changed ${path.slice(1) || "the file"}`);
}

export function mergePackageText(base, ours, theirs) {
  const indent = /^[ \t]+/m.exec(theirs)?.[0] ?? 2;
  return `${JSON.stringify(merge3(JSON.parse(base), JSON.parse(ours), JSON.parse(theirs)), null, indent)}\n`;
}
