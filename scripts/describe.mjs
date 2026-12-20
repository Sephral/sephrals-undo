// One line of words for a recorded change.

const KNOWN = {
  "name": "name", "img": "picture", "texture.src": "picture", "prototypeToken.texture.src": "protoPicture",
  "x": "position", "y": "position", "elevation": "position", "hidden": "hidden", "folder": "folder", "ownership": "ownership"
};

// common resources of the game systems, by the key in their data
const RESOURCES = {vitality: "life", hp: "hitPoints", health: "hitPoints", wounds: "wounds", endurance: "endurance",
  astralEnergy: "astral", karmaEnergy: "karma", mana: "mana", quantity: "quantity"};

const t = (key, data) => data ? game.i18n.format(`SUNDO.${key}`, data) : game.i18n.localize(`SUNDO.${key}`);

const short = value => {
  if ( value === null || value === "" || value === undefined ) return "–";
  if ( typeof value === "object" ) return "…";
  const text = String(value).replace(/<[^>]+>/g, "");
  return text.length > 24 ? `…${text.slice(-22)}` : text;
};

function changed(entry) {
  const parts = new Map();
  for ( const [path, old] of Object.entries(entry.before) ) {
    const known = KNOWN[path] ?? (path.startsWith("ownership.") ? "ownership" : null);
    if ( known ) {
      parts.set(known, t(`field.${known}`));
      continue;
    }
    if ( path.startsWith("flags.") || path.startsWith("_") ) continue;
    const key = path.split(".").filter(p => p !== "value").pop();
    const field = RESOURCES[key] ? t(`field.${RESOURCES[key]}`) : key;
    const now = entry.after[path];
    parts.set(path, `${field} ${short(old.v)} → ${short(now.v)}`);
  }
  const list = [...parts.values()];
  if ( !list.length ) return t("field.other");
  return list.slice(0, 3).join(", ") + (list.length > 3 ? " …" : "");
}

// in a step that took something back, a create brought it back and a delete removed it again
export function describeEntry(entry, undone = false) {
  const label = game.i18n.localize(CONFIG[entry.type]?.documentClass?.metadata?.label ?? entry.type);
  // a token stands for itself, the scene it is on says little
  const name = [entry.type === "Token" ? "" : entry.owner, entry.name].filter(Boolean).join(" · ");
  const what = entry.op === "create" ? t(undone ? "restored" : "created")
    : entry.op === "delete" ? t(undone ? "removed" : "deleted") : changed(entry);
  return `${label}${name ? ` ${name}` : ""}: ${what}`;
}

/** the words for a changed path, for the question before overwriting */
export function describePath(path) {
  const known = KNOWN[path] ?? (path.startsWith("ownership.") ? "ownership" : null);
  if ( known ) return t(`field.${known}`);
  const key = path.split(".").filter(p => p !== "value").pop();
  return RESOURCES[key] ? t(`field.${RESOURCES[key]}`) : key;
}
