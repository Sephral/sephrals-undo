// The picture beside a recorded change: the one of the actor, token or item, else the symbol of its kind.

const ICONS = {AmbientLight: "fa-solid fa-lightbulb", AmbientSound: "fa-solid fa-volume-high", Combatant: "fa-solid fa-user",
  Drawing: "fa-solid fa-pencil", JournalEntryPage: "fa-solid fa-file-lines", MeasuredTemplate: "fa-solid fa-ruler-combined",
  Note: "fa-solid fa-bookmark", Region: "fa-solid fa-draw-polygon", RegionBehavior: "fa-solid fa-draw-polygon",
  TableResult: "fa-solid fa-table-list", Tile: "fa-solid fa-image", Token: "fa-solid fa-user", Wall: "fa-solid fa-block-brick",
  Level: "fa-solid fa-layer-group", ActiveEffect: "fa-solid fa-person-rays"};
const FIGURES = new Set(["Token", "Actor", "ActorDelta", "Combatant"]);

/** the picture in the data of a document; a scene shows its small preview */
export const pictureIn = data => data?.texture?.src || data?.img || data?.thumb || "";

function current(entry) {
  if ( !entry.uuid ) return "";
  try {
    return pictureIn(fromUuidSync(entry.uuid, {strict: false}));
  } catch ( error ) {
    return "";
  }
}

/** @returns {{img: string, icon: string, round: boolean}} */
export function pictureOf(entry) {
  const src = [current(entry), pictureIn(entry.data), entry.img].find(p => p && foundry.helpers.media.ImageHelper.hasImageExtension(p));
  return {img: src ?? "", icon: ICONS[entry.type] ?? CONFIG[entry.type]?.sidebarIcon ?? "fa-solid fa-file", round: FIGURES.has(entry.type)};
}
