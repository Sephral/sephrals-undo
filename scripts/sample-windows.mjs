// Sample windows (api.samples, contract in samples.mjs): the history with made-up steps and the question before
// overwriting. Nothing is read from or written to the world or the browser.
import {MODULE_ID, t} from "./config.mjs";
import {UndoHistory, conflictContent} from "./history.mjs";
import {sampleProblems, sampleSteps} from "./sample-data.mjs";
import {closeSample, markSample, openSampleDialog, openSampleHtml, sampleActions, sampleCast, sampleId,
  sampleText} from "./samples.mjs";
import {tipListHtml} from "./tips.mjs";

class SampleHistory extends UndoHistory {
  constructor(steps) {
    super({steps}, {id: sampleId(MODULE_ID, "history"), actions: sampleActions(UndoHistory)});
    markSample(this);
  }
}

async function openHistory() {
  await closeSample(sampleId(MODULE_ID, "history"));
  const words = {gm: game.user.name, weapon: sampleText("shortbow"), effect: sampleText("prone")};
  const app = new SampleHistory(sampleSteps(sampleCast(), words, Date.now()));
  await app.render({force: true});
  return app;
}

/** The question before overwriting, with buttons that do nothing. */
function openConflict() {
  return openSampleDialog({moduleId: MODULE_ID, id: "conflict", title: t("conflict.title"),
    content: () => conflictContent(sampleProblems(sampleCast())),
    buttons: [{label: t("conflict.yes"), default: true}, {label: t("conflict.no")}]});
}

export function sampleWindows() {
  const group = t("title");
  return [
    {id: "history", group, label: `${group}: ${t("sampleHistory")}`, open: openHistory},
    {id: "conflict", group, label: `${group}: ${t("conflict.title")}`, open: openConflict},
    {id: "tips", group, label: `${group}: ${t("sampleTips")}`, open: () => openSampleHtml({moduleId: MODULE_ID, id: "tips",
      title: t("sampleTips"), body: () => tipListHtml(MODULE_ID), width: 520})}
  ];
}
