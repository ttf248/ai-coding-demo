// 分组只接受维护者明确登记的关系。字段形状由 modelLineage schema 校验。
export function validateModelLineage(models) {
  const ids = new Set(models.map((m) => m.id)),
    groups = new Map(),
    errors = [];
  for (const { id, provider, lineage } of models) {
    if (!lineage) continue;
    const key = lineage.id;
    if (id === "unknown" || key === "unknown")
      errors.push("unknown cannot have lineage");
    if (ids.has(key)) errors.push("Lineage id collides with model id: " + key);
    if (!groups.has(key))
      groups.set(key, {
        provider,
        label: lineage.label,
        stage: new Set(),
        order: new Set(),
        count: 0,
      });
    const group = groups.get(key);
    group.count++;
    if (provider !== group.provider)
      errors.push("Mixed providers in lineage " + key);
    if (lineage.label !== group.label)
      errors.push("Inconsistent label in lineage " + key);
    for (const field of ["stage", "order"]) {
      if (group[field].has(lineage[field]))
        errors.push("Duplicate " + field + " in lineage " + key);
      group[field].add(lineage[field]);
    }
  }
  for (const [key, group] of groups)
    if (group.count < 2) errors.push("Single-member lineage: " + key);
  return errors;
}
