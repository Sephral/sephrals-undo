// Self test: what the module relies on in Foundry, its logic and its texts. It reads only and changes nothing.
import {MODULE_ID, TESTED_VERSIONS, t} from "./config.mjs";
import {addEntry, changeRecord, conflicts, inverseUpdate, worthShowing} from "./journal.mjs";
import * as store from "./store.mjs";

async function checkAll() {
  const problems = [];
  let checks = 0;
  const check = (ok, key, data) => {
    checks++;
    if ( !ok ) problems.push(t(`SelfTest.${key}`, data));
  };
  const api = foundry.applications?.api;
  check(typeof api?.ApplicationV2 === "function" && typeof api?.HandlebarsApplicationMixin === "function"
    && typeof api?.DialogV2 === "function", "Windows");
  const template = await fetch(`modules/${MODULE_ID}/templates/history.hbs`, {method: "HEAD"}).then(r => r.ok).catch(() => false);
  check(template, "Template");
  const utils = foundry.utils;
  check([utils.flattenObject, utils.hasProperty, utils.getProperty, utils.deepClone].every(f => typeof f === "function"), "Utils");
  check(["Actor", "Item", "Token", "Scene"].every(type => CONST.ALL_DOCUMENT_TYPES.includes(type))
    && (typeof getDocumentClass === "function"), "Documents");
  check(game.keybindings.bindings.has(`${MODULE_ID}.undoLast`), "Keys");
  const stored = await store.load(game.world.id).then(Array.isArray).catch(() => false);
  check(stored, "Storage");

  // the logic on a small example
  const tools = {flattenObject: utils.flattenObject, hasProperty: utils.hasProperty, getProperty: utils.getProperty,
    deepClone: utils.deepClone, isDeletion: () => false};
  const record = changeRecord({name: "a", system: {hp: 5}}, {system: {hp: 3}}, tools);
  const steps = addEntry([], {userId: "u", time: 1, type: "Actor", op: "update"});
  check((record.before["system.hp"]?.v === 5) && (inverseUpdate(record.before)["system.hp"] === 5)
    && (conflicts({system: {hp: 3}}, record.after, tools).length === 0)
    && (conflicts({system: {hp: 1}}, record.after, tools).length === 1) && worthShowing(steps[0]), "Logic");

  const keys = ["title", "empty", "undo", "undone", "nothing", "done", "conflict.title", "conflict.text"];
  const missing = keys.filter(key => !game.i18n.has(`SUNDO.${key}`));
  check(!missing.length, "Texts", {keys: missing.join(", ")});
  return {problems, checks};
}

/**
 * Run the self test and report the result.
 * @param {object} [options]
 * @param {boolean} [options.report=true]   Also a whispered chat message
 * @returns {Promise<{problems: string[], checks: number}>}
 */
export async function runSelfTest({report = true} = {}) {
  const {problems, checks} = await checkAll();
  const summary = problems.length ? t("SelfTest.Problems", {problems: problems.length, checks})
    : t("SelfTest.Passed", {checks});
  if ( problems.length ) ui.notifications.warn(summary, {permanent: true});
  else ui.notifications.info(summary);
  if ( report ) {
    const esc = foundry.utils.escapeHTML;
    const versions = t("SelfTest.Version", {current: game.version, tested: TESTED_VERSIONS.core});
    let content = `<h3>${esc(t("SelfTest.Title"))}</h3><p>${esc(summary)}</p><p><small>${esc(versions)}</small></p>`;
    if ( problems.length ) content += `<ul>${problems.map(p => `<li>${esc(p)}</li>`).join("")}</ul>`;
    await ChatMessage.implementation.create({content, whisper: [game.user.id],
      speaker: {alias: game.modules.get(MODULE_ID).title}});
  }
  return {problems, checks};
}

/** Tell the GM once when Foundry is newer than the version the module was verified against. */
export function noticeNewVersions() {
  if ( !game.user.isGM || !foundry.utils.isNewerVersion(game.version, TESTED_VERSIONS.core) ) return;
  const signature = `core ${game.version}`;
  if ( game.settings.get(MODULE_ID, "acknowledgedVersions") === signature ) return;
  void game.settings.set(MODULE_ID, "acknowledgedVersions", signature);
  ui.notifications.info(t("SelfTest.NewVersions", {versions: signature}), {permanent: true});
}
