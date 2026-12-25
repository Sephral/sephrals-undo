// Sephral's Undo: remembers what changed in the world and takes it back.
import {MODULE_ID, TESTED_VERSIONS, t} from "./config.mjs";
import {registerDebug} from "./debug.mjs";
import {saveDebugFile} from "./debug-file.mjs";
import {registerHubModule} from "./hub.mjs";
import {registerTools} from "./menu.mjs";
import {UndoHistory, confirmOverwrite} from "./history.mjs";
import {addEntry, isStartup, worthShowing} from "./journal.mjs";
import {registerRecorder} from "./record.mjs";
import {sampleWindows} from "./sample-windows.mjs";
import {noticeNewVersions, runSelfTest} from "./selftest.mjs";
import * as store from "./store.mjs";
import {registerTips, tipUsed} from "./tips.mjs";
import {trace} from "./trace.mjs";
import {checkStep, undoStep} from "./undo.mjs";
import {countFeature, registerUsage} from "./usage.mjs";

const state = {steps: [], app: null, timer: null, ready: false, readyAt: 0, early: []};

function persist() {
  clearTimeout(state.timer);
  state.timer = setTimeout(() => store.save(game.world.id, state.steps).catch(e => console.warn(`${MODULE_ID} |`, e)), 800);
}

function refresh() {
  if ( state.app?.rendered ) state.app.render();
}

function add(entry) {
  if ( !game.user?.isGM ) return;
  if ( isStartup(entry, game.user.id, state.readyAt, Date.now()) ) return;
  if ( !state.ready ) return state.early.push(entry);
  trace.add("recorded", {op: entry.op, type: entry.type, own: entry.userId === game.user.id});
  addEntry(state.steps, entry, {limit: game.settings.get(MODULE_ID, "limit")});
  persist();
  refresh();
}

/** Count what the game master used and tick off the tips about it. */
function used(key) {
  countFeature(MODULE_ID, key);
  tipUsed(MODULE_ID, key);
}

state.takeBack = async id => {
  // a second press while the first undo still asks or works would take the same step back twice
  if ( state.busy ) return;
  state.busy = true;
  try {
    await takeBackStep(id);
  } finally {
    state.busy = false;
  }
};

async function takeBackStep(id) {
  const step = id ? state.steps.find(s => s.id === id) : state.steps.find(s => !s.undone && !s.undo && worthShowing(s));
  if ( !step || step.undone ) return ui.notifications.info("SUNDO.nothing", {localize: true});
  const problems = await checkStep(step);
  if ( problems.length && !(await confirmOverwrite(problems)) ) return;
  // marked first: the changes of the undo itself must not be merged into this step
  step.undone = true;
  const failed = await undoStep(step);
  trace.add("takeBack", {entries: step.entries.length, conflicts: problems.length, failed});
  used("stepUndone");
  if ( game.users.get(step.userId)?.isGM === false ) used("playerStepUndone");
  if ( step.entries.some(e => e.op === "delete") ) used("deletionRestored");
  if ( failed ) ui.notifications.warn(game.i18n.format("SUNDO.failed", {n: failed}));
  else ui.notifications.info("SUNDO.done", {localize: true});
  persist();
  refresh();
}

function open() {
  if ( !game.user.isGM ) return;
  state.app ??= new UndoHistory(state);
  countFeature(MODULE_ID, "historyOpened");
  return state.app.render({force: true});
}

/** A settings button that opens the history instead of a form of its own. */
class HistoryMenu extends foundry.applications.api.ApplicationV2 {
  async render() {
    await open();
    return this;
  }
}

class SelfTestMenu extends foundry.applications.api.ApplicationV2 {
  async render() {
    await runSelfTest();
    return this;
  }
}

Hooks.once("init", () => {
  registerHubModule({moduleId: MODULE_ID, tested: TESTED_VERSIONS});
  registerTools(MODULE_ID, {tools: [{control: "sephralsUndo", category: "tech", order: 10}]});
  registerTips(MODULE_ID, [
    {key: "hotkeyUsed", text: "SUNDO.Tips.hotkey", player: false},
    {key: "playerStepUndone", text: "SUNDO.Tips.players", player: false},
    {key: "deletionRestored", text: "SUNDO.Tips.deleted", player: false}
  ]);
  game.settings.registerMenu(MODULE_ID, "history", {name: "SUNDO.title", label: "SUNDO.menu.open", hint: "SUNDO.menu.hint",
    icon: "fa-solid fa-clock-rotate-left", type: HistoryMenu, restricted: true});
  game.settings.register(MODULE_ID, "limit", {name: "SUNDO.settings.limit", hint: "SUNDO.settings.limitHint",
    scope: "client", config: true, type: Number, default: 200, range: {min: 20, max: 1000, step: 20}});
  game.settings.register(MODULE_ID, "acknowledgedVersions", {scope: "client", config: false, type: String, default: ""});
  game.settings.registerMenu(MODULE_ID, "selfTest", {name: "SUNDO.SelfTest.Title", label: "SUNDO.SelfTest.Run",
    hint: "SUNDO.SelfTest.Hint", icon: "fa-solid fa-stethoscope", type: SelfTestMenu, restricted: true});
  registerDebug(state);
  registerUsage(MODULE_ID, {features: ["historyOpened", "stepUndone", "hotkeyUsed", "playerStepUndone", "deletionRestored"],
    settings: ["limit"]});
  game.keybindings.register(MODULE_ID, "undoLast", {name: "SUNDO.keys.undoLast", restricted: true,
    editable: [{key: "KeyZ", modifiers: ["Control", "Alt"]}],
    onDown: () => { used("hotkeyUsed"); void state.takeBack(); return true; }});
  game.keybindings.register(MODULE_ID, "open", {name: "SUNDO.keys.open", restricted: true,
    editable: [{key: "KeyH", modifiers: ["Control", "Alt"]}], onDown: () => { void open(); return true; }});
  registerRecorder(add);
  Hooks.on("getSceneControlButtons", controls => {
    const tools = controls.tokens?.tools;
    if ( !tools || !game.user.isGM ) return;
    tools.sephralsUndo = {name: "sephralsUndo", title: "SUNDO.title", icon: "fa-solid fa-clock-rotate-left", order: 60,
      button: true, visible: true, onChange: () => open()};
  });
  game.modules.get(MODULE_ID).api = {
    /** The sample windows with made-up steps, nothing is saved. */
    samples: () => sampleWindows(),
    /** Check the module (GM). */
    runSelfTest,
    /** Save the debug file of Sephral's modules (GM). */
    saveDebugFile: messageId => saveDebugFile(messageId ?? null, {moduleId: MODULE_ID})
  };
});

Hooks.once("ready", async () => {
  if ( !game.user.isGM ) return;
  state.readyAt = Date.now();
  try {
    state.steps = await store.load(game.world.id);
  } catch ( error ) {
    console.warn(`${MODULE_ID} | history not loaded`, error);
  }
  state.ready = true;
  for ( const entry of state.early.splice(0) ) addEntry(state.steps, entry, {limit: game.settings.get(MODULE_ID, "limit")});
  Object.assign(game.modules.get(MODULE_ID).api, {open, undo: state.takeBack, steps: () => state.steps,
    clear: () => { state.steps.length = 0; persist(); refresh(); }});
  noticeNewVersions();
});
