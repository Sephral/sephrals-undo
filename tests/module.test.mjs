import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {worthShowing} from "../scripts/journal.mjs";
import {sampleProblems, sampleSteps} from "../scripts/sample-data.mjs";

const json = file => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));

test("English and German have the same texts, none of them empty", () => {
  const en = json("lang/en.json"), de = json("lang/de.json");
  assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
  assert.ok([...Object.values(en), ...Object.values(de)].every(Boolean));
});

test("the sample history shows every kind of step", () => {
  const cast = [{name: "A", player: "L", side: "party"}, {name: "B", player: "T", side: "party"},
    {name: "Troll", side: "foe"}, {name: "Wolf", side: "foe"}];
  const steps = sampleSteps(cast, {gm: "GM", weapon: "Bow", effect: "Prone"}, 1_000_000);
  assert.ok(steps.every(worthShowing));
  assert.ok(steps.some(s => s.undone) && steps.some(s => s.undo) && steps.some(s => s.entries.length > 4));
  const ops = new Set(steps.flatMap(s => s.entries.map(e => e.op)));
  assert.deepEqual([...ops].sort(), ["create", "delete", "update"]);
  assert.equal(new Set(steps.map(s => s.id)).size, steps.length);
  assert.ok(sampleProblems(cast).every(p => p.name && p.paths.length));
});
