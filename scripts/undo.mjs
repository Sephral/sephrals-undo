// Takes a step back: its entries in reverse order. Values somebody has changed since are reported first and only
// overwritten when the game master insists.
import {coalesce, conflicts, inverseUpdate, undoOrder} from "./journal.mjs";

// a fresh object each time: Foundry writes into the operation it is given (parent, updates ...)
const options = extra => ({sephralsUndoing: true, ...extra});

// Foundry 14 removes a value with an operator, the "-=key" of Foundry 13 is deprecated there
const remover = () => {
  const Deletion = foundry.data?.operators?.ForcedDeletion;
  return Deletion ? () => new Deletion() : null;
};

const tools = () => ({hasProperty: foundry.utils.hasProperty, getProperty: foundry.utils.getProperty});

/** what stands in the way: documents that are gone and values that were changed again */
export async function checkStep(step) {
  const problems = [];
  // quick changes of one document are several entries: only the last values of the whole are to be compared
  for ( const entry of coalesce(step.entries) ) {
    if ( entry.op !== "update" ) continue;
    const doc = await fromUuid(entry.uuid);
    if ( !doc ) continue;
    const changed = conflicts(doc._source, entry.after, tools());
    if ( changed.length ) problems.push({name: entry.name || entry.type, type: entry.type, paths: changed});
  }
  return problems;
}

async function undoEntry(entry) {
  if ( entry.type === "ChatMessage" && entry.op === "update" ) return true;
  const doc = entry.op === "delete" ? null : await fromUuid(entry.uuid);
  if ( entry.op === "create" ) {
    if ( doc ) await doc.delete(options());
    return true;
  }
  if ( entry.op === "update" ) {
    if ( !doc ) return false;
    await doc.update(inverseUpdate(entry.before, remover()), options({diff: false, animate: false}));
    return true;
  }
  const parent = entry.parent ? await fromUuid(entry.parent) : null;
  if ( entry.parent && !parent ) return false;
  if ( await fromUuid(entry.uuid) ) return true;
  const data = foundry.utils.deepClone(entry.data);
  // core cannot create a combat that already runs (no previous turn): create it waiting, then set the round
  const running = entry.type === "Combat" && data.round > 0 ? {round: data.round, turn: data.turn} : null;
  if ( running ) Object.assign(data, {round: 0, turn: null});
  const created = await getDocumentClass(entry.type).create(data, options({parent, keepId: true, keepEmbeddedIds: true}));
  if ( running ) await created.update(running, options());
  // what the folder had handed to its parent goes back in, unless it was moved somewhere else meanwhile
  for ( const uuid of entry.moved ?? [] ) {
    const moved = await fromUuid(uuid);
    if ( moved && ((moved.folder?.id ?? null) === (entry.data.folder ?? null)) ) await moved.update({folder: entry.data._id}, options({diff: false}));
  }
  return true;
}

/** @returns {Promise<number>} how many entries could not be taken back */
export async function undoStep(step) {
  let failed = 0;
  for ( const entry of undoOrder(step.entries) ) {
    try {
      if ( !(await undoEntry(entry)) ) failed++;
    } catch ( error ) {
      console.error("sephrals-undo |", entry, error);
      failed++;
    }
  }
  return failed;
}
