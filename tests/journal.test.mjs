import {test} from "node:test";
import assert from "node:assert/strict";
import {addEntry, changeRecord, conflicts, inverseUpdate, isStartup, plainPath, worthShowing} from "../scripts/journal.mjs";

const flatten = (o, p = "") => Object.entries(o).reduce((out, [k, v]) => {
  const key = p ? `${p}.${k}` : k;
  return Object.assign(out, v && typeof v === "object" && !Array.isArray(v) ? flatten(v, key) : {[key]: v});
}, {});
const get = (o, path) => path.split(".").reduce((v, k) => v?.[k], o);
const has = (o, path) => {
  const parts = path.split("."), last = parts.pop();
  const parent = parts.reduce((v, k) => v?.[k], o);
  return !!parent && typeof parent === "object" && last in parent;
};
const tools = {flattenObject: flatten, getProperty: get, hasProperty: has, deepClone: v => structuredClone(v)};

test("old and new values of a change", () => {
  const source = {name: "Wolf", system: {vitality: 30}, flags: {a: {b: 1}}};
  const {before, after} = changeRecord(source, {_id: "x", system: {vitality: 17}, img: "n.png", "flags.a.-=b": null}, tools);
  assert.deepEqual(before, {"system.vitality": {v: 30}, "img": {missing: true}, "flags.a.b": {v: 1}});
  assert.deepEqual(after, {"system.vitality": {v: 17}, "img": {v: "n.png"}, "flags.a.b": {missing: true}});
  assert.equal(plainPath("a.-=b"), "a.b");
});

test("values that stay as they are and bookkeeping are left out", () => {
  const {before} = changeRecord({x: 100, width: 1, flags: {}}, {x: 300, width: 1, _movementHistory: [1], "flags.-=gone": null}, tools);
  assert.deepEqual(Object.keys(before), ["x"]);
});

test("the inverse update restores and removes", () => {
  assert.deepEqual(inverseUpdate({"system.vitality": {v: 30}, "img": {missing: true}, "flags.a.b": {missing: true}}),
    {"system.vitality": 30, "-=img": null, "flags.a.-=b": null});
});

test("values changed since are conflicts", () => {
  const after = {name: {v: "Neu"}, "flags.a.b": {missing: true}, list: {v: [{a: 1, b: 2}]}};
  assert.deepEqual(conflicts({name: "Neu", flags: {a: {}}, list: [{b: 2, a: 1}]}, after, tools), []);
  assert.deepEqual(conflicts({name: "Anders", flags: {a: {b: 2}}, list: []}, after, tools), ["name", "flags.a.b", "list"]);
});

test("quick changes of one user are one step, the newest first, and only so many", () => {
  const steps = [];
  addEntry(steps, {userId: "a", time: 1000, type: "Actor", op: "update"});
  addEntry(steps, {userId: "a", time: 2000, type: "ActiveEffect", op: "create"});
  addEntry(steps, {userId: "b", time: 2100, type: "Token", op: "update"});
  addEntry(steps, {userId: "b", time: 9000, type: "Token", op: "update"});
  assert.deepEqual(steps.map(s => s.entries.length), [1, 1, 2]);
  addEntry(steps, {userId: "a", time: 20000, type: "Actor", op: "update"}, {limit: 2});
  assert.equal(steps.length, 2);
});

test("a step taken back takes no further entries, undoing is its own step", () => {
  const steps = [];
  addEntry(steps, {userId: "a", time: 1000, type: "Actor", op: "update"});
  steps[0].undone = true;
  addEntry(steps, {userId: "a", time: 1100, type: "Actor", op: "update", undo: true});
  assert.equal(steps.length, 2);
  assert.equal(steps[0].undo, true);
});

test("a lone chat card is not worth a step", () => {
  assert.equal(worthShowing({entries: [{type: "ChatMessage", op: "create"}]}), false);
  assert.equal(worthShowing({entries: [{type: "ChatMessage", op: "create"}, {type: "Actor", op: "update"}]}), true);
});

test("music, module notes and startup tidying are not steps of the user", () => {
  const update = (type, ...paths) => ({type, op: "update", before: Object.fromEntries(paths.map(p => [p, {v: 1}]))});
  assert.equal(worthShowing({entries: [update("PlaylistSound", "playing", "pausedTime")]}), false);
  assert.equal(worthShowing({entries: [update("PlaylistSound", "volume")]}), true);
  assert.equal(worthShowing({entries: [update("Token", "flags.sequencer.effects")]}), false);
  assert.equal(worthShowing({entries: [update("Token", "flags.x", "x")]}), true);
  assert.equal(worthShowing({entries: [{type: "PlaylistSound", op: "delete"}]}), true);
  assert.equal(isStartup({userId: "me"}, "me", 0, 100), true);
  assert.equal(isStartup({userId: "me"}, "me", 1000, 5000), true);
  assert.equal(isStartup({userId: "me"}, "me", 1000, 20000), false);
  assert.equal(isStartup({userId: "player"}, "me", 0, 100), false);
});
