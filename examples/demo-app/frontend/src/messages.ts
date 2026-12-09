// D14 Üzenetek (docs/demos.md#d14-message-list): view kind `demo.message-list` over the synthetic messages
// (messages.php). A page of its own toolbar above a `ListView` scoped to one folder: the folder choice, `Szűrés…`
// (the list's own filter dialog, `openFilters`) and two quick filters that change one condition each and keep the
// others (`setFilter`): `Olvasatlan` and the arrival day (`Ma`, `Tegnap`). The day is the browser's local calendar
// day as a UTC interval of the time-range field `received_at`, so a 23- or 25-hour day around a daylight-saving change
// is exact. The labels and the day logic are this project's; the list only knows the interval. The toolbar follows
// the list's conditions (`filter`), so the dialog's Reset releases both quick filters. Arrival times show in the
// browser's local time (`demo.local-time`).
import type { Application, ApplicationModule, ColumnPresentation, ListKindOptions, ListView, ViewDefinition, ViewHost, ViewInstance } from "@61ade/admin";

/** `views.demo.message-list.options` (messages.php): the menu-less messages view. */
type MessageOptions = { messages?: string };

const KIND = "demo.message-list";
const LOCAL_TIME = "demo.local-time";
const DAYS = { today: 0, yesterday: -1 } as const;

/**
 * The browser's local calendar day $offset days from today as `<start>/<end>` in UTC: its local midnight (inclusive)
 * and the next day's (exclusive). `Date` counts calendar days, so a day of a daylight-saving change keeps its length.
 */
function localDay(offset: number): string {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset + 1);
  return `${start.toISOString()}/${end.toISOString()}`;
}

/** A stored UTC `YYYY-MM-DD HH:MM:SS` in the browser's local time and the page's locale. */
function localTime(app: Application): ColumnPresentation {
  const format = new Intl.DateTimeFormat(app.i18n.locale(), { dateStyle: "short", timeStyle: "short" });
  const text = (value: unknown) => {
    const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(String(value ?? ""));
    return match ? format.format(new Date(`${match[1]}T${match[2]}Z`)) : String(value ?? "");
  };
  return { render: (value, _row, _column, _size, escape) => escape(text(value)), text };
}

function messageList(app: Application, host: ViewHost, view: ViewDefinition<MessageOptions>): ViewInstance {
  const t = app.i18n.t;
  const messages = view.options?.messages ? app.viewDefinition(view.options.messages) as ViewDefinition<ListKindOptions> | undefined : undefined;
  const page = new app.components.PageLayout({ id: view.id, tree: { rows: [{ id: "commands", height: app.ui.headerRowHeight }, { id: "messages" }] } });
  host.attach(page);
  if (!messages) {
    page.placeholder("messages", { text: t("Az üzenetek nem érhetők el.") });
    return { destroy: () => page.destroy() };
  }
  const controller = new AbortController(), signal = controller.signal;
  host.signal.addEventListener("abort", () => controller.abort(), { once: true, signal });
  const folders = Object.entries(messages.options.columns.find(column => column.id === "folder")?.options ?? {}).map(([value, label]) => ({ value, label }));
  let folder = folders[0]?.value ?? "inbox";
  let list: ListView | undefined;

  const bar = new app.components.CommandBar({ label: view.title, signal, items: [
    { type: "select", id: "folder", label: t("Mappa"), icon: "bi bi-folder2", options: folders, value: folder },
    { id: "filter", label: t("Szűrés…"), icon: "bi bi-funnel", pinned: true },
    { type: "toggle", id: "unread", label: t("Olvasatlan"), icon: "bi bi-envelope" },
    { type: "segmented", id: "day", label: t("Érkezés"), value: "any",
      options: [{ value: "any", label: t("Bármikor") }, { value: "today", label: t("Ma") }, { value: "yesterday", label: t("Tegnap") }] },
  ] });
  bar.mount(page.cell("commands"));

  /** The toolbar shows the list's conditions: a day interval of another day (or none) is `Bármikor`. */
  const follow = (filters: Readonly<Record<string, string>>) => {
    bar.update("unread", { pressed: filters.unread === "1" });
    const day = (Object.keys(DAYS) as (keyof typeof DAYS)[]).find(name => filters.received_at === localDay(DAYS[name]));
    bar.update("day", { value: day ?? "any" });
  };
  /** The list of the chosen folder (a scope is fixed at creation): a new one keeps the conditions of the previous one. */
  const show = () => {
    const filters = list?.filters() ?? {};
    list?.destroy();
    list = new app.components.ListView({ view: messages, scope: { field: "folder", id: folder }, filters: { ...filters }, panel: false, showId: false, modes: ["table", "cards"], mode: "table" });
    list.on("filter", ({ filters }) => follow(filters));
    list.mount(page.cell("messages"));
  };
  bar.on("click", ({ id }) => { if (id === "filter") list?.openFilters(); }, { signal });
  bar.on("toggle", ({ id, pressed }) => { if (id === "unread") list?.setFilter("unread", pressed ? "1" : undefined); }, { signal });
  bar.on("change", ({ id, value }) => {
    if (id === "folder") { folder = String(value); show(); }
    if (id === "day") list?.setFilter("received_at", value === "today" || value === "yesterday" ? localDay(DAYS[value]) : undefined);
  }, { signal });
  show();

  // Registered after the components, so they are destroyed (and detached from their cells) before the layout.
  signal.addEventListener("abort", () => { list?.destroy(); list = undefined; page.destroy(); }, { once: true });
  return { destroy: () => controller.abort(), editing: () => list?.editing() ?? false, refresh: () => list?.refresh() };
}

const messageListModule: ApplicationModule = app => {
  app.presentations.register(LOCAL_TIME, localTime(app));
  app.kinds.register(KIND, { create: (host, view: ViewDefinition<MessageOptions>) => messageList(app, host, view) });
};
export default messageListModule;
