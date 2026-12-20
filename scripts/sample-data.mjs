// Made-up steps for the sample windows: pure data in the shape the recorder writes.

const update = (type, name, owner, before, after) => ({op: "update", type, name, owner,
  before: Object.fromEntries(Object.entries(before).map(([k, v]) => [k, {v}])),
  after: Object.fromEntries(Object.entries(after).map(([k, v]) => [k, {v}]))});
const change = (op, type, name, owner = "") => ({op, type, name, owner});

/**
 * The history of a short fight, newest first: a player moved, took damage, the GM removed a foe, changed a picture
 * and took a step back.
 * @param {{name: string, player?: string, side: string}[]} cast   The shared sample cast
 * @param {object} words   {gm, weapon, effect}
 * @param {number} now     The time of the newest step
 */
export function sampleSteps(cast, words, now) {
  const [ari, mira] = cast.filter(c => c.side === "party");
  const foes = cast.filter(c => c.side === "foe");
  const step = (n, user, entries, extra = {}) => ({id: `sample-${n}`, userName: user, time: now - n * 47000,
    undo: false, undone: false, entries, ...extra});
  return [
    step(0, ari.player, [update("Token", ari.name, "", {x: 200, y: 200}, {x: 700, y: 500})]),
    step(1, words.gm, [update("Actor", ari.name, "", {"system.attributes.hp.value": 44}, {"system.attributes.hp.value": 27}),
      change("create", "ActiveEffect", words.effect, ari.name)]),
    step(2, words.gm, [change("delete", "Token", foes.at(-1).name)]),
    step(3, mira.player, [update("Item", words.weapon, mira.name, {"system.quantity": 3}, {"system.quantity": 2})], {undone: true}),
    step(4, words.gm, [update("Item", words.weapon, mira.name, {"system.quantity": 2}, {"system.quantity": 3})], {undo: true}),
    step(5, words.gm, [update("Actor", foes[0].name, "", {"prototypeToken.texture.src": "a.webp"}, {"prototypeToken.texture.src": "b.webp"}),
      update("Actor", foes[0].name, "", {name: foes[0].name}, {name: `${foes[0].name} 2`}),
      change("create", "Item", words.weapon, foes[0].name),
      change("create", "ActiveEffect", words.effect, foes[0].name),
      change("delete", "Item", words.weapon, foes[0].name)])
  ];
}

/** What stands in the way of a step: values that were changed again. */
export const sampleProblems = cast => [
  {name: cast[0].name, paths: ["system.attributes.hp.value"]},
  {name: cast.filter(c => c.side === "foe")[0].name, paths: ["prototypeToken.texture.src", "name"]}
];
