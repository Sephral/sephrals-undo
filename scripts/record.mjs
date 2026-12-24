// Listens to every document change. The initiating client notes the old values into the operation options, which every
// client receives, so the game master records the changes of players without any socket.
import {MODULE_ID} from "./config.mjs";
import {changeRecord} from "./journal.mjs";
import {pictureIn} from "./picture.mjs";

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
    // a folder deleted without its contents hands them to its parent without any hook of their own: note who was in it
    if ( type === "Folder" ) Hooks.on("preDeleteFolder", (folder, options) => {
      if ( folder.pack ) return;
      const moved = [];
      try {
        if ( !options.deleteContents ) moved.push(...(folder.contents ?? []).map(doc => doc.uuid));
        if ( !options.deleteSubfolders ) moved.push(...game.folders.filter(f => f.folder?.id === folder.id).map(f => f.uuid));
      } catch ( error ) {
        console.warn(`${MODULE_ID} | could not note the contents of a folder`, error);
      }
      options[MODULE_ID] = {...(options[MODULE_ID] ?? {}), [`moved:${folder.uuid}`]: moved};
    });
    Hooks.on(`delete${type}`, (doc, options, userId) => {
      if ( doc.pack ) return;
      const moved = (type === "Folder") ? options[MODULE_ID]?.[`moved:${doc.uuid}`] : null;
      add({op: "delete", ...about(doc, options, userId), data: doc.toObject(), parent: doc.parent?.uuid ?? null,
        ...(moved?.length ? {moved} : {})});
    });
  }
}

function about(doc, options, userId) {
  const parent = doc.parent, picture = pictureIn(doc);
  return {uuid: doc.uuid, type: doc.documentName, name: doc.name ?? doc.title ?? "", owner: parent?.name ?? "",
    // the path only, a picture written into the document itself would fill the history
    img: picture.length < 500 ? picture : "",
    userId, time: Date.now(), undo: !!options.sephralsUndoing};
}
