// The words for a recorded change.
import {unchanged} from "./journal.mjs";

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
  if ( text.length <= 24 ) return text;
  // a path says most at its end, a name at its start
  return /^\S*\/\S*$/.test(text) ? `…${text.slice(-22)}` : `${text.slice(0, 22).trimEnd()}…`;
};

// a change of a known field in words; a new name shows both names
function knownChange(known, old, now) {
  if ( known === "name" ) return {kind: "value", label: t("field.name"), from: short(old.v), to: short(now?.v)};
  if ( known === "hidden" ) return {kind: "changed", label: t(now?.v ? "change.hidden" : "change.shown")};
  if ( known === "position" ) return {kind: "changed", label: t("field.position")};
  return {kind: "changed", label: t(`change.${known}`)};
}

// what happened, one part for each thing that changed: words, or a name with the old and the new value
function changed(entry) {
  const parts = new Map();
  for ( const [path, old] of Object.entries(entry.before) ) {
    const known = KNOWN[path] ?? (path.startsWith("ownership.") ? "ownership" : null), now = entry.after[path];
    // there and back within one step: "0 → 0" would say nothing
    if ( unchanged(old, now) ) continue;
    if ( known ) {
      parts.set(known, knownChange(known, old, now));
      continue;
    }
    if ( path.startsWith("flags.") || path.startsWith("_") ) continue;
    parts.set(path, {kind: "value", label: pathWords(entry.type, path), from: short(old.v), to: short(now?.v)});
  }
  return parts.size ? [...parts.values()] : [{kind: "quiet", label: t("field.other")}];
}

export const typeName = type => game.i18n.localize(CONFIG[type]?.documentClass?.metadata?.label ?? type);

/**
 * A recorded change in parts: the thing it happened to, whose it is, and what happened.
 * In a step that took something back, a create brought it back and a delete removed it again.
 */
export function describeEntry(entry, undone = false) {
  const type = typeName(entry.type);
  // a token stands for itself, the scene it is on says little; an actor of a token goes by the token's name
  const name = (["Actor", "ActorDelta"].includes(entry.type) && entry.owner) || entry.name || type;
  const owner = ["Token", "Actor", "ActorDelta"].includes(entry.type) || entry.owner === name ? "" : entry.owner ?? "";
  const changes = entry.op === "create" ? [{kind: "created", label: t(undone ? "restored" : "created")}]
    : entry.op === "delete" ? [{kind: "deleted", label: t(undone ? "removed" : "deleted")}] : changed(entry);
  return {type, name, owner, changes};
}

/** the words for a changed path, for the question before overwriting */
export function describePath(path, type = "") {
  const known = KNOWN[path] ?? (path.startsWith("ownership.") ? "ownership" : null);
  if ( known ) return t(`field.${known}`);
  return pathWords(type, path);
}
