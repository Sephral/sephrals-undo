// Listens to every document change. The initiating client notes the old values into the operation options, which every
// client receives, so the game master records the changes of players without any socket.
import {changeRecord} from "./journal.mjs";

export const MODULE_ID = "sephrals-undo";

// not changes of the game: settings, fog pictures, user cursors; ActorDelta repeats what the token actor reports
const IGNORED = new Set(["Setting", "FogExploration", "User", "ActorDelta", "Adventure"]);

const tools = () => ({
  flattenObject: foundry.utils.flattenObject, hasProperty: foundry.utils.hasProperty, getProperty: foundry.utils.getProperty,
  deepClone: foundry.utils.deepClone,
  isDeletion: value => !!foundry.data?.operators?.ForcedDeletion && value instanceof foundry.data.operators.ForcedDeletion
});

export function registerRecorder(add) {
  for ( const type of CONST.ALL_DOCUMENT_TYPES ) {
    if ( IGNORED.has(type) ) continue;
    Hooks.on(`preUpdate${type}`, (doc, changes, options) => {
      if ( doc.pack ) return;
      options[MODULE_ID] = {...(options[MODULE_ID] ?? {}), [doc.uuid]: changeRecord(doc._source, changes, tools())};
    });
    Hooks.on(`update${type}`, (doc, changes, options, userId) => {
      const record = options[MODULE_ID]?.[doc.uuid];
      if ( !record || !Object.keys(record.before).length ) return;
      add({op: "update", ...about(doc, options, userId), ...record});
    });
    Hooks.on(`create${type}`, (doc, options, userId) => {
      if ( !doc.pack ) add({op: "create", ...about(doc, options, userId)});
    });
    Hooks.on(`delete${type}`, (doc, options, userId) => {
      if ( doc.pack ) return;
      add({op: "delete", ...about(doc, options, userId), data: doc.toObject(), parent: doc.parent?.uuid ?? null});
    });
  }
}

function about(doc, options, userId) {
  const parent = doc.parent;
  return {uuid: doc.uuid, type: doc.documentName, name: doc.name ?? doc.title ?? "", owner: parent?.name ?? "",
    userId, time: Date.now(), undo: !!options.sephralsUndoing};
}
