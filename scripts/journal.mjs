// The history itself, without Foundry: what to remember about a change, how changes become one step, and how a step
// is taken back. Covered by tests/journal.test.mjs.

/** "a.b.-=c" (the way Foundry writes a removal) as the path "a.b.c" */
export function plainPath(path) {
  const parts = path.split(".");
  const last = parts.pop();
  return [...parts, last.startsWith("-=") ? last.slice(2) : last].join(".");
}

/**
 * Old and new value of every changed path. `source` is the stored data of the document before the change.
 * A value that did not exist is marked as missing, so that taking the change back removes it again.
 */
export function changeRecord(source, changes, tools) {
  const before = {}, after = {};
  for ( const [raw, value] of Object.entries(tools.flattenObject(changes)) ) {
    const path = plainPath(raw);
    // bookkeeping of Foundry: ids, stamps, the movement trail of a token
    if ( path === "_id" || path.startsWith("_stats") || path.startsWith("_movementHistory") ) continue;
    const had = tools.hasProperty(source, path);
    const removed = (raw !== path) || !!tools.isDeletion?.(value);
    // an update may name values that stay as they are (a token move repeats its size)
    if ( had && !removed && same(tools.getProperty(source, path), value) ) continue;
    if ( !had && removed ) continue;
    before[path] = had ? {v: tools.deepClone(tools.getProperty(source, path))} : {missing: true};
    after[path] = removed ? {missing: true} : {v: tools.deepClone(value)};
  }
  return {before, after};
}

const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]))
  : value;

export const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** the old and the new value of a path are the same: changed and changed back within one step */
export const unchanged = (old, now) => !!old?.missing === !!now?.missing && same(old?.v, now?.v);

/** paths that no longer hold what the recorded change wrote: somebody changed them since */
export function conflicts(source, after, tools) {
  return Object.entries(after).filter(([path, value]) => {
    const has = tools.hasProperty(source, path);
    if ( value.missing ) return has;
    return !has || !same(tools.getProperty(source, path), value.v);
  }).map(([path]) => path);
}

/**
 * The update that puts the old values back. A value that did not exist is removed again: with the operator `remove`
 * makes (Foundry 14), or else written the way Foundry 13 does it ("-=key").
 */
export function inverseUpdate(before, remove = null) {
  const update = {};
  for ( const [path, old] of Object.entries(before) ) {
    if ( !old.missing ) update[path] = old.v;
    else if ( remove ) update[path] = remove();
    else {
      const parts = path.split("."), key = parts.pop();
      update[[...parts, `-=${key}`].join(".")] = null;
    }
  }
  return update;
}

/**
 * The entries of a step with the changes of one document put together: the first old values, the last new values.
 * Quick changes of one document are several entries of one step, only the whole of them says what changed.
 */
export function coalesce(entries) {
  const out = [], byDocument = new Map();
  for ( const entry of entries ) {
    if ( entry.op !== "update" ) { out.push(entry); continue; }
    const seen = byDocument.get(entry.uuid);
    if ( !seen ) {
      const copy = {...entry, before: {...entry.before}, after: {...entry.after}};
      byDocument.set(entry.uuid, copy);
      out.push(copy);
      continue;
    }
    for ( const [path, old] of Object.entries(entry.before) ) if ( !(path in seen.before) ) seen.before[path] = old;
    Object.assign(seen.after, entry.after);
  }
  return out;
}

/**
 * The order in which the entries of a step are taken back: the newest first, except that a document that has to come
 * back is created before whatever points to it (its parent, its folder), also when the delete was recorded the other
 * way round (a folder deleted with its actors).
 */
export function undoOrder(entries) {
  const reversed = [...entries].reverse();
  const deleted = new Map(reversed.filter(e => e.op === "delete").map(e => [e.uuid, e]));
  const needs = entry => {
    const uuids = [];
    if ( entry.op === "delete" ) {
      if ( entry.parent ) uuids.push(entry.parent);
      if ( entry.data?.folder ) uuids.push(`Folder.${entry.data.folder}`);
    }
    else if ( (entry.op === "update") && entry.before?.folder?.v ) uuids.push(`Folder.${entry.before.folder.v}`);
    return uuids;
  };
  const order = [], placed = new Set();
  const place = entry => {
    if ( placed.has(entry) ) return;
    placed.add(entry);
    for ( const uuid of needs(entry) ) {
      const dependency = deleted.get(uuid);
      if ( dependency && (dependency !== entry) ) place(dependency);
    }
    order.push(entry);
  };
  reversed.forEach(place);
  return order;
}

/** adds an entry to the steps (newest first): changes of one user in quick succession are one step */
export function addEntry(steps, entry, {gap = 1500, limit = 200} = {}) {
  const last = steps[0];
  if ( last && !last.undone && last.userId === entry.userId && last.undo === !!entry.undo && entry.time - last.time <= gap ) {
    last.entries.push(entry);
    last.time = entry.time;
  } else {
    steps.unshift({id: `${entry.time}-${Math.random().toString(36).slice(2, 8)}`, userId: entry.userId, time: entry.time,
      undo: !!entry.undo, undone: false, entries: [entry]});
    if ( steps.length > limit ) steps.length = limit;
  }
  return steps;
}

const PLAYBACK = new Set(["playing", "pausedTime", "sorting"]);

// bookkeeping nobody would take back: a chat card, music starting and stopping, a module's own notes (flags)
export const isNoise = entry => {
  if ( entry.type === "ChatMessage" && entry.op === "create" ) return true;
  if ( entry.op !== "update" ) return false;
  const paths = Object.keys(entry.before ?? {});
  if ( !paths.length ) return false;
  if ( (entry.type === "Playlist" || entry.type === "PlaylistSound") && paths.every(p => PLAYBACK.has(p)) ) return true;
  return paths.every(p => p.startsWith("flags."));
};

/** changed and changed back within one step: nothing is left to take back */
const isSettled = entry => {
  const paths = entry.op === "update" ? Object.keys(entry.before ?? {}) : [];
  return paths.length > 0 && paths.every(p => unchanged(entry.before[p], entry.after?.[p]));
};

/** the changes of a step somebody may want back, those of one document put together */
export const realChanges = step => coalesce(step.entries).filter(e => !isNoise(e) && !isSettled(e));

/** steps worth showing: at least one change somebody may want back */
export const worthShowing = step => realChanges(step).length > 0;

/** changes a client makes on its own while the world loads (modules tidying up) are not the user's */
export const isStartup = (entry, userId, readyAt, now, grace = 8000) => entry.userId === userId && (!readyAt || now - readyAt < grace);
