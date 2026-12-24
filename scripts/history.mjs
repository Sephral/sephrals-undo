// The window of the game master: the steps, newest first, each with a button that takes it back.
import {addSettingsGear} from "./config.mjs";
import {describeEntry, describePath} from "./describe.mjs";
import {coalesce, isNoise, worthShowing} from "./journal.mjs";
import {renderTip} from "./tips.mjs";

const {ApplicationV2, HandlebarsApplicationMixin, DialogV2} = foundry.applications.api;

export class UndoHistory extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(history, options) {
    super(options);
    this.history = history;
  }

  static DEFAULT_OPTIONS = {
    id: "sephrals-undo-history",
    classes: ["sephrals-undo"],
    window: {title: "SUNDO.title", icon: "fa-solid fa-clock-rotate-left", resizable: true},
    position: {width: 620, height: 640},
    actions: {
      undo: function(event, button) { return this.history.takeBack(button.dataset.step); }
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

  static PARTS = {list: {template: "modules/sephrals-undo/templates/history.hbs", scrollable: [".su-list"]}};

  async _prepareContext() {
    const time = new Intl.DateTimeFormat(game.i18n.lang, {hour: "2-digit", minute: "2-digit", second: "2-digit"});
    return {steps: this.history.steps.filter(worthShowing).map(step => {
      const words = e => describeEntry(e, !!step.undo);
      // bookkeeping beside a real change (a system noting which token moved last) is no line of its own
      const lines = coalesce(step.entries).filter(e => e.type !== "ChatMessage" && !isNoise(e)).map(words);
      if ( !lines.length ) lines.push(...coalesce(step.entries).map(words));
      return {id: step.id, time: time.format(step.time), user: step.userName ?? game.users.get(step.userId)?.name ?? "?",
        undo: step.undo, undone: step.undone, lines: lines.slice(0, 4), more: lines.length > 4 ? lines.length - 4 : 0};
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
