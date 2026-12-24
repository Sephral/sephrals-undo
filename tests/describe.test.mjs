import {beforeEach, test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {describeEntry, describePath, pathWords} from "../scripts/describe.mjs";
import {worthShowing} from "../scripts/journal.mjs";

const de = JSON.parse(readFileSync(new URL("../lang/de.json", import.meta.url), "utf8"));
const words = {...de, "SCENE.dark": "Dunkelheitsstufe", "DOCUMENT.Scene": "Szene", "DOCUMENT.Actor": "Akteur", "DOCUMENT.thirst": "Durst", "DOCUMENT.mood": "Laune", "DOCUMENT.Item": "Gegenstand"};

beforeEach(() => {
  globalThis.game = {i18n: {lang: "de", localize: key => words[key] ?? key,
    format: (key, data) => (words[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => data[k])}};
  const type = (name, fields = {}) => ({documentClass: {metadata: {label: `DOCUMENT.${name}`},
    schema: {getField: path => fields[path] ?? null}}});
  globalThis.CONFIG = {Actor: {...type("Actor"), dataModels: {creature: {}, hero: {schema: {getField: path => ({"needs.thirst": {label: "DOCUMENT.thirst"}, "mood": {label: "DOCUMENT.mood"}})[path] ?? null}}}}, Item: type("Item"),
    Scene: type("Scene", {"environment.darknessLevel": {label: "SCENE.dark"}, "grid.size": {label: "SCENE.missing.label"}})};
});

const update = (type, name, owner, path, before, after) =>
  ({op: "update", type, name, owner, before: {[path]: {v: before}}, after: {[path]: {v: after}}});

// the parts of a change in the order the window shows them
const line = (entry, undone) => {
  const {type, name, owner, changes} = describeEntry(entry, undone);
  return `${type} ${owner ? `${owner} · ` : ""}${name}: ${changes.map(c => c.kind === "value" ? `${c.label} ${c.from} → ${c.to}` : c.label).join(", ")}`;
};

test("a change of a scene has the name and the number of the form", () => {
  assert.equal(line(update("Scene", "Wald", "", "environment.darknessLevel", 0.15, 0)), "Szene Wald: Dunkelheitsstufe 0,15 → 0");
  assert.equal(line(update("Scene", "Wald", "", "fog.colorKept", true, false)), "Szene Wald: color kept an → aus");
  assert.equal(pathWords("Scene", "grid.size"), "size");
});

test("the actor of a token is named once", () => {
  const entry = owner => update("Actor", "Skelett #1", owner, "system.resources.vitality.value", 20, 12);
  assert.equal(line(entry("Skelett #1")), "Akteur Skelett #1: Lebensenergie 20 → 12");
  assert.equal(line(entry("Wächter")), "Akteur Wächter: Lebensenergie 20 → 12");
  assert.equal(line(update("Item", "Bogen", "Alrike", "system.quantity", 1, 2)), "Gegenstand Alrike · Bogen: Anzahl 1 → 2");
});

test("a number of the game system has the name its data model gives", () => {
  assert.equal(line(update("Actor", "Alrike", "", "system.needs.thirst", 0, 2)), "Akteur Alrike: Durst 0 → 2");
  assert.equal(line(update("Actor", "Alrike", "", "system.mood.value", 1, 2)), "Akteur Alrike: Laune 1 → 2");
  assert.equal(line(update("Actor", "Alrike", "", "system.unknownThing", 1, 2)), "Akteur Alrike: unknown thing 1 → 2");
});

test("there and back within a step is nothing to take back", () => {
  const there = update("Actor", "Alrike", "", "system.needs.thirst", 0, 2), back = update("Actor", "Alrike", "", "system.needs.thirst", 2, 0);
  assert.equal(worthShowing({entries: [there]}), true);
  assert.equal(worthShowing({entries: [there, back]}), false);
  assert.equal(line({...there, before: {...there.before, name: {v: "Alrike"}}, after: {...there.after, name: {v: "Alrike"}}}), "Akteur Alrike: Durst 0 → 2");
});

test("known changes in words", () => {
  assert.equal(line(update("Actor", "Alrike", "", "name", "Alrik", "Alrike")), "Akteur Alrike: Name Alrik → Alrike");
  assert.equal(line(update("Item", "Dolch", "", "name", "Dolch", "Dolch der Ahnin mit langem Namen")), "Gegenstand Dolch: Name Dolch → Dolch der Ahnin mit la…");
  assert.equal(line(update("Item", "Dolch", "", "system.sound", "", "sounds/weapons/daggers/draw.ogg")), "Gegenstand Dolch: sound – → …apons/daggers/draw.ogg");
  assert.equal(line(update("Actor", "Alrike", "", "img", "a.webp", "b.webp")), "Akteur Alrike: neues Bild");
  assert.equal(line(update("Actor", "Alrike", "", "hidden", false, true)), "Akteur Alrike: jetzt verborgen");
  assert.equal(line(update("Actor", "Alrike", "", "ownership.abc", 0, 3)), "Akteur Alrike: andere Berechtigungen");
  assert.equal(line({op: "create", type: "Item", name: "Bogen", owner: "Alrike"}), "Gegenstand Alrike · Bogen: angelegt");
  assert.equal(line({op: "create", type: "Item", name: "", owner: "Alrike"}, true), "Gegenstand Alrike · Gegenstand: wiederhergestellt");
});

test("the question before overwriting uses the same words", () => {
  assert.equal(describePath("environment.darknessLevel", "Scene"), "Dunkelheitsstufe");
  assert.equal(describePath("ownership.abc", "Actor"), "Berechtigungen");
});
