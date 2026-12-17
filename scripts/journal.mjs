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

/** paths that no longer hold what the recorded change wrote: somebody changed them since */
export function conflicts(source, after, tools) {
  return Object.entries(after).filter(([path, value]) => {
    const has = tools.hasProperty(source, path);
    if ( value.missing ) return has;
    return !has || !same(tools.getProperty(source, path), value.v);
  }).map(([path]) => path);
}

/** the update that puts the old values back */
export function inverseUpdate(before) {
  const update = {};
  for ( const [path, old] of Object.entries(before) ) {
    if ( !old.missing ) update[path] = old.v;
    else {
      const parts = path.split("."), key = parts.pop();
      update[[...parts, `-=${key}`].join(".")] = null;
    }
  }
  return update;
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
const noise = entry => {
  if ( entry.type === "ChatMessage" && entry.op === "create" ) return true;
  if ( entry.op !== "update" ) return false;
  const paths = Object.keys(entry.before ?? {});
  if ( !paths.length ) return false;
  if ( (entry.type === "Playlist" || entry.type === "PlaylistSound") && paths.every(p => PLAYBACK.has(p)) ) return true;
  return paths.every(p => p.startsWith("flags."));
};

/** steps worth showing: at least one change somebody may want back */
export const worthShowing = step => step.entries.some(e => !noise(e));

/** changes a client makes on its own while the world loads (modules tidying up) are not the user's */
export const isStartup = (entry, userId, readyAt, now, grace = 8000) => entry.userId === userId && (!readyAt || now - readyAt < grace);
