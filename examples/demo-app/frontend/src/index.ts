// Feature demo project module (docs/demos.md#toolkit-consumer): the worked example of the toolkit TypeScript recipe
// (docs/toolkit.md#typescript-recipe). Built by tools/build.mjs into public/app/demo.js and declared in
// application.php `modules`; it imports 61ade types only and gets everything else from `app`.
import type { ApplicationModule } from "@61ade/admin";
import "./record-groups.css";

/** One D-row of docs/toolkit-plan.md#6-feature-demo-transformation: registers its kinds, presentations, field types and commands. */
type Part = ApplicationModule;
const none: Part = () => {};

// Extension slots. A D-row lane adds `src/<file>.ts` with a default-exported Part and replaces only its own slot line
// with `import <name> from "./<file>";`; the comment lines between the slots keep parallel lane merges conflict-free.
// D1 Signage Médiatár: record view demo.asset-viewer (assets.ts)
import assets from "./assets";
// D2 Signage Napi műsor: view kind demo.playlist-preview (playlist.ts)
import playlist from "./playlist";
// D3 Mérések: dashboard kind and column presentation (readings.ts)
import readings from "./readings";
// D4 Tasks: field type and client command (tasks.ts)
import tasks from "./tasks";
// D5 Signage Lejátszási listák: record view kind demo.playlist-editor (playlist-editor.ts)
import playlistEditor from "./playlist-editor";
// D7 Feladatlap: record view kind demo.task-page (task-page.ts)
import taskPage from "./task-page";
// D8 Kulcsböngésző: view kind demo.registry-browser and toggle command demo.subkey-values (registry-browser.ts)
import registryBrowser from "./registry-browser";
// D9 Munkaasztal: menu-row command demo.workbench and its long-lived work window (workbench.ts)
import workbench from "./workbench";
// D10 Szövegváltozatok: record command demo.text-diff opening the TextDiff component (text-revisions.ts)
import textRevisions from "./text-revisions";
// D11 Médialapok: record view kind demo.media-sheet, RecordDetails with a sized image and its brief as a card (media-sheet.ts)
import mediaSheet from "./media-sheet";
// D12 Médiaböngésző: view kind demo.media-browser, a PageLayout panel with an inner layout of components (media-browser.ts)
import mediaBrowser from "./media-browser";
// D13 Szolgáltatásjelentés: record view kind demo.service-page over a provider list's row (service-report.ts)
import serviceReport from "./service-report";
// D14 Üzenetek: view kind demo.message-list, a scoped ListView with the page's own filter dialog button and quick filters (messages.ts)
import messageList from "./messages";

/**
 * Runs every part in D-row order. A failing part does not stop the later ones; the failures are rethrown together, so
 * the shell's module loader reports this module once (toast, `module:error`, console) and keeps what registered.
 */
const demo: ApplicationModule = async app => {
  const failures: unknown[] = [];
  for (const part of [assets, playlist, readings, tasks, playlistEditor, taskPage, registryBrowser, workbench, textRevisions, mediaSheet, mediaBrowser, serviceReport, messageList]) {
    try { await part(app); } catch (error) { failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, "61ade feature demo: a module part failed");
};
export default demo;
