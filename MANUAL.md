# Sephral’s Undo Manual

## The history

The Gamemaster opens the history with the clock button in the token controls, with Ctrl+Alt+H or with *Open history* in the module settings. Each step shows the time, who made the change and what changed. **Undo** takes that step back. Ctrl+Alt+Z takes back the newest step in the list that is not undone yet. Both shortcuts can be changed in Foundry's *Configure Controls*.

Changes that follow each other quickly and come from the same person are one step, for example damage together with the condition it brought. Taking a step back appears in the list as a step of its own, so it can be taken back again.

If a value of the step was changed again later, Undo names the values and asks before it overwrites them.

## What is recorded

Changes, new documents and deletions in the world: actors, items, effects, scenes with their tokens, walls, lights and drawings, journals, tables, playlists, macros, folders, combats and cards, made by the Gamemaster or by players.

Not recorded or not listed: what happens on its own while the world loads, music starting and stopping, notes that other modules keep on documents, and anything in compendiums. A chat card alone is not a step, and changed chat cards are not reverted.

Not recoverable: overwritten image files, fog of war, world settings, data that modules store outside of documents, and everything that happened before the module was enabled or while no Gamemaster was connected.

The history is kept in the Gamemaster's browser for each world. Another browser or another Gamemaster has a history of its own. Clearing the browser data removes it.

## Settings

The first button, *Sephral’s Modules*, and the module settings:

| Setting | Meaning |
| --- | --- |
| Open history | GM. Opens the window with the steps. |
| Steps to keep | Per user. How many steps stay saved in the browser, 20 to 1000. |
| Show tips (Did you know?) | Per user. Shows the tip line in the history. |
| Run self test, Save debug file | See below. |

## Self test

The settings button *Run self test* (GM) checks after a Foundry update that everything the module relies on is there: the window classes, the template, the helpers for comparing data, the document types, the shortcut, that the browser can keep the history, that recording and taking back give the right values, and the texts. It changes nothing. The module was verified with Foundry 14.371. When Foundry is newer, the GM gets a hint once.

## API

`game.modules.get("sephrals-undo").api`

| Function | What it does |
| --- | --- |
| `open()` | GM. Opens the history. |
| `undo(id)` | GM. Takes back the step with this id, without one the latest step. |
| `steps()` | GM. The recorded steps, newest first. |
| `clear()` | GM. Empties the history. |
| `runSelfTest()` | Runs the self test. |
| `samples()` | The sample windows with made up steps. Nothing is saved. |
| `saveDebugFile(messageId)` | GM. Saves the debug file. |

## Module tools

When Sephral's modules bring more than two tools, one button in the token controls on the left collects them: *Sephral’s Module Tools* (grid icon). A click opens a small window that lists every tool by name, sorted into categories. With many modules it has a tab for each category, a search and the tools used last. It only shows what this user may use.

The star behind a name keeps a tool in the bar, right below the button, and another click takes it out again. Every user decides this for themselves. Until then a few tools are chosen. Switches that show a state, for example a running recording, always stay in the bar, and so do the buttons of all other modules.

Arrow keys move through the list, Enter opens a tool and Escape closes the window. With one or two tools there is no such button, and the modules keep their own buttons in the bar.

## Debug file

For bug reports, the GM saves one file about all of Sephral’s modules in this world: `Save debug file` in the module settings, or `Save Debug File (Sephral’s Modules)` in the context menu of a chat message.

It starts with a short summary and also lists where the world runs, the errors and warnings of the session from every source and the core and system settings the module depends on. For Undo it holds how many steps there are and what kind of changes they are, no names and no contents. The file contains chat text, whispers and error messages. Check it before you share it.

## Sephral’s Modules

The first button in the module settings, *Sephral’s Modules* (GMs only), opens one window for all of Sephral's modules in the world: the version, self test, settings, manual and demo video of each, a button that switches on an installed module that is off (Foundry then reloads the world for everyone), and the debug file. Below, *More from Sephral* lists other modules that fit the game system of the world, shown only after a click, each with its demo video and an *Install* button. Foundry installs modules only on its setup screen, so the button copies the module's link (manifest URL) and shows the steps with a short clip. When the GM launches the world again, the window opens once with the new module and its *Enable* button. The list is part of the module. Only a video you start is loaded, from the module page on GitHub. If the GM agreed to the usage statistics, the window also counts how it is used: opened, the other modules shown, a video or install link of one of them, a module installed or switched on from it. It never records which module.

## Usage statistics

The module can take part in a small usage report shared by all of Sephral’s modules. Nothing is counted or sent until the GM agrees: shortly after the world starts, the active GM is asked, and the question comes back at every start until there is an answer. The answer counts for all of Sephral’s modules in the world. *Share usage statistics* in the module settings turns the report on or off at any time, and *Manage statistics* below it shows what the report contains right now.

With the GM’s consent only the active GM’s browser counts, and it sends at most one report a day. The counts are kept in a hidden world setting, so all browsers and computers of the GM count together, and turning the statistics off deletes them. A copy of a world gets its own world ID. The question lists everything the report contains, from the Foundry version to a random world ID. For Undo it holds:

* on how many of the last 30 days the module was used
* how often the history is opened, a step is taken back, the shortcut is used, a step of a player is taken back and something deleted is restored
* the setting *Steps to keep*
* where errors occur in the module code: file, line, error type and whether the error arose in the module itself, in Foundry, in the game system or in another module, never the error message or the name of another module

No names, notes, pictures or other content of the world are sent.
