// The window of the game master: the steps, newest first, each with a button that takes it back.
import {MODULE_ID, addSettingsGear, t} from "./config.mjs";
import {describeEntry, describePath} from "./describe.mjs";
import {realChanges, worthShowing} from "./journal.mjs";
import {pictureOf} from "./picture.mjs";
import {renderTip} from "./tips.mjs";

const {ApplicationV2, HandlebarsApplicationMixin, DialogV2} = foundry.applications.api;

/** so many changes of a step are shown until it is unfolded */
const SHOWN = 4;

/** the changes of a step as rows; the same row twice is one with a number */
export function stepLines(step) {
  // a chat card beside a real change is no row of its own
  const changes = realChanges(step), entries = changes.filter(e => e.type !== "ChatMessage"), rows = new Map();
  for ( const entry of entries.length ? entries : changes ) {
    const row = {...describeEntry(entry, !!step.undo), ...pictureOf(entry)};
    const key = JSON.stringify(row), seen = rows.get(key);
    if ( seen ) seen.count++;
    else rows.set(key, {...row, count: 1});
  }
  return [...rows.values()];
}

/** the key that takes back the last step, the way Foundry writes it */
function undoKey() {
  const binding = game.keybindings.get(MODULE_ID, "undoLast")?.[0];
  return binding ? foundry.applications.sidebar.apps.ControlsConfig.humanizeBinding(binding) : "";
}

export class UndoHistory extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(history, options) {
    super(options);
    this.history = history;
    this.unfolded = new Set();
  }

  static DEFAULT_OPTIONS = {
    id: "sephrals-undo-history",
    classes: ["sephrals-undo"],
    window: {title: "SUNDO.title", icon: "fa-solid fa-clock-rotate-left", resizable: true},
    position: {width: 620, height: 640},
    actions: {
      undo: function(event, button) { return this.history.takeBack(button.dataset.step); },
      unfold: function(event, button) {
        const id = button.dataset.step;
        if ( !this.unfolded.delete(id) ) this.unfolded.add(id);
        return this.render();
      }
    }
  };

  // in DSA 4.1 worlds the window looks like the system's windows
  _initializeApplicationOptions(options) {
    const opts = super._initializeApplicationOptions(options);
    if ( game.system.id === "dsa-41" ) opts.classes = [...opts.classes, "dsa-41"];
    return opts;
  }

  async _renderFrame(options) {
    const frame = await super._renderFrame(options);
    addSettingsGear(frame);
    return frame;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    renderTip(this.element.querySelector(".window-content"), "sephrals-undo", {app: this});
  }

  // "" is the part itself: the list keeps its place when a new step comes in
  static PARTS = {list: {template: "modules/sephrals-undo/templates/history.hbs", scrollable: [""]}};

  async _prepareContext() {
    const lang = game.i18n.lang;
    const clock = new Intl.DateTimeFormat(lang, {hour: "2-digit", minute: "2-digit"});
    const exact = new Intl.DateTimeFormat(lang, {dateStyle: "medium", timeStyle: "medium"});
    const date = new Intl.DateTimeFormat(lang, {weekday: "long", day: "numeric", month: "long"});
    const steps = this.history.steps.filter(worthShowing);
    // the step the key takes back
    const next = steps.find(s => !s.undone && !s.undo)?.id;
    let day = new Date().toDateString();
    return {undoKey: undoKey(), steps: steps.map(step => {
      const that = new Date(step.time).toDateString(), user = game.users.get(step.userId), lines = stepLines(step);
      const open = this.unfolded.has(step.id), rest = lines.length - SHOWN;
      const row = {id: step.id, day: that === day ? "" : date.format(step.time), time: clock.format(step.time), exact: exact.format(step.time),
        user: step.userName ?? user?.name ?? "?", color: step.color ?? user?.color?.css ?? "", next: step.id === next,
        undo: step.undo, undone: step.undone, lines: open ? lines : lines.slice(0, SHOWN), unfolds: rest > 0,
        fold: rest > 0 ? (open ? t("less") : t("more", {n: rest})) : ""};
      day = that;
      return row;
    })};
  }
}

/** The text of the question before overwriting: which values of which documents were changed again. */
export function conflictContent(problems) {
  const esc = foundry.utils.escapeHTML;
  const list = problems.slice(0, 6).map(p => `<li>${esc(p.name)}: ${esc([...new Set(p.paths.map(path => describePath(path, p.type)))].slice(0, 4).join(", "))}</li>`).join("");
  return `<p>${game.i18n.localize("SUNDO.conflict.text")}</p><ul>${list}</ul>`;
}

export async function confirmOverwrite(problems) {
  return DialogV2.confirm({
    window: {title: game.i18n.localize("SUNDO.conflict.title")},
    content: conflictContent(problems),
    yes: {label: game.i18n.localize("SUNDO.conflict.yes")},
    no: {label: game.i18n.localize("SUNDO.conflict.no")},
    rejectClose: false
  });
}
