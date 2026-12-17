// Sephral's Undo: remembers what changed in the world and takes it back.
import {addEntry, isStartup, worthShowing} from "./journal.mjs";
import {MODULE_ID, registerRecorder} from "./record.mjs";
import * as store from "./store.mjs";
import {checkStep, undoStep} from "./undo.mjs";
import {UndoHistory, confirmOverwrite} from "./history.mjs";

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
  addEntry(state.steps, entry, {limit: game.settings.get(MODULE_ID, "limit")});
  persist();
  refresh();
}

state.takeBack = async id => {
  const step = id ? state.steps.find(s => s.id === id) : state.steps.find(s => !s.undone && !s.undo && worthShowing(s));
  if ( !step || step.undone ) return ui.notifications.info("SUNDO.nothing", {localize: true});
  const problems = await checkStep(step);
  if ( problems.length && !(await confirmOverwrite(problems)) ) return;
  // marked first: the changes of the undo itself must not be merged into this step
  step.undone = true;
  const failed = await undoStep(step);
  if ( failed ) ui.notifications.warn(game.i18n.format("SUNDO.failed", {n: failed}));
  else ui.notifications.info("SUNDO.done", {localize: true});
  persist();
  refresh();
};

function open() {
  if ( !game.user.isGM ) return;
  state.app ??= new UndoHistory(state);
  return state.app.render({force: true});
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "limit", {name: "SUNDO.settings.limit", hint: "SUNDO.settings.limitHint",
    scope: "client", config: true, type: Number, default: 200, range: {min: 20, max: 1000, step: 20}});
  game.keybindings.register(MODULE_ID, "undoLast", {name: "SUNDO.keys.undoLast", restricted: true,
    editable: [{key: "KeyZ", modifiers: ["Control", "Alt"]}], onDown: () => { void state.takeBack(); return true; }});
  game.keybindings.register(MODULE_ID, "open", {name: "SUNDO.keys.open", restricted: true,
    editable: [{key: "KeyH", modifiers: ["Control", "Alt"]}], onDown: () => { void open(); return true; }});
  registerRecorder(add);
  Hooks.on("getSceneControlButtons", controls => {
    const tools = controls.tokens?.tools;
    if ( !tools || !game.user.isGM ) return;
    tools.sephralsUndo = {name: "sephralsUndo", title: "SUNDO.title", icon: "fa-solid fa-clock-rotate-left", order: 60,
      button: true, visible: true, onChange: () => open()};
  });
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
  game.modules.get(MODULE_ID).api = {open, undo: state.takeBack, steps: () => state.steps,
    clear: () => { state.steps.length = 0; persist(); refresh(); }};
});
