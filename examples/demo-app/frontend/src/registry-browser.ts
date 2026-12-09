// D8 Kulcsböngésző (docs/demos.md#d8-key-browser): view kind `demo.registry-browser` over the registry keys
// (modules/registry.json). A three-column page from public components only: the keys as a `Tree` (a menu-less list
// view with a hierarchy on itself), tabs with the selected key's values (a scoped `ListView`) and its data
// (`RecordDetails`), and the details of the value selected in the list. The tree drives the page through its `select`
// event; Enter or a double-click on a key (`activate`) opens its data. The values list's toggle command
// `demo.subkey-values` (`Alkulcsok értékei`) switches the list between the key's own values (`key_id`) and the values
// of its direct subkeys (`parent_key_id`, a computed field): the page reads the kept state before the first list, so
// the first load already uses it, and mounts the list of the other scope on every change. Each panel is a region of
// the page: its placeholder with a hint while it has no record, then the component mounted into the same region,
// replaced there as often as the selection changes; an empty
// values list says which scope has no values (`emptyText`). The values list of both scopes shares its view choices (`preferencesKey`); on the computed
// scope its `Hozzáadás` presets the selected key (`createDefaults`); the key's computed parent is hidden from the
// value details (`column.details: false`). Values dragged from the list (`dragSource`) onto another key of the tree
// (`drop`) move there: a key takes them when at least one of them may be updated and is not in it yet (`canDrop`), and
// the page saves each such value through its ordinary `update` with its stored data and the new key, then reloads the
// list; the server checks every save.
import type { Application, ApplicationModule, DraggedRecords, ListKindOptions, ListView, PageLayout, PageRegion, RecordDetails, Row, Tree, ViewDefinition, ViewHost, ViewInstance } from "@61ade/admin";

/** `views.demo.registry-browser.options` of registry.json: the tree's node view and the values view (both `menu: false`). */
type BrowserOptions = { tree?: string; values?: string };

const KIND = "demo.registry-browser";
const TOGGLE = "demo.subkey-values";

