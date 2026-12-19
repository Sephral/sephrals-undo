// The window of the game master: the steps, newest first, each with a button that takes it back.
import {describeEntry, describePath} from "./describe.mjs";
import {worthShowing} from "./journal.mjs";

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

  static PARTS = {list: {template: "modules/sephrals-undo/templates/history.hbs", scrollable: [".su-list"]}};

  async _prepareContext() {
    const time = new Intl.DateTimeFormat(game.i18n.lang, {hour: "2-digit", minute: "2-digit", second: "2-digit"});
    return {steps: this.history.steps.filter(worthShowing).map(step => {
      const words = e => describeEntry(e, !!step.undo);
      const lines = step.entries.filter(e => e.type !== "ChatMessage").map(words);
      if ( !lines.length ) lines.push(...step.entries.map(words));
      return {id: step.id, time: time.format(step.time), user: game.users.get(step.userId)?.name ?? "?",
        undo: step.undo, undone: step.undone, lines: lines.slice(0, 4), more: lines.length > 4 ? lines.length - 4 : 0};
    })};
  }
}

export async function confirmOverwrite(problems) {
  const list = problems.slice(0, 6).map(p => `<li>${foundry.utils.escapeHTML(p.name)}: ${foundry.utils.escapeHTML([...new Set(p.paths.map(describePath))].slice(0, 4).join(", "))}</li>`).join("");
  return DialogV2.confirm({
    window: {title: game.i18n.localize("SUNDO.conflict.title")},
    content: `<p>${game.i18n.localize("SUNDO.conflict.text")}</p><ul>${list}</ul>`,
    yes: {label: game.i18n.localize("SUNDO.conflict.yes")},
    no: {label: game.i18n.localize("SUNDO.conflict.no")},
    rejectClose: false
  });
}
