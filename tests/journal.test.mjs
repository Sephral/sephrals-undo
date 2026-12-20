import {test} from "node:test";
import assert from "node:assert/strict";
import {addEntry, changeRecord, coalesce, conflicts, inverseUpdate, isStartup, plainPath, undoOrder, worthShowing} from "../scripts/journal.mjs";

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

test("with an operator for removing, as Foundry 14 wants it", () => {
  const gone = Symbol("gone");
  assert.deepEqual(inverseUpdate({"flags.a.b": {missing: true}, "name": {v: "x"}}, () => gone), {"flags.a.b": gone, "name": "x"});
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

test("quick changes of one document are compared and told as one", () => {
  const entries = [
    {op: "update", uuid: "Actor.a", before: {hp: {v: 30}}, after: {hp: {v: 20}}},
    {op: "update", uuid: "Actor.a", before: {hp: {v: 20}, name: {v: "x"}}, after: {hp: {v: 10}, name: {v: "y"}}},
    {op: "update", uuid: "Actor.b", before: {hp: {v: 5}}, after: {hp: {v: 4}}},
    {op: "create", uuid: "Item.c"}
  ];
  const merged = coalesce(entries);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged[0].before, {hp: {v: 30}, name: {v: "x"}});
  assert.deepEqual(merged[0].after, {hp: {v: 10}, name: {v: "y"}});
  assert.equal(entries[0].after.hp.v, 20, "the recorded entries stay as they were");
  // what the step finally wrote is still there, so there is no conflict
  assert.deepEqual(conflicts({hp: 10, name: "y"}, merged[0].after, tools), []);
});

test("a folder comes back before what is in it, whatever order the delete was recorded in", () => {
  const folder = {op: "delete", uuid: "Folder.f", type: "Folder", data: {_id: "f", folder: null}};
  const actor = {op: "delete", uuid: "Actor.a", type: "Actor", data: {_id: "a", folder: "f"}};
  const token = {op: "delete", uuid: "Scene.s.Token.t", type: "Token", parent: "Scene.s", data: {_id: "t"}};
  const scene = {op: "delete", uuid: "Scene.s", type: "Scene", data: {_id: "s"}};
  const names = entries => undoOrder(entries).map(e => e.uuid);
  // the folder was deleted last: taken back first (the plain reverse order)
  assert.deepEqual(names([actor, folder]), ["Folder.f", "Actor.a"]);
  // the folder was deleted first: the actor would come back without its folder
  assert.deepEqual(names([folder, actor]), ["Folder.f", "Actor.a"]);
  assert.deepEqual(names([scene, token]), ["Scene.s", "Scene.s.Token.t"]);
  assert.deepEqual(names([token, scene]), ["Scene.s", "Scene.s.Token.t"]);
  // an actor moved out of a folder that was deleted: the folder first, then the actor goes back into it
  const moved = {op: "update", uuid: "Actor.a", before: {folder: {v: "f"}}, after: {folder: {v: null}}};
  assert.deepEqual(names([folder, moved]), ["Folder.f", "Actor.a"]);
  // everything else keeps the newest first
  assert.deepEqual(names([{op: "update", uuid: "x"}, {op: "update", uuid: "y"}]), ["y", "x"]);
});
