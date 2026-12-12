/** Agrupa por módulo (`<modulo>:...`) en orden alfabético, con los permisos ordenados por nombre. */
export function groupByModule<T extends { name: string }>(
  items: readonly T[],
): { module: string; permissions: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const module = item.name.split(':')[0] ?? item.name;
    groups.set(module, [...(groups.get(module) ?? []), item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, list]) => ({
      module,
      permissions: [...list].sort((a, b) => a.name.localeCompare(b.name)),
    }));
}
