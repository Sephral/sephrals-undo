// Constants and small helpers shared by the scripts of the module. The module runs on Foundry 13 and 14.

export const MODULE_ID = "sephrals-undo";

/** The Foundry versions the module was verified against (see the self test). */
export const TESTED_VERSIONS = {core: "14.371"};

export const t = (key, data) => data ? game.i18n.format(`SUNDO.${key}`, data) : game.i18n.localize(`SUNDO.${key}`);

/** Open Foundry's settings on the tab of this module. */
export async function openSettings() {
  const sheet = game.settings.sheet;
  await sheet.render({force: true});
  try {
    sheet.changeTab(MODULE_ID, "categories");
  } catch ( error ) {
    console.warn(`${MODULE_ID} | The settings have no tab for this module`, error);
  }
  sheet.bringToFront?.();
}

/** Put a gear into the title bar of a window that opens the settings of this module. */
export function addSettingsGear(frame) {
  const header = frame?.querySelector(".window-header");
  if ( !header || header.querySelector(".su-settings") ) return;
  const gear = document.createElement("button");
  gear.type = "button";
  gear.className = "header-control icon fa-solid fa-gear su-settings";
  gear.dataset.tooltip = t("gear");
  gear.setAttribute("aria-label", t("gear"));
  gear.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    void openSettings();
  });
  const anchor = header.querySelector("[data-action=toggleControls]") ?? header.querySelector("[data-action=close]");
  if ( anchor ) anchor.before(gear);
  else header.append(gear);
}
