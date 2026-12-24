// One line of words for a recorded change.

const KNOWN = {
  "name": "name", "img": "picture", "texture.src": "picture", "prototypeToken.texture.src": "protoPicture",
  "x": "position", "y": "position", "elevation": "position", "hidden": "hidden", "folder": "folder", "ownership": "ownership"
};

// common resources of the game systems, by the key in their data
const RESOURCES = {vitality: "life", hp: "hitPoints", health: "hitPoints", wounds: "wounds", endurance: "endurance",
  astralEnergy: "astral", karmaEnergy: "karma", mana: "mana", quantity: "quantity"};

const t = (key, data) => data ? game.i18n.format(`SUNDO.${key}`, data) : game.i18n.localize(`SUNDO.${key}`);

const fieldIn = (schema, path) => {
  try {
    return schema?.getField?.(path) ?? null;
  } catch(err) {
    return null;
  }
};

/** the label of the field a path belongs to: the form of Foundry, or the data model of the game system */
function labelOf(type, path) {
  if ( !path.startsWith("system.") ) return fieldIn(CONFIG[type]?.documentClass?.schema, path)?.label;
  const inner = path.slice("system.".length);
  for ( const model of Object.values(CONFIG[type]?.dataModels ?? {}) ) {
    const label = fieldIn(model?.schema, inner)?.label || fieldIn(model?.schema, inner.replace(/\.value$/, ""))?.label;
    if ( label ) return label;
  }
  return "";
}

/** the words for a path: a resource of the game system, the label of Foundry's form, else the key taken apart */
export function pathWords(type, path) {
  const key = path.split(".").filter(p => p !== "value").pop() ?? path;
  if ( RESOURCES[key] ) return t(`field.${RESOURCES[key]}`);
  const label = labelOf(type, path);
  if ( label ) {
    const words = game.i18n.localize(label);
    // a label without a translation is only another key
    if ( !/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(words) ) return words;
  }
  return key.replace(/([a-z\d])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`);
}

const short = value => {
  if ( value === null || value === "" || value === undefined ) return "–";
  if ( typeof value === "boolean" ) return t(value ? "on" : "off");
  if ( typeof value === "number" ) return value.toLocaleString(game.i18n.lang, {maximumFractionDigits: 2, useGrouping: false});
  if ( typeof value === "object" ) return "…";
  const text = String(value).replace(/<[^>]+>/g, "");
  return text.length > 24 ? `…${text.slice(-22)}` : text;
};

function changed(entry) {
  const parts = new Map();
  let same = false;
  for ( const [path, old] of Object.entries(entry.before) ) {
    const known = KNOWN[path] ?? (path.startsWith("ownership.") ? "ownership" : null);
    if ( known ) {
      parts.set(known, t(`field.${known}`));
      continue;
    }
    if ( path.startsWith("flags.") || path.startsWith("_") ) continue;
    const now = entry.after[path];
    // there and back within one step: "0 → 0" would say nothing
    if ( JSON.stringify(old.v) === JSON.stringify(now?.v) ) {
      same = true;
      continue;
    }
    parts.set(path, `${pathWords(entry.type, path)} ${short(old.v)} → ${short(now.v)}`);
  }
  const list = [...parts.values()];
  if ( !list.length ) return t(same ? "field.same" : "field.other");
  return list.slice(0, 3).join(", ") + (list.length > 3 ? " …" : "");
}

// in a step that took something back, a create brought it back and a delete removed it again
export function describeEntry(entry, undone = false) {
  const label = game.i18n.localize(CONFIG[entry.type]?.documentClass?.metadata?.label ?? entry.type);
  // a token stands for itself, the scene it is on says little; an actor of a token goes by the token's name
  const names = entry.type === "Token" ? [entry.name] : ["Actor", "ActorDelta"].includes(entry.type) ? [entry.owner || entry.name] : [entry.owner, entry.name];
  const name = [...new Set(names.filter(Boolean))].join(" · ");
  const what = entry.op === "create" ? t(undone ? "restored" : "created")
    : entry.op === "delete" ? t(undone ? "removed" : "deleted") : changed(entry);
  return `${label}${name ? ` ${name}` : ""}: ${what}`;
}

/** the words for a changed path, for the question before overwriting */
export function describePath(path, type = "") {
  const known = KNOWN[path] ?? (path.startsWith("ownership.") ? "ownership" : null);
  if ( known ) return t(`field.${known}`);
  return pathWords(type, path);
}
