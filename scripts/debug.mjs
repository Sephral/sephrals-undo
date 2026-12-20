// Undo's part of the debug file of Sephral's modules, without names or contents of documents.
import {MODULE_ID, t} from "./config.mjs";
import {registerDebugMenu, registerDebugProvider} from "./debug-file.mjs";
import {trace} from "./trace.mjs";

/** How many steps there are and what they are about. */
export function describeSteps(steps) {
  const entries = {};
  for ( const step of steps ) {
    for ( const entry of step.entries ) {
      const key = `${entry.op} ${entry.type}`;
      entries[key] = (entries[key] ?? 0) + 1;
    }
  }
  return {steps: steps.length, undone: steps.filter(s => s.undone).length, entries};
}

/** The button in the settings and the module's part of the file. Call in "init". */
export function registerDebug(state) {
  registerDebugMenu(MODULE_ID, {name: "SUNDO.Debug.Title", label: "SUNDO.Debug.Save", hint: "SUNDO.Debug.Hint"});
  registerDebugProvider({
    moduleId: MODULE_ID,
    label: () => t("Debug.Entry"),
    notice: file => t("Debug.Saved", {file}),
    recent: () => ({details: {...describeSteps(state.steps), limit: game.settings.get(MODULE_ID, "limit"),
      recording: game.user.isGM, activeGM: !!game.users.activeGM}}),
    summary: () => `${state.steps.length} steps`,
    trace
  });
}
