import path from "node:path";

export function makePlan({ left, right, baseline, policy, ignored }) {
  const paths = new Set([...baseline.keys(), ...left.files.keys(), ...right.files.keys()]);
  const occupied = new Set([...paths, ...left.directories, ...right.directories, ...left.special, ...right.special]);
  const next = new Map(baseline), actions = [], conflicts = [];
  let unchanged = 0;

  function record(name, hash) {
    if (hash === null) next.delete(name);
    else next.set(name, hash);
  }

  function synchronize(name, hash, source, other, previous) {
    if (hash === null) actions.push({ type: "delete", to: other, path: name, previous });
    else actions.push({ type: "copy", from: source, sourcePath: name, to: other, path: name, hash, previous });
    record(name, hash);
  }

  function preserve(name, source, hash) {
    const ext = path.posix.extname(name), stem = name.slice(0, name.length - ext.length);
    let dest = stem + ".conflict-" + source + ext;
    for (let suffix = 2; occupied.has(dest); suffix++) dest = stem + ".conflict-" + source + "-" + suffix + ext;
    if (ignored(dest)) throw new Error("ignore rule excludes the conflict copy: " + dest);
    occupied.add(dest);
    for (const to of ["left", "right"]) {
      actions.push({ type: "copy", from: source, sourcePath: name, to, path: dest, hash, previous: null });
    }
    record(dest, hash);
  }

  for (const name of [...paths].sort()) {
    if (ignored(name)) continue;
    const a = left.files.get(name) ?? null, b = right.files.get(name) ?? null;
    const base = baseline.get(name) ?? null;
    if (a === b) {
      if (a !== null) unchanged++;
      record(name, a);
    } else if (a === base) synchronize(name, b, "right", "left", a);
    else if (b === base) synchronize(name, a, "left", "right", b);
    else {
      conflicts.push({ path: name, base, left: a, right: b, strategy: policy });
      switch (policy) {
        case "keep-left": synchronize(name, a, "left", "right", b); break;
        case "keep-right": synchronize(name, b, "right", "left", a); break;
        case "both":
          if (b !== null) {
            preserve(name, "right", b);
            synchronize(name, a, "left", "right", b);
          } else {
            preserve(name, "left", a);
            synchronize(name, null, "right", "left", a);
          }
          break;
      }
    }
  }
  return { actions, conflicts, next, unchanged };
}