function browser(app: Application, host: ViewHost, view: ViewDefinition<BrowserOptions>): ViewInstance {
  const t = app.i18n.t, options = view.options ?? {};
  const nodes = options.tree ? app.viewDefinition(options.tree) as ViewDefinition<ListKindOptions> | undefined : undefined;
  const values = options.values ? app.viewDefinition(options.values) as ViewDefinition<ListKindOptions> | undefined : undefined;
  if (!nodes) {
    // Without the node view (ACL) there is no tree: the page's one region says so in the framework's empty state.
    const page = new app.components.PageLayout({ id: view.id, tree: { rows: [{ id: "keys" }] } });
    host.attach(page);
    page.placeholder("keys", { text: t("A kulcsok nem érhetők el.") });
    return { destroy: () => page.destroy() };
  }
  const controller = new AbortController(), signal = controller.signal;
  host.signal.addEventListener("abort", () => controller.abort(), { once: true, signal });
  let list: ListView | undefined;
  /** The values list's loaded rows by id: what a drop on a key moves (`key_id`, `revision`, `_actions`). */
  let loaded = new Map<string, Row>();
  const path = host.filters.key_path?.split(",");
  const initialPath = path && path.length <= 11 && new Set(path).size === path.length && path.every(id => /^\d{1,20}$/.test(id)) ? path : undefined;
  const center: PageRegion = { tabs: [{ id: "values", header: t("Értékek") }, { id: "key", header: t("Kulcs adatai") }], minWidth: 240 };
  // Three columns; below 768 px (`narrow`) the tree and the tabs stack. Crossing the width moves the tree, the lists
  // and the details over (the tree keeps its expansion and selection); each arrangement keeps its sizes. The tabs and
  // the value's details are maximizable (FB-0287): `Teljes méret` shows them in a window over the page; below 768 px
  // the details are a row above the panels that opens them full screen.
  const layout: PageLayout = new app.components.PageLayout({ id: view.id,
    tree: { cols: [{ id: "tree", header: nodes.title, width: 280, minWidth: 180, resizable: true, collapsable: true }, { ...center, maximizable: true },
      { id: "value", header: t("Érték adatai"), width: 300, minWidth: 200, resizable: true, collapsable: true, maximizable: true }] },
    narrow: { rows: [{ id: "tree", header: nodes.title, height: 220, minHeight: 120, resizable: true, collapsable: true }, { ...center, minHeight: 200 }, { id: "value", header: t("Érték adatai"), maximizable: true }] } });
  host.attach(layout);

  /** The dragged values a drop on $key moves: those the user may update that are not in that key yet. */
  const movable = (key: Row, ids: string[]) => ids.filter(id => {
    const value = loaded.get(id);
    return !!value && !!value._actions?.includes("update") && String(value.key_id) !== String(key.id);
  });
  const drop = values?.resource ? { from: values.resource, canDrop: (key: Row, records: DraggedRecords) => movable(key, records.ids).length > 0 } : undefined;
  const nodeTree: Tree = new app.components.Tree({ view: nodes, label: "name", iconField: "kind", id: `${view.id}.tree`, expandControl: true, history: host, initialPath, drop });
  nodeTree.mount(layout.cell("tree"));

  // A region's placeholder shows while no component is mounted there. Not `busy` while the tree starts: a tree whose
  // roots fail to load or are empty selects nothing and reports no `select` that would end it.
  layout.placeholder("key", { text: t("Válassz egy kulcsot a fában.") });
  layout.placeholder("value", { text: t("Válassz egy értéket a listában.") });
  layout.placeholder("values", { text: values ? t("Válassz egy kulcsot a fában.") : t("Az értékek nem érhetők el.") });
  let keyDetails: RecordDetails | undefined, valueDetails: RecordDetails | undefined;
  let node: Row | undefined;
  // The kept state of the toggle, read before the first list: the first load already uses the right scope.
  let subkeys = app.preferences.scope(TOGGLE).get<boolean>(values?.id ?? "") === true;

  const showValue = (row: Row | undefined) => {
    if (!values) return;
    if (!row) { valueDetails?.destroy(); valueDetails = undefined; return; }
    if (valueDetails) { void valueDetails.show(row).catch(() => { /* the error dialog was shown */ }); return; }
    valueDetails = new app.components.RecordDetails({ view: values, record: row, showId: false });
    valueDetails.mount(layout.cell("value"));
  };
  /** The values list of the selected key in the current mode: a fresh scoped list (its scope is fixed at creation). */
  const showList = () => {
    list?.destroy(); list = undefined;
    showValue(undefined);
    if (!values || !node) return;
    // Both scopes share one set of view choices; on the computed scope the built-in create presets the key itself.
    loaded = new Map();
    list = new app.components.ListView({ view: values, scope: { field: subkeys ? "parent_key_id" : "key_id", id: String(node.id) }, panel: false, showId: false, dragSource: true,
      preferencesKey: `${view.id}.values`, emptyText: subkeys ? t("Az alkulcsoknak nincs értéke.") : t("A kulcsnak nincs saját értéke."),
      ...(subkeys ? { createDefaults: { key_id: String(node.id) } } : {}) });
    list.on("select", ({ row }) => showValue(row));
    list.on("changed", ({ rows }) => { loaded = new Map(rows.map(row => [String(row.id), row])); });
    list.on("toggle", ({ command, pressed }) => { if (command === TOGGLE && pressed !== subkeys) { subkeys = pressed; showList(); } });
    list.mount(layout.cell("values"));
  };
  nodeTree.on("select", ({ row }) => {
    const changed = String(row?.id ?? "") !== String(node?.id ?? "");
    node = row;
    if (!row) { keyDetails?.destroy(); keyDetails = undefined; }
    else if (keyDetails) void keyDetails.show(row).catch(() => { /* the error dialog was shown */ });
    else { keyDetails = new app.components.RecordDetails({ view: nodes, record: row, showId: false }); keyDetails.mount(layout.cell("key")); }
    if (changed) showList();
  });
  // Enter or a double-click on a key opens its data (the tabs of the arrangement shown now).
  nodeTree.on("activate", () => layout.tabsOf("key")?.select("key"));
  // Values dropped on a key move there: each one is saved with its stored data (the update form's fields) and the new
  // key; the first refused save stops with its error. The list then shows where they are.
  nodeTree.on("drop", ({ row: key, records }) => void (async () => {
    const resource = values!.resource!;
    let moved = 0;
    try {
      for (const id of movable(key, records.ids)) {
        const form = await app.server.form(resource, "update", id, { signal });
        const fields = Object.fromEntries(form.fields.map(field => [field.name, form.values[field.name] ?? ""]));
        await app.server.call(resource, "update", { id, values: { ...fields, key_id: String(key.id), revision: form.values.revision }, signal });
        moved++;
      }
    } catch (error) {
      if (!signal.aborted) await app.ui.dialog({ title: t("Hiba"), severity: "danger", message: (error as Error).message });
    }
    if (signal.aborted) return;
    list?.refresh();
    if (moved) app.ui.toast(t("{count} érték áthelyezve ide: {key}.", { count: moved, key: String(key.name) }));
  })());

  // Registered after the components, so they are destroyed (and detached from their cells) before the layout.
  signal.addEventListener("abort", () => { list?.destroy(); list = undefined; keyDetails?.destroy(); valueDetails?.destroy(); nodeTree.destroy(); layout.destroy(); }, { once: true });
  return { destroy: () => controller.abort(), refresh: () => { void nodeTree.refresh(); list?.refresh(); } };
}

const registryBrowser: ApplicationModule = app => {
  app.kinds.register(KIND, { create: (host, view: ViewDefinition<BrowserOptions>) => browser(app, host, view) });
  // A two-state command of the values list's own toolbar; its state is kept per view, so the page above reads it
  // before it creates the list and keeps it when it mounts the list of the other scope.
  // Pinned: it stays in the bar of the narrow values panel when the other commands collapse into `Műveletek`.
  app.commands.register(TOGGLE, { type: "toggle", label: "Alkulcsok értékei", icon: "bi bi-folder", placement: "toolbar", pressed: false, pinned: true });
};
export default registryBrowser;
