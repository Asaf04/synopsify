// Moving witnesses between groups. The synopsis draws a group as a run of consecutive rows, so
// witnesses of one group are kept together: after a move, the list is stably ordered by group.

/** Group names in order of first appearance. */
export function groupNames(witnesses) {
  const out = [];
  for (const w of witnesses) if (w.group && !out.includes(w.group)) out.push(w.group);
  return out;
}

/**
 * Put the witnesses `ids` into `group`. They join the end of that group when it exists; a new group
 * goes after all others. The first witness (the base) stays first.
 */
export function moveToGroup(witnesses, ids, group) {
  const name = group.trim();
  if (!name || !witnesses.length) return witnesses;
  const set = new Set(ids);
  const base = witnesses[0];
  const updated = witnesses.map((w) => (set.has(w.id) ? { ...w, group: name } : w));
  // group order: the base's group first, then the groups of the witnesses that stay where they are
  const order = [updated[0].group, ...groupNames(updated.filter((w) => !set.has(w.id) && w !== updated[0]))];
  if (!order.includes(name)) order.push(name);
  const rank = (w) => order.indexOf(w.group);
  // within a group: those already there first, then the newcomers, each in their former order
  const pos = new Map(updated.map((w, k) => [w.id, (set.has(w.id) && w.id !== base.id ? witnesses.length : 0) + k]));
  return [updated[0], ...updated.slice(1).sort((a, b) => rank(a) - rank(b) || pos.get(a.id) - pos.get(b.id))];
}

/** Reorder so that each group's witnesses are consecutive (after a group was typed in by hand). */
export function keepGroupsTogether(witnesses) {
  if (witnesses.length < 2) return witnesses;
  const order = groupNames(witnesses);
  const rank = (w) => order.indexOf(w.group);
  const pos = new Map(witnesses.map((w, k) => [w.id, k]));
  const rest = witnesses.slice(1).sort((a, b) => rank(a) - rank(b) || pos.get(a.id) - pos.get(b.id));
  const sorted = [witnesses[0], ...rest];
  return sorted.every((w, k) => w === witnesses[k]) ? witnesses : sorted;
}

/** Rename a group in all its witnesses. A name that is already taken merges the two groups. */
export function renameGroup(witnesses, from, to) {
  const name = to.trim();
  if (!name || name === from) return witnesses;
  return keepGroupsTogether(witnesses.map((w) => (w.group === from ? { ...w, group: name } : w)));
}

/**
 * Can the group move one place up (dir -1) or down (+1)? The base witness is the first row, so its
 * group stays first.
 */
export function canMoveGroup(witnesses, group, dir) {
  const order = groupNames(witnesses);
  const k = order.indexOf(group), j = k + dir;
  return k > 0 && j > 0 && j < order.length;
}

/** Move a group one place up (dir -1) or down (+1) among the groups. */
export function moveGroup(witnesses, group, dir) {
  if (!canMoveGroup(witnesses, group, dir)) return witnesses;
  const order = groupNames(witnesses);
  const k = order.indexOf(group);
  [order[k], order[k + dir]] = [order[k + dir], order[k]];
  const pos = new Map(witnesses.map((w, i) => [w.id, i]));
  return [...witnesses].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || pos.get(a.id) - pos.get(b.id));
}
