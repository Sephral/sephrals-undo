import {beforeEach, test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {describeEntry, describePath, pathWords} from "../scripts/describe.mjs";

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

test("a change of a scene has the name and the number of the form", () => {
  assert.equal(describeEntry(update("Scene", "Wald", "", "environment.darknessLevel", 0.15, 0)), "Szene Wald: Dunkelheitsstufe 0,15 → 0");
  assert.equal(describeEntry(update("Scene", "Wald", "", "fog.colorKept", true, false)), "Szene Wald: color kept an → aus");
  assert.equal(pathWords("Scene", "grid.size"), "size");
});

test("the actor of a token is named once", () => {
  const entry = owner => update("Actor", "Skelett #1", owner, "system.resources.vitality.value", 20, 12);
  assert.equal(describeEntry(entry("Skelett #1")), "Akteur Skelett #1: Lebensenergie 20 → 12");
  assert.equal(describeEntry(entry("Wächter")), "Akteur Wächter: Lebensenergie 20 → 12");
  assert.equal(describeEntry(update("Item", "Bogen", "Alrike", "system.quantity", 1, 2)), "Gegenstand Alrike · Bogen: Anzahl 1 → 2");
});

test("a number of the game system has the name its data model gives", () => {
  assert.equal(describeEntry(update("Actor", "Alrike", "", "system.needs.thirst", 0, 2)), "Akteur Alrike: Durst 0 → 2");
  assert.equal(describeEntry(update("Actor", "Alrike", "", "system.mood.value", 1, 2)), "Akteur Alrike: Laune 1 → 2");
  assert.equal(describeEntry(update("Actor", "Alrike", "", "system.unknownThing", 1, 2)), "Akteur Alrike: unknown thing 1 → 2");
});

test("there and back within a step is no change", () => {
  assert.equal(describeEntry(update("Actor", "Alrike", "", "system.needs.thirst", 2, 2)), "Akteur Alrike: wieder wie vorher");
});

test("the question before overwriting uses the same words", () => {
  assert.equal(describePath("environment.darknessLevel", "Scene"), "Dunkelheitsstufe");
  assert.equal(describePath("ownership.abc", "Actor"), "Berechtigungen");
});
