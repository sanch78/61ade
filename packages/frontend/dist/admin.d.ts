// 61ade toolkit API types (docs/toolkit.md), generated from packages/frontend/src/api; development use only.
/**
 * 61ade toolkit API, version 1: the public type surface for project modules.
 *
 * Status: implemented. The kernel (application object, services, registries, module loader, routing, view host) is in
 * `src/api/*` and `src/app/*` (toolkit P2); the components (`src/components/*`), presentations, field types and client
 * commands on list surfaces followed in P3.
 * Each member names the internal code it wraps (FB-0081).
 * Reference and examples: docs/toolkit.md. Changes after gate G1 are recorded in docs/toolkit.md#changes.
 *
 * Ownership: 61ade owns every type, service and component declared here; a project owns its modules, the kinds,
 * presentations, field types and commands it registers, and its own browser code. Server authorization is never
 * delegated to this API: every read and write still goes through a registered, ACL-checked action.
 */
import type * as Suite from "@dhtmlx/suite";
/**
 * Default export of a project module (`ApplicationDefinition::$modules`, JSON `application.modules`).
 * The shell `import()`s every declared module after sign-in, before the first route, and calls the exports in
 * declaration order with the one `Application` of the page. A rejected promise, a thrown error or a call that does
 * not settle within 5 s is reported (toast, `module:error` event, console) and skipped; the shell always starts.
 * Registrations a failing module made before failing stay in effect. Modules are never loaded on the sign-in,
 * e-mail confirmation or password-change pages. A module must not import `admin.js` (a second bundle instance);
 * it receives everything through `app` and imports only types (`import type`, from `admin.d.ts`).
 */
export type ApplicationModule = (app: Application) => void | Promise<void>;
/** API generation of this contract, a type only: the run-time value is `Application.apiVersion` (nothing to import). */
export type ApiVersion = 1;
/**
 * The page's application API, created once by the shell after sign-in and handed to every module.
 * It lives as long as the page; sign-out and tenant switches reload the page and create a new one.
 */
export interface Application {
    /** Contract generation (O11). A module may refuse to start on a value it does not know. */
    readonly apiVersion: ApiVersion;
    /**
     * The DHTMLX Suite namespace the shell itself uses (Standard edition 9.3.12, GPL; O10), the same instances and
     * theme state. Use it for project widgets (Layout, Toolbar, Chart, …) instead of bundling a second Suite.
     * Scheduler is not exposed; use `components.Calendar`.
     */
    readonly dhx: typeof Suite;
    /** JSON action transport of the UI channel (session cookie + CSRF header). */
    readonly server: Server;
    /** Framework dialogs, toasts and windows. */
    readonly ui: Ui;
    /** The shared uploader (one queue and window per page). */
    readonly uploads: Uploads;
    /** The server-provided message catalog of the page's locale. */
    readonly i18n: I18n;
    /** Appearance (factory theme or application skin). */
    readonly theme: Theme;
    /** Presentation preferences of the signed-in user: they follow the account (browser-local without one). */
    readonly preferences: Preferences;
    /** List subscriptions on the tab's one live channel. */
    readonly live: Live;
    /** The page's one width breakpoint (768 px), the one the framework's own phone layout follows. */
    readonly viewport: Viewport;
    /** Typed page-wide event bus. */
    readonly events: EventBus;
    /** Long-running jobs of job actions (docs/toolkit.md#jobs). */
    readonly jobs: Jobs;
    /** The effective identity, signed in or public (presentation data only; never a permission source). */
    readonly identity: Identity;
    /**
     * View kinds: kind name → factory (`ViewDefinition.kind`). Built-ins `list`, `files`, `diagram`, `calendar` are
     * registered by 61ade. The views themselves are `viewDefinitions()`/`viewDefinition(id)`.
     */
    readonly kinds: Registry<ViewKind<any>>;
    /** Column/value presentations: name → renderer (`column.presentation`). Built-in `image` (`icon` stays framework-internal). */
    readonly presentations: Registry<ColumnPresentation>;
    /** Field editors: name → form item factory and display renderer (`field.editor`); no built-in entries. */
    readonly fieldTypes: Registry<FieldType>;
    /**
     * Client-side commands: name → handler, placed on list toolbars (`ListKindOptions.commands`, `ClientCommand`) or in
     * the menu row (a server-declared `MenuCommand` with `placement: "menu"`). Built-in `details`.
     */
    readonly commands: Registry<ClientCommand | MenuCommand>;
    /** Handlers of server-declared selectors in the menu row, registered under their declared id. */
    readonly menuSelects: Registry<MenuSelectHandler>;
    /**
     * Media types: name → label and fallback icon of files by MIME type (media slots, the derived `type` column, file
     * pickers, activation). Built-ins `image`, `video`, `audio` (`image/*`, `video/*`, `audio/*`); a project adds its own
     * types (`demo.scene` for `text/javascript`) or replaces a built-in one.
     */
    readonly mediaTypes: Registry<MediaType>;
    /**
     * Public component classes, bound to this application: `ListView`, `RecordForm`, `RecordDetails`, `FileManager`,
     * `FilePicker`, `Calendar`, `DiagramEditor`, `MediaPlayer`, `TextDiff`, `SandboxFrame` and `CommandBar`.
     */
    readonly components: Components;
    /** Views offered to the actor (server-filtered bootstrap `views`), in menu order. */
    viewDefinitions(): readonly ViewDefinition[];
    /** One offered view by id, or `undefined` when it does not exist or is not offered to the actor. */
    viewDefinition(id: string): ViewDefinition | undefined;
    /**
     * Opens a view like a menu click or an address change: writes `#view=<id>[&record=…]` as a history entry
     * (page views only; `filters` are applied once and not written to the address) and mounts it through the `kinds` registry. Returns `false` (and changes nothing) when the view is
     * not offered to the actor, is a `menu: false` list, needs a record that was not given, or its kind is not registered. Record resolution
     * failures (403/404 from the record resource's `get`) show the shared error dialog and keep the current view.
     */
    navigate(target: NavigationTarget): boolean;
}
/** Target of `Application.navigate` and of the `#view=` route. */
export interface NavigationTarget {
    /** View id (`[a-z][a-z0-9_.-]*`). */
    view: string;
    /** Record id for a record view (`ViewDefinition.record`); ignored by other views. */
    record?: string;
    /** Filter presets of a list view, applied once like `filter.<field>=<value>` in the address. */
    filters?: Record<string, string>;
    /** Overrides `ViewDefinition.open` for this navigation. `window` creates no history entry. */
    open?: ViewOpenMode;
}
/**
 * The `options` argument of every subscription and of `Server.form`: `signal` ends the subscription (or aborts the
 * request) when it aborts; an already aborted signal subscribes nothing. Anything but an object, or a `signal` that
 * is not an `AbortSignal`, throws `TypeError` (also a bare `AbortSignal` in place of the object).
 */
export interface SignalOptions {
    signal?: AbortSignal;
}
/** Options of one action call. */
export interface CallOptions {
    /** Target id passed to the action's resolver; `null` for collection and create actions. */
    id?: string | null;
    /** Action values (validated by the server against the action's fields). */
    values?: Record<string, unknown>;
    /** Aborts the request; the promise then rejects with the platform `AbortError` (a `DOMException`). */
    signal?: AbortSignal;
    /** Binary parts for actions declaring `Action::$upload` (multipart; the JSON request travels as `request`). */
    parts?: {
        field: string;
        blob: Blob;
        name?: string;
    }[];
    /**
     * `Server.request` only: a cacheable GET of a field-free `get: true` action (the URL of `Server.url` with this cache
     * key), with the same failures, 401 sign-out and abort as every call. Needs `id`; with `values` or `parts`, or on
     * `call`, it throws `TypeError`.
     */
    version?: string;
    /**
     * A job action's idempotent client token (16–64 of `A-Za-z0-9_-`, docs/toolkit.md#jobs): the same token answers
     * the same job. `Jobs.start` sets it; a module rarely needs it.
     */
    token?: string;
}
/**
 * Rejection of `Server.call`/`Server.request`/`Server.form`: the server's `{ok: false, error, fieldErrors, details}`
 * answer, or a transport failure (`status` 0, localized generic message). `message` is already localized.
 */
export interface ServerFailure extends Error {
    /**
     * HTTP status; 0 for a network failure or a 2xx answer without JSON (an error answer without JSON keeps its HTTP
     * status, so 401/5xx handling stays the same). 401: the session ended; 403: denied by ACL.
     */
    readonly status: number;
    /** Field name → localized message (server validation); empty when none. */
    readonly fieldErrors: Record<string, string>;
    /** Optional machine-readable details (for example `{code: "stale_cursor"}`). */
    readonly details?: unknown;
}
/**
 * The one JSON transport (`src/api/Server.ts`), also used by the list, file manager, calendar, diagram editor, uploader
 * and live channel: it POSTs `{resource, action, id, values}` to `./?blade=1` with `X-BLADE-CSRF`. No new endpoint
 * exists for modules.
 */
export interface Server {
    /**
     * Runs a registered action and resolves its `data`. Rejects with `ServerFailure` (`!response.ok` or `ok: false`)
     * or `AbortError`. Never retries. Authorization, validation, transaction and audit happen on the server.
     */
    call<T = unknown>(resource: string, action: string, options?: CallOptions): Promise<T>;
    /**
     * Like `call` but resolves the raw `Response` for binary results (`Download`, `DownloadStream`, e.g.
     * `content_get`). Rejects with `ServerFailure` when the response is not 2xx.
     */
    request(resource: string, action: string, options?: CallOptions): Promise<Response>;
    /**
     * Field metadata and initial values of an action form: the `__form` pseudo-action (`values.operation`), with the
     * actor's field ACL applied. `id` selects the target record (update forms); `signal` aborts the request.
     */
    form(resource: string, operation: string, id?: string | null, options?: SignalOptions): Promise<FormDescription>;
    /**
     * Same-origin GET URL of a field-free `get: true` action (`content_stream`, `thumbnail_get`, project media
     * actions) for `<img>`, `<video>`, `<audio>` sources. `version` only keys the browser cache. Wraps `actionUrl`.
     */
    url(resource: string, action: string, id: string, version?: string): string;
}
/**
 * How a form shows its fields' sections (docs/workspaces.md#form-sections): framed panels sized to their content
 * ("panels", the default), or accordion sections that share a fixed height, one open at a time ("accordion") or
 * several ("accordion-multiple").
 */
export type FormSections = "panels" | "accordion" | "accordion-multiple";
/** Answer of `Server.form`. */
export interface FormDescription {
    fields: FieldMetadata[];
    values: Record<string, unknown>;
    /** The action's section presentation when it is not "panels" (PHP `Action::$formSections`). */
    formSections?: FormSections;
    /** Accordion sections edge to edge of the form, without frame and margin (PHP `Action::$flushSections`). */
    flushSections?: boolean;
}
/** Severity of a dialog or toast; meaning never depends on colour alone. Same values as `DialogSeverity`. */
export type Severity = "neutral" | "warning" | "danger";
/** Options of `Ui.dialog` (wraps `MessageDialog.showDialog`, the same `DialogOptions`). */
export interface DialogOptions {
    /** Plain text; never HTML. */
    message: string;
    title?: string;
    severity?: Severity;
    /** `acknowledge`: one OK button (default). `confirm`: Confirm + Cancel. */
    mode?: "acknowledge" | "confirm";
    okLabel?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    /** Confirm mode only; a danger confirmation always starts on Cancel. */
    initialFocus?: "confirm" | "cancel";
    /** Acknowledge mode only: a value to copy (a one-time secret), selected in a read-only field with a Copy button. */
    copyValue?: string;
}
/** Options of `Ui.choice` (wraps `MessageDialog.requestChoice`). Cancel is always added and resolves `null`. */
export interface ChoiceOptions {
    message: string;
    title?: string;
    severity?: Severity;
    cancelLabel?: string;
    choices: {
        value: string;
        label: string;
    }[];
}
/** Options of `Ui.window`. */
export interface WindowOptions {
    /** Height of this window's header in CSS pixels. Defaults to the shared header row height. */
    headerHeight?: number;
    /** Plain-text title (escaped by the framework). */
    title: string;
    /**
     * How a title wider than the header is shortened, always on one line, never over the close button: `"end"` (default,
     * Suite's own trailing `…`) or `"start"`: a leading `…`, so the end of a path-like title stays visible
     * (`… / Karakter / Alapprompt`). Either way the window's accessible name is the full title; with `"start"` or a
     * `titlePrefix` a shortened header shows the full title as its tooltip. Another value throws `TypeError`.
     */
    titleOverflow?: "end" | "start";
    /**
     * Plain text shown before `title` that is never shortened (`Elem szerkesztése:`); only the title after it is.
     * `setTitle` keeps it. The accessible name and tooltip are `<titlePrefix> <title>`. A non-string throws `TypeError`.
     */
    titlePrefix?: string;
    /** Initial size; clamped to the viewport minus 24 px. Below 768 px the window is full screen. */
    width?: number;
    height?: number;
    /**
     * Fits the height to the rendered form actions or content (`fitWindow`) after each `attach` of a Form or an element.
     * A Layout or a component keeps the requested size (a `RecordForm` fits the window once its fields show). Default true;
     * with `false` (and below 768 px, where the window is full screen) the window keeps its size, `fit()` included.
     */
    fit?: boolean;
    /**
     * The largest fitted height in px (FB-0177): default the application's `windowMaxHeight` (PHP
     * `ApplicationDefinition::$windowMaxHeight`, JSON `application.window_max_height`, FB-0225), else 800; always at most
     * the viewport minus 24 px; `Infinity` lets a fitted window grow to the viewport. A taller form scrolls between the fixed header and its action row, which sticks
     * to the window's lower edge. A number below 120 (or not a number) throws `TypeError`. The requested `height` of a
     * window that does not fit is not capped by it.
     */
    maxHeight?: number;
    /** Default true. Either way Escape closes the window while the focus is inside it (a modal one: Suite's own key). */
    modal?: boolean;
    resizable?: boolean;
    /**
     * Aborting it closes the window (pass `host.signal` so the window closes with its view). Without it a window stays
     * open across view navigation, Back/Forward and record windows, keeping its content, until its close button, Escape,
     * `close()`, sign-out or a tenant switch (docs/toolkit.md#long-lived-windows).
     */
    signal?: AbortSignal;
    /**
     * Adds a maximize/restore button before the close button (`Ablak maximalizálása` / `Ablak visszaállítása`; a
     * header double-click toggles too). From 768 px a maximized window leaves 12 px on each side inside the viewport
     * (modal) or the workspace between the menu row and lower bar (non-modal). Default false.
     */
    maximizable?: boolean;
    /**
     * Remembers the window's size, position and maximized state per user and page path under this id (like `Tabs` `id`,
     * `[a-z][a-z0-9_.-]*`): the next window with the id opens as it was left, clamped to the viewport. Phones (full screen)
     * neither read nor write it. Without it the window opens at `width`/`height`, centred. An invalid id throws `TypeError`.
     */
    id?: string;
    /**
     * Default true. `false`: no close button, and neither Escape nor a header gesture closes the window; only `close()`
     * and `signal` do (a window that must stay while an operation runs). A non-boolean throws `TypeError`.
     */
    closable?: boolean;
}
/**
 * A framework document window (`blade-content-window`: a themed header, a close button named `Ablak bezárása`, Escape
 * closes it while the focus is inside it, also a non-modal one). The window
 * adds no inset: a Layout or a component fills it edge to edge, a Form or an element brings its own padding.
 * Owned by its creator; `close()` or the close button destroys the window and its attached content.
 */
export interface AppWindow {
    /** The underlying Suite Window, for options this interface does not cover. */
    readonly window: Suite.Window;
    /** Aborted when the window closes; pass it to calls and subscriptions made for the window's content. */
    readonly signal: AbortSignal;
    /** Attaches a Suite widget (Layout, Form, …) or an element as the window body (replaces the previous one). */
    attach(content: Mountable): void;
    /** Replaces the title (after `titlePrefix`, shortened as `titleOverflow` says) and the window's accessible name. */
    setTitle(text: string): void;
    /**
     * Remeasures the content height (see `WindowOptions.fit`); nothing for a window that does not fit (`fit: false`, a
     * full-screen window below 768 px), which keeps its size also when its content (a `RecordForm`) asks to fit.
     */
    fit(): Promise<void>;
    /** Closes and destroys the window; idempotent. */
    close(): void;
    /** Maximized (`maximizable` windows only; a phone's full-screen window is not maximized). */
    readonly maximized: boolean;
    /** Maximizes (`true`) or restores (`false`) a `maximizable` window; nothing for another window or below 768 px. */
    maximize(maximized: boolean): void;
}
/** Dialogs, toasts, windows and cell content (over `MessageDialog.ts`, Suite `message` and `WindowSizing.ts`). */
export interface Ui {
    /** The application's shared header row height in CSS pixels, for Layout cells. */
    readonly headerRowHeight: number;
    /** Modal alert/confirm; resolves `true` for OK/Confirm, `false` for Cancel/Escape. */
    dialog(options: DialogOptions): Promise<boolean>;
    /** Multiple-choice dialog; resolves the chosen value or `null`. */
    choice(options: ChoiceOptions): Promise<string | null>;
    /** Non-blocking gritter for a successful field-free command (the "no redundant dialogs" rule). Plain text. */
    toast(text: string, severity?: Severity): void;
    /** Opens a framework document window. */
    window(options: WindowOptions): AppWindow;
    /**
     * Puts content into any Suite Layout cell, a project's own `app.dhx.Layout` included (the Layout recipe's
     * `type: "none"` box). A plain element fills the cell edge to edge (a full-size slot without padding or border; the
     * element sets its own height, for example `height: 100%`) and keeps its node, listeners and focus when Suite
     * redraws or resizes the cell; aborting `signal` (the build's, which also destroys the Layout) removes it. A Suite
     * widget or a component is attached or mounted there as by `PageLayout.attach` and stays its owner's to destroy. A
     * cell holds either attached content or mounted components. A missing signal or a target that is not a cell throws
     * `TypeError`; an aborted signal attaches nothing.
     */
    attach(target: LayoutCell, content: Mountable, options: {
        signal: AbortSignal;
    }): void;
    /**
     * The framework's loading, empty and failure state (docs/toolkit.md#content-state) over a project's own content
     * area: a Suite Layout cell or an element (a player's screen, a canvas box; an element without its own positioning
     * becomes `position: relative`). One `role="status"` element lies over the content, exactly as over a list or a
     * region: `busy(true)` sets `aria-busy` on the content at once and shows the spinner after 300 ms; `text` shows a
     * centred picture and the text on a blank surface (`null` hides it). A missing signal or another target throws
     * `TypeError`; aborting the signal (or `destroy()`) removes it. A project never draws such a state itself.
     */
    status(target: LayoutCell | HTMLElement, options: {
        signal: AbortSignal;
    }): ContentState;
    /**
     * Binds a popup menu to `anchor`, a button the project placed anywhere (a header, a composer, a title row): the APG
     * menu button over a Suite `ContextMenu` (docs/toolkit.md#popup-menu). The anchor gets `aria-haspopup="menu"` and
     * `aria-expanded`; a click, Enter, Space or ArrowDown opens the menu on its checked entry (else the first), ArrowUp
     * on the last. The arrows and Home/End move, Escape closes it and returns the focus to the anchor (also inside a
     * modal window, which stays open), Tab closes it and moves on from the anchor, a click outside closes it. A pick
     * closes it, returns the focus and reports `select {id}`. It stays at the anchor (below, above when there is more
     * room), within the viewport, and scrolls beyond about 12 entries. A malformed anchor, option or item throws
     * `TypeError` (for an `items` function: at `open`). `destroy()` (or `signal`) closes it and restores the anchor.
     */
    menu(anchor: HTMLElement, options: PopupMenuOptions): PopupMenu;
    /**
     * A blocking progress dialog for one running operation (docs/dialogs.md#progress): modal, without a close button,
     * Escape or backdrop close, and while it is open a tab close asks the browser's leave confirmation. It closes with
     * `close()` or `signal`, never by the user; its optional `stop` command only asks the caller to stop (`on("stop")`).
     * A malformed option throws `TypeError`.
     */
    progress(options: ProgressOptions): ProgressDialog;
    /**
     * Writes plain text to the clipboard and reports it with a toast (`Másolva.`, or a danger toast when the browser
     * refuses); resolves whether it was copied. `label` names what was copied (`{label} másolva.`).
     */
    copy(text: string, options?: {
        label?: string;
    }): Promise<boolean>;
    /**
     * Binds the composer keys to a project's own text field: Ctrl+Enter (Cmd+Enter on macOS) runs `submit`, Escape runs
     * `cancel` when given, and the element gets `aria-keyshortcuts`. Framework forms already submit a textarea this way.
     * Released with `signal`; a missing signal or a non-element throws `TypeError`.
     */
    submitKeys(element: HTMLElement, options: SubmitKeysOptions): void;
}
/** Options of `Ui.submitKeys`. */
export interface SubmitKeysOptions extends SignalOptions {
    signal: AbortSignal;
    submit(): void;
    cancel?(): void;
}
/** One step of `Steps` and of a progress dialog: an id (`[a-z][a-z0-9_-]*`, unique) and a plain-text label. */
export interface StepDefinition {
    id: string;
    /** 1–80 characters. */
    label: string;
}
/** A step's state: before (`pending`), running (`current`, at most one), finished (`done`) or stopped (`failed`). */
export type StepState = "pending" | "current" | "done" | "failed";
/** Options of `Ui.progress`. */
export interface ProgressOptions {
    /** Plain text. */
    title: string;
    /** Plain text: what is running. */
    message: string;
    /** The phases (`Steps`), the first one current; without them the dialog shows its message only. */
    steps?: StepDefinition[];
    /** A determinate start value 0–100; default indeterminate. */
    percent?: number;
    /** Aborting it closes the dialog. */
    signal?: AbortSignal;
    /** A command under the bar and the steps that asks the caller to stop the operation; default none. */
    stop?: ProgressStop;
}
/** The stop command of a progress dialog. Plain text. */
export interface ProgressStop {
    label: string;
    /** One icon class pair (`bi bi-<name>`) before the label. */
    icon?: string;
    /** Asked first with the standard confirmation dialog (warning, stacked over the progress dialog). */
    confirm?: {
        title: string;
        message: string;
        confirmLabel: string;
    };
}
/** Events of a progress dialog (`ProgressDialog.on`). */
export interface ProgressDialogEvents {
    /** The user activated the stop command (and confirmed it); the command is disabled, the dialog stays open. */
    stop: Record<string, never>;
}
/** Handle of `Ui.progress`, owned by the caller (usually closed in a `finally`). */
export interface ProgressDialog {
    /** Aborted when the dialog closes. */
    readonly signal: AbortSignal;
    /** Replaces the message (announced politely). */
    message(text: string): void;
    /** 0–100 shows a determinate bar; `null` an indeterminate one. */
    percent(value: number | null): void;
    /** Makes a step current (earlier ones done, later ones pending), as `Steps.current`. */
    step(id: string): void;
    /** Sets one step's state, as `Steps.state` (a `failed` step, for example). */
    state(id: string, state: StepState): void;
    /**
     * Replaces the steps (1–20, as `Steps.steps`), also in a dialog opened without them, and refits the window. `current`
     * names the new current step; default the current one if the new list declares it, else the first.
     */
    steps(steps: StepDefinition[], current?: string): void;
    /**
     * Shows or hides the stop command and refits the window; hiding it moves the focus from it into the dialog. After a
     * `stop` the command stays disabled. A dialog without `stop` throws `Error`.
     */
    stoppable(on: boolean): void;
    /** Subscribes to an event (`TypeError` for an unknown one or a non-function); released when the dialog closes. */
    on<K extends keyof ProgressDialogEvents>(event: K, handler: (payload: ProgressDialogEvents[K]) => void, options?: SignalOptions): () => void;
    /** Closes the dialog and releases the leave confirmation; idempotent. */
    close(): void;
}
/** An entry of `app.ui.menu`. Labels and details are plain text (escaped). */
export interface PopupMenuEntry {
    type?: "entry";
    /** Reported by `select`; `[A-Za-z0-9_.:-]+`, unique in the menu. */
    id: string;
    label: string;
    /** Secondary text at the entry's right edge (a relative time, "default"); part of its accessible name. */
    detail?: string;
    /** Icon class (`bi bi-…`; legacy `dxi dxi-…` also works) of an entry that is not checkable. */
    icon?: string;
    /**
     * Makes the entry checkable (`menuitemradio`, `aria-checked`, a check mark in the icon's place): the checkable
     * entries of one group (or those outside any group) are one radio set. The project owns the state: it passes the
     * current choice at every opening.
     */
    checked?: boolean;
    /** Shown, skipped by the arrows, not selectable (`aria-disabled`). */
    disabled?: boolean;
}
/** Entries under a heading (`label`; spoken with the group's first entry). An empty group is left out. */
export interface PopupMenuGroup {
    type: "group";
    label?: string;
    items: PopupMenuEntry[];
}
export type PopupMenuItem = PopupMenuEntry | PopupMenuGroup | {
    type: "separator";
};
export interface PopupMenuOptions extends SignalOptions {
    /** The menu's accessible name. */
    label: string;
    /** At most 200 entries in all; a function is read at every opening (a history list, the current choice). */
    items: PopupMenuItem[] | (() => PopupMenuItem[]);
    /** The note of a menu without entries; default "Nincs választható elem." (localized). */
    empty?: string;
}
export interface PopupMenuEvents {
    select: {
        id: string;
    };
}
/** The handle of `app.ui.menu`. */
export interface PopupMenu {
    readonly opened: boolean;
    /** Opens the menu (reading an `items` function again) with the focus on the checked, the first or the last entry. */
    open(focus?: "checked" | "first" | "last"): void;
    /** Closes it and returns the focus to the anchor; nothing when closed. */
    close(): void;
    on<K extends keyof PopupMenuEvents>(event: K, handler: (payload: PopupMenuEvents[K]) => void, options?: SignalOptions): () => void;
    /** Closes it, removes its listeners and restores the anchor's ARIA attributes; idempotent. */
    destroy(): void;
}
/** Browser part of a server `UploadPolicy` (`UploadPolicy::metadata()`); never contains server paths. */
export interface UploadPolicy {
    extensions: string[];
    maxSizeBytes: number;
    maxFiles: number;
    chunkBytes: number;
    folders: boolean;
    maxDepth: number;
    duplicatePolicy: "ask" | "overwrite" | "rename" | "skip" | "reject";
}
/** Per-file outcome of an upload target action (the file manager's `upload` shape). */
export interface UploadResult {
    succeeded: {
        id: string;
        name: string;
        parent?: string;
        item?: Record<string, unknown>;
    }[];
    skipped: {
        name: string;
    }[];
    failed: {
        name: string;
        code?: string;
        error: string;
    }[];
}
/** Read-only description of one queued file in `upload:*` events. */
export interface UploadFileInfo {
    id: string;
    name: string;
    size: number;
    type: string;
    relativePath: string;
    resource: string;
    action: string;
    target: string | null;
}
/**
 * Options of `Uploads.open` (the same shape as `UploadOpenOptions` in `Uploader.ts`). The policy is the target
 * action's `ActionMetadata.upload` (list views) or a files view's `FilesKindOptions.upload.policy`.
 */
export interface UploadOpenOptions {
    /** ACL resource and registered action that receives the files (an action with an `upload` policy). */
    resource: string;
    action: string;
    /** Target id passed to the action's resolver (for example a directory id). */
    target: string | null;
    /** Human-readable target shown in the window. */
    targetLabel: string;
    policy: UploadPolicy;
    /** Files to queue at once (for example from a drop on the caller's own surface). */
    files?: File[] | FileList;
    /** A drop's DataTransfer (folders included); pass it synchronously from the drop handler. */
    transfer?: DataTransfer;
    /** Queue supplied files without opening or focusing the window; `reopen()` shows their queue. */
    background?: boolean;
    /** Called once per batch when every file of it has settled. */
    onUploaded?: (result: UploadResult) => void;
}
/**
 * The shared uploader (`uploads` singleton of `Uploader.ts`: chunked, resumable `__upload` transfers, conflict
 * dialog, lower-bar indicator), the same one the file manager, list upload commands and `file` fields use (P3 C-2).
 * Progress is reported through `Application.events` (`upload:*`), for every upload of the page.
 */
export interface Uploads {
    /**
     * Shows the upload window for a target (unless `background`); files queued for other targets stay. `files`/`transfer`
     * queue at once (no second confirmation). Throws `TypeError` for a malformed option (no window opens); the server
     * checks every file against the action's policy, ACL and handler as for any upload.
     */
    open(options: UploadOpenOptions): void;
    /** Reopens the window with its current queue; does nothing before the first `open` of the page. */
    reopen(): void;
}
/** Translations (wraps `I18n.ts` `t`/`locale` and the bootstrap `i18n` block). */
export interface I18n {
    /**
     * Message for `key` in the page's locale, `{name}` placeholders replaced from `params`; the key itself when no
     * catalog has it. The catalog is the server-merged one (framework < project per locale, default locale as
     * fallback; `Blade\I18n\Translator::configure`). Plain text: escape it before inserting it as HTML.
     */
    t(key: string, params?: Record<string, unknown>): string;
    /** Active locale code (`hu`, `en`, `de`, `xx-YY`). A language switch reloads the page. */
    locale(): string;
    /** Site languages: code → native name. */
    languages(): Readonly<Record<string, string>>;
}
/** Appearance state (over AdminShell's `setTheme` handling and `data-blade-skin`). */
export interface Theme {
    /** The applied DHTMLX base theme: `blade`, `light` or `dark` (also under Blade Night; `data-blade-theme` names the factory theme). */
    current(): string;
    /** The applied application skin id (`data-blade-skin`), or `null` with a factory theme. */
    skin(): string | null;
    /** Called after every theme or skin change; returns the unsubscribe function. With `signal`, unsubscribes when it aborts. */
    onChange(listener: (theme: string, skin: string | null) => void, options?: SignalOptions): () => void;
}
/**
 * Preference store of one scope, separated by application path, user and scope. For a signed-in user of an application
 * with a workspace it follows the account (docs/user-preferences-plan.md): reads stay synchronous, a write is saved in
 * the background and a failed save is retried while the page is open, without an error (for one entry the last write wins). Otherwise it is browser-local under the versioned
 * `blade-ui:1:` localStorage prefix. Values are JSON; browser storage failures (private mode, quota) are swallowed.
 */
export interface PreferenceStore {
    get<T = unknown>(key: string): T | undefined;
    set(key: string, value: unknown): void;
    remove(key: string): void;
}
/** Preferences of the signed-in user: presentation only, never form values, secrets or permission data. */
export interface Preferences {
    /** A named store; use a project prefix (`demo.player`). List views keep their own keys by view id. */
    scope(name: string): PreferenceStore;
}
/** One list row as the list protocol and live updates deliver it (`Realtime.ts` `Row`). */
export interface Row {
    id: string;
    revision?: string;
    /** Record actions offered for this row. */
    _actions?: string[];
    /** Fields editable in the grid for this row. */
    _editable?: string[];
    _position?: Record<string, unknown>;
    [field: string]: unknown;
}
/** A list window (`Realtime.ts` `Snapshot`, list protocol response). */
export interface Snapshot {
    items: Row[];
    previous: string | null;
    next: string | null;
    version?: string;
    total?: number;
    matched?: number;
    /** A provider list's view-level notice (docs/workspaces.md#provider-lists), shown above the list's rows. */
    notice?: {
        text: string;
        tone: "info" | "warning" | "danger";
    };
}
/** Query of a registered `list` action (docs/workspaces.md, list protocol). */
export interface ListQuery {
    mode?: "dynamic";
    /** At most 200 per request; live subscriptions at most 600. */
    limit?: number;
    filters?: Record<string, string>;
    sort?: {
        field: string;
        direction: "asc" | "desc";
    };
    cursor?: string | null;
    /** Server search over the view's `search` fields (at most 100 characters). */
    search?: string;
}
/** Callbacks of a live subscription (the `update`/`state`/`denied` callbacks of `Realtime`). */
export interface LiveHandlers {
    /** Changed rows of the subscribed window. Never called while the page is hidden. */
    update(snapshot: Snapshot): void;
    /** Connection state text for the user (empty when healthy). */
    state?(text: string): void;
    /**
     * This subscription was refused (403/404/400); the channel stays open, loaded rows stay. A 429 (too many
     * subscriptions) only stops its live updates and does not call it.
     */
    denied?(): void;
}
/** Handle of one subscription; owned by the caller, ended by `destroy()` or by the given signal. */
export interface LiveSubscription {
    /** Replaces the query (a new first window; frames of the old query are dropped). */
    subscribe(query: ListQuery): void;
    destroy(): void;
}
/** Live data on the tab's one channel (over `LiveChannel`/`Realtime`, protocol 2). */
export interface Live {
    /**
     * Subscribes to `resource`'s `list` window; the server re-authorizes on every read. Ends with `destroy()` or when
     * `options.signal` aborts (pass `{ signal: host.signal }` so a closed view never leaks a subscription).
     */
    subscribe(resource: string, query: ListQuery, handlers: LiveHandlers, options?: SignalOptions): LiveSubscription;
    /**
     * Watches one record: `resource`'s `get` action for `id` (`"self"` for a singleton's), read again on the channel's
     * schedule and re-authorized on every read; `update` receives the record whenever its answer changes (the first
     * answer included). Ends with `destroy()` or `options.signal` (docs/toolkit.md#record-watch).
     */
    watch(resource: string, id: string, handlers: RecordLiveHandlers, options?: SignalOptions): {
        destroy(): void;
    };
}
/** Handlers of `Live.watch`. */
export interface RecordLiveHandlers {
    /** The record's current answer. Never called while the page is hidden. */
    update(record: Row): void;
    /** Connection state text for the user (empty when healthy). */
    state?(text: string): void;
    /** The watch was refused (403/404/400/429); the channel stays open. */
    denied?(): void;
}
/** The page's width breakpoint (`Application.viewport`, docs/toolkit.md#viewport). */
export interface Viewport {
    /** Below 768 px (`(max-width: 767px)`): phone layout. Changes are reported as `viewport:change`. */
    readonly narrow: boolean;
}
/**
 * Framework events. Projects add their own names (with a project prefix and a dot, e.g. `demo.scene-loaded`) by
 * module augmentation of this interface: `declare module "@61ade/admin" { interface AppEvents { … } }`.
 */
export interface AppEvents {
    "upload:queued": {
        file: UploadFileInfo;
    };
    "upload:started": {
        file: UploadFileInfo;
    };
    "upload:progress": {
        file: UploadFileInfo;
        received: number;
        size: number;
    };
    "upload:conflict": {
        file: UploadFileInfo;
        conflicts: unknown[];
    };
    "upload:file-done": {
        file: UploadFileInfo;
        result: UploadResult;
    };
    "upload:file-failed": {
        file: UploadFileInfo;
        code: string;
        message: string;
    };
    "upload:complete": UploadResult;
    "upload:cancelled": {
        file: UploadFileInfo;
    };
    /** A view was mounted in the workspace or a window. */
    "view:opened": {
        id: string;
        record?: string;
        open: ViewOpenMode;
    };
    /** A view was destroyed. */
    "view:closed": {
        id: string;
        record?: string;
    };
    /** A module failed to load or initialize (`reason` `load`, `init` or `timeout`). */
    "module:error": {
        module: string;
        reason: "load" | "init" | "timeout";
        error: unknown;
    };
    /** A sandboxed frame reported an error or timed out. */
    "sandbox:error": {
        message: string;
        code: SandboxErrorCode;
    };
    /** The viewport crossed 768 px (`Application.viewport`). */
    "viewport:change": {
        narrow: boolean;
    };
    /** A job action of this page started its job (`Jobs.start`, also a list's job action). */
    "job:started": {
        job: JobReference;
    };
    /** A followed job's status changed (stage, progress, log, state). */
    "job:progress": {
        status: JobStatus;
    };
    /** A followed job finished: `done`, `failed` or `cancelled`. */
    "job:done": {
        status: JobStatus;
    };
}
/** A job of a job action: its id, and the action that started it. */
export interface JobReference {
    id: string;
    resource: string;
    action: string;
}
/** `queued`, `running`, then `done`, `failed` or `cancelled`. */
export type JobState = "queued" | "running" | "done" | "failed" | "cancelled";
export interface JobLogLine {
    at: string;
    level: "info" | "warning" | "error";
    text: string;
}
/** A job's status as `__job` answers it (docs/toolkit.md#jobs); times are ISO 8601 UTC. */
export interface JobStatus extends JobReference {
    state: JobState;
    title?: string;
    stage?: string;
    /** 0–100; absent or null while indeterminate. */
    percent?: number | null;
    step?: {
        index: number;
        count: number;
    };
    /** The log lines read so far (a status read with `after` holds only the newer ones). */
    log: JobLogLine[];
    /** The index after the last line (the `after` of the next read). */
    logNext: number;
    created?: string;
    started?: string;
    heartbeat?: string;
    finished?: string;
    /** The body's answer, such as `{reveal: {label, value, note?}}`. */
    result?: Record<string, unknown>;
    error?: string;
    /** Whether `Jobs.cancel` can still stop it. */
    cancel: boolean;
    /** Seconds without news after which the job window warns (`Action::$heartbeat`). */
    heartbeatAfter: number;
}
export interface JobStartOptions {
    /** The target record (the action's resolver), null for none. */
    id?: string | null;
    values?: Record<string, unknown>;
    /** Aborts the start request only; a started job runs on. */
    signal?: AbortSignal;
    /** The job window's title (default `Feladat`). */
    title?: string;
    /** Default true: the framework job window opens; false follows the job without it (events, leave guard). */
    window?: boolean;
}
/**
 * `app.jobs` (docs/toolkit.md#jobs). `start` sends the action with a fresh token, finds the job by that token when the
 * answer is lost (a network failure), reports `job:started` and opens the job window. The page then follows the job
 * once (polling backs off while nothing changes and pauses while the page is hidden) and asks before the page is left
 * while it runs. After a reload the shell reopens the user's running jobs. Each read is an ACL-checked `__job` call.
 */
export interface Jobs {
    start(resource: string, action: string, options?: JobStartOptions): Promise<JobReference>;
    /** The framework job window of $job (one per job and page). */
    open(job: JobReference, options?: {
        title?: string;
    }): AppWindow;
    /** One status read, with the log from line $after. */
    status(job: JobReference, after?: number): Promise<JobStatus>;
    /** Asks the job to stop; false when it cannot. */
    cancel(job: JobReference): Promise<boolean>;
    /** The user's queued and running jobs. */
    running(): Promise<JobReference[]>;
}
export interface JobViewOptions extends ComponentOptions {
    job: JobReference;
    /** The progress bar's accessible name (default `Feladat`). */
    title?: string;
    /** Default true: the page asks before it is left while the job runs. */
    guard?: boolean;
}
export interface JobViewEvents {
    progress: {
        status: JobStatus;
    };
    done: {
        status: JobStatus;
    };
}
/** The job window's content as a component (`components.JobView`), for a page that shows a job in its own region. */
export interface JobView extends Component<JobViewEvents> {
    /** The last status read, undefined before the first. */
    readonly status?: JobStatus;
    /** Asks the job to stop (`Megszakítás`); false when it cannot. */
    cancel(): Promise<boolean>;
}
/**
 * Page-wide typed bus (it also carries the uploader's events). Handlers run synchronously in
 * registration order; a throwing handler is logged and does not stop the others.
 */
export interface EventBus {
    /** Subscribes; returns the unsubscribe function. With `options.signal`, unsubscribes when it aborts. */
    on<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void, options?: SignalOptions): () => void;
    off<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void): void;
    /**
     * Emits a project event. Framework names (with a `:`) are emitted by 61ade only; emitting one throws.
     */
    emit<K extends keyof AppEvents>(event: K, payload: AppEvents[K]): void;
}
/** The effective identity from the bootstrap, with `authenticated: false` for public access. */
export interface Identity {
    readonly id: string;
    readonly displayName: string;
    /** False when the application uses its configured public account without sign-in. */
    readonly authenticated: boolean;
    /** Active tenant id with tenancy, otherwise `null`. */
    readonly tenant: string | null;
}
/** Options of `Registry.register`. */
export interface RegisterOptions {
    /** Allows replacing an existing entry (including a built-in one). Without it a duplicate name throws. */
    replace?: boolean;
}
/**
 * Name → entry map (`src/app/registries.ts`). Names are `[a-z][a-z0-9_.-]*`; built-in names have
 * no dot, project names must contain one (`<project>.<name>`), so a later built-in never collides with a project
 * entry. Registration happens normally in a module's initialization, before the first view opens; a later
 * registration affects only views mounted afterwards.
 */
export interface Registry<T> {
    /** Adds `entry`. Throws `Error` for a taken name (a built-in one too) without `replace: true`, else `TypeError` for an invalid name or a new name without a dot. */
    register(name: string, entry: T, options?: RegisterOptions): void;
    get(name: string): T | undefined;
    has(name: string): boolean;
    /** Registered names, in registration order. */
    names(): string[];
}
/** Where a view opens: the workspace (a menu page with an address) or a framework document window. */
export type ViewOpenMode = "page" | "window";
/** Built-in view kinds, registered by 61ade through the same registry (dogfooding, `src/app/builtins.ts`). */
export type BuiltinKind = "list" | "files" | "diagram" | "calendar";
/**
 * A view kind: creates the content of one view instance. Built-ins wrap `Workspace` (list), `FileManager`,
 * `DiagramEditor` and `Calendar`; `AdminShell.openView` then dispatches only through the registry.
 */
export interface ViewKind<Options = unknown> {
    /**
     * Mounts the view into `host`. Called once per opening; may be async (the host shows nothing until it resolves).
     * If the host's signal aborts before it resolves, the returned instance is destroyed at once. A throw or rejection
     * shows the shared error dialog and leaves an empty workspace (or closes the window).
     */
    create(host: ViewHost, view: ViewDefinition<Options>): ViewInstance | Promise<ViewInstance>;
}
/** What the shell gives a view instance. */
export interface ViewHost {
    readonly app: Application;
    /** Aborted when the view closes (navigation, window close, sign-out). Tie every call and listener to it. */
    readonly signal: AbortSignal;
    /** `page` (workspace) or `window`. */
    readonly open: ViewOpenMode;
    /** For a record view: the record resolved by the server through `record`'s `get` action (ACL, field ACL, tenant). */
    readonly record?: {
        resource: string;
        id: string;
        row: Row;
    };
    /** Filter presets of the navigation (`filter.<field>=<value>`), applied once. */
    readonly filters: Readonly<Record<string, string>>;
    /** Sets the content (replaces a previous one). A Suite widget is attached to the workspace cell or window body. */
    attach(content: Mountable): void;
    /** Changes the visible title (window header; the menu entry keeps the declared title). */
    setTitle(text: string): void;
    /**
     * A page view: replaces what the shell's location bar shows after the menu path and a record view's parent records
     * (by default the record's title of a record view) with `segments`, the last one the current place
     * (docs/shell.md#location-bar). Call it again whenever
     * the selection inside the page changes; only the bar is redrawn. Labels are plain text. A view in a window, and a
     * call after the view closed, change nothing. At most 16 segments; an invalid segment throws `TypeError`.
     * `{from: "root"}` (FB-0226): `segments` are the whole bar instead, without the menu path and the parent records, so
     * a page can show a path of its own; the first segment takes the view's icon unless it has one. The menu marker is
     * unchanged. An empty `segments` array leaves the bar empty (FB-0236): the line stays, without levels, and the
     * document title is the application title, until the page calls again; `setLocation([])` without `from: "root"`
     * returns to the automatic path (the menu path and the parent records, without a record view's title).
     * Default `"page"`. `back` is an optional action for the enabled location bar's Back button. Each call replaces
     * the previous action. When omitted, the button uses the view's configured Back target or the tab's in-app history.
     */
    setLocation(segments: LocationSegment[], options?: {
        from?: "page" | "root";
        back?: () => void;
    }): void;
    /**
     * Binds one page-owned `select.<key>` fragment parameter. Restore runs immediately, on traversal and
     * after an in-place record switch. Null means no supplied value. Return the accepted value (including
     * a default or a guarded fallback) to replace the current address. Observe the signal before applying
     * async results. Call the returned writer after a deliberate change to push, or pass {replace:true}.
     * A component signal releases the key for a replacement component. Page hosts only.
     */
    selection(key: string, restore: (value: string | null, signal: AbortSignal) => string | null | Promise<string | null>, options?: {
        signal?: AbortSignal;
    }): (value: string | null, options?: {
        replace?: boolean;
    }) => void;
    /** Closes this view: a window closes; a page returns to the empty workspace. */
    close(): void;
}
/**
 * One level of the location bar (`ViewHost.setLocation`). `label` is plain text (1–200 characters), `icon` icon classes
 * (`bi bi-…`). An earlier segment with `target` is a link that opens that view (or that record of a record view) like
 * `app.navigate`, a list view with `filters` (field → value, at most 20, applied once like `filter.<field>=` in the
 * address; ignored for a record view); one with `onSelect` is a button for a place inside the page (a parent level of its own tree or
 * list); one with neither, or a `target` the actor is not offered, is plain text. The last segment is the current
 * place and never a link.
 */
export type LocationSegment = {
    label: string;
    icon?: string;
    target?: {
        view: string;
        record?: string | number;
        filters?: Record<string, string>;
    };
    onSelect?: never;
} | {
    label: string;
    icon?: string;
    onSelect: () => void;
    target?: never;
};
/** A mounted view; the shell calls `destroy()` exactly once. */
export interface ViewInstance {
    /** A page can switch to another record of the same view in place. The shell authorizes the
     * new row and updates host.record before calling. Update all record-bound controls and subscriptions. */
    setRecord?(record: NonNullable<ViewHost["record"]>): void;
    /** Releases widgets, windows, listeners and subscriptions not already tied to `host.signal`. */
    destroy(): void;
    /**
     * `true` while the view holds input a reload would discard: the live channel never reloads the page over it and an
     * ended session shows its modal first. The built-in kinds report their component's `editing()`.
     */
    editing?(): boolean;
    /** Reloads the content (a parent's preview after its window closed). */
    refresh?(): void;
}
/**
 * One view as the server sends it (bootstrap `views`). The shared
 * keys stay at the top level; every kind-specific key moves verbatim into `options` (see `ListKindOptions`,
 * `FilesKindOptions`, `DiagramKindOptions`, `CalendarKindOptions`). All texts are already translated by the server.
 */
export interface ViewDefinition<Options = unknown> {
    /** Unique per application (`[a-z][a-z0-9_.-]*`); defaults to the resource for the built-in builders. */
    id: string;
    /** Registered kind name (`BuiltinKind` or a dotted project kind). */
    kind: string;
    title: string;
    /** ACL resource whose actions the view uses; absent for a view without actions. */
    resource?: string;
    /** Resource of the record a record view opens for (its `get` resolves the row); absent for other views. */
    record?: string;
    /**
     * A record view's field of `record` whose value in the resolved row names the record in the location bar (PHP
     * `recordTitle`, JSON `views.<id>.record_title`); absent, or an empty value: the view's title.
     */
    recordTitle?: string;
    /**
     * A record view's parent (PHP `parent`, JSON `views.<id>.parent`): `field` of `record` holds the id of a record of the
     * record view `view`. The location bar shows the parent records (resolved through `get`, recursively, at most 4)
     * before this record, from the menu path of the topmost one resolved (none: this view's own), which also carries the
     * menu marker (docs/shell.md#location-bar). Absent: no parent.
     */
    parent?: {
        field: string;
        view: string;
    };
    /**
     * `false`: the page shows no location bar (PHP `locationBar: false`, JSON `location_bar: false`), not even with
     * `ViewHost.setLocation` levels; the document title still follows them (docs/shell.md#location-bar-off). Absent: the
     * bar as usual.
     */
    locationBar?: false;
    /**
     * The page's location bar starts with a Back button (`true`) or has none (`false`), PHP `locationBack`, JSON
     * `location_back` (docs/shell.md#location-bar-back). Absent: the application's `locationBack` (default none).
     */
    locationBack?: boolean;
    /** View id opened by Back on this page, PHP `locationBackTarget`, JSON `location_back_target`. */
    locationBackTarget?: string;
    /**
     * The page's location levels carry their icons (`true`) or are text only (`false`), PHP `locationIcons`, JSON
     * `location_icons` (docs/shell.md#location-bar-icons). Absent: the application's `locationIcons` (default text only).
     */
    locationIcons?: boolean;
    /** Actions of `resource` offered to the actor, with their field metadata. */
    actions: ActionMetadata[];
    /** Kind configuration: browser-safe JSON only, never backend-only data. */
    options: Options;
    /** Menu group label; absent: a top-level entry. */
    group?: string | null;
    /** Optional translated submenu label within the view's menu group. */
    subgroup?: string;
    /** Icon classes of the menu entry (Bootstrap Icons `bi bi-…`; legacy Suite classes also work). */
    icon?: string | null;
    /** Below 768 px a notice replaces the view (`DesktopOnly`). */
    desktopOnly?: boolean;
    /** Default `page`. A record view never has a menu entry; it opens from activation, `navigate` or the URL. */
    open?: ViewOpenMode;
    /**
     * `false`: a list view offered without a menu entry or address of its own (PHP `menu: false`, JSON `view.menu`), to be
     * mounted as a scoped `ListView` in a project page; `#view=<id>` and `navigate` refuse it. Absent for other views.
     */
    menu?: false;
    /**
     * A list view's menu entry shows the number of its records matching `filters` for the actor as a badge in `tone`
     * (PHP `attention`, JSON `view.attention`), kept current by the live channel; absent for other views.
     */
    attention?: {
        filters: Record<string, string>;
        tone: "warning" | "danger" | "primary";
        /** The counted state in the entry's accessible name, translated, holding `{count}` (PHP/JSON `attention.label`); absent: `{count} függőben`. */
        label?: string;
    };
    /**
     * What the user sees and can do in the view (plain text, localized; blank lines separate paragraphs). Opened as a
     * page, the shell shows it automatically once per user and browser profile. The top row's `Útmutató` control
     * shows it again on request.
     */
    guide?: string;
}
/** The built-in kinds' definitions as a discriminated union. */
export type BuiltinViewDefinition = (ViewDefinition<ListKindOptions> & {
    kind: "list";
}) | (ViewDefinition<FilesKindOptions> & {
    kind: "files";
}) | (ViewDefinition<DiagramKindOptions> & {
    kind: "diagram";
}) | (ViewDefinition<CalendarKindOptions> & {
    kind: "calendar";
});
/** Built-in field storage types (`Blade\Feature\Field` allowlist). */
export type BuiltinFieldType = "text" | "password" | "number" | "select" | "multiselect" | "textarea" | "checkbox" | "date" | "file";
/** Client-side validation hints mirroring the server rules (docs/validation.md); the server stays authoritative. */
export interface ValidationRules {
    /** Configuration `min_length`. */
    minLength?: number;
    pattern?: {
        expression: string;
        flags?: string;
        message?: string;
    };
    /** Configuration `matches_field`. */
    matchesField?: string;
    /** Configuration `not_before_field` / `not_after_field`: a range end, not before / not after the other field's value. */
    notBeforeField?: string;
    notAfterField?: string;
    unique?: boolean;
}
/** Browser metadata of a `file` field (`Workspace::fieldMetadata`). The field value is the file id. */
export interface FileFieldConfig {
    resource: string;
    mount: string;
    /** The resolved folder of the field; `null` when it does not exist (no upload target). */
    folderId?: string | null;
    accept?: string[];
    policy?: UploadPolicy | null;
    /** The actor may upload into the field's folder. */
    canUpload?: boolean;
    /** The actor may browse the field's folder (`list` on the mount). */
    canChoose?: boolean;
}
/**
 * Browser metadata of a `file` field whose bytes the project stores itself (`file.upload`, FB-0167;
 * docs/workspaces.md#stored-file-field). The value is the upload's token until the save, then the project's file id.
 */
export interface StoredFileFieldConfig {
    /** The project's upload action (with an `UploadPolicy`); its handler stores the bytes and returns `{id: token}`. */
    upload: {
        resource: string;
        action: string;
    };
    /** The GET action streaming the file whose id is the value (the form's preview), or `null`. */
    get: {
        resource: string;
        action: string;
    } | null;
    accept: string[];
    policy: UploadPolicy | null;
    /** The actor is offered the upload action. */
    canUpload: boolean;
    /** The actor is offered the GET action. */
    canPreview: boolean;
    canChoose: false;
    /**
     * 2–20 (server `file.multiple`, FB-0181): the field holds that many files at most. Its value is the comma-joined list
     * of tokens and file ids, and the form shows an upload queue (the uploader's drop zone and list) instead of one preview.
     */
    multiple?: number;
}
/** One form field (`Field::metadata()`; `FormValidation.ts` `FieldDefinition`). */
export interface FieldMetadata {
    name: string;
    label: string;
    type: BuiltinFieldType;
    required: boolean;
    max: number;
    options: Record<string, string>;
    secret?: boolean;
    defaultValue?: string | null;
    validation?: ValidationRules;
    bulk?: boolean;
    /** A file manager reference (`FileFieldConfig`) or a file in the project's storage (`StoredFileFieldConfig`, `"upload" in file`). */
    file?: FileFieldConfig | StoredFileFieldConfig;
    /** Registered `fieldTypes` name rendering this field (server `Field` `editor`, JSON `editor`; a dotted name). */
    editor?: string;
    /**
     * Conditional field (server `Field` `visibleWhen`, JSON `visible_when`): forms show it, and the server validates it,
     * only while the field `field` of the record holds one of `in`; otherwise a save stores it empty.
     */
    visibleWhen?: {
        field: string;
        in: string[];
    };
    /**
     * Exclusive choice (server `Field` `clears`, JSON `clears`): a value of this field empties these fields of the record;
     * forms empty them at once, the server on every save that sends this field with a value.
     */
    clears?: string[];
    /**
     * Shown with its value, never input (`__form` only, FB-0171): a field of the action's `display` (server
     * `Action::$display`, `SqlResource` `createOnly`, JSON `storage.create_only`), or an input field the actor may read
     * but not write in this action. Rendered like the details form; a request that sends it is refused.
     */
    readOnly?: boolean;
    /**
     * The label of the form section holding the field (server `Field` `section`, JSON `section`, FB-0172), translated.
     * The fields with the same label form one framed section at the place of the first one, and one group of the cards
     * and details (FB-0177).
     */
    section?: string;
    /** `false`: the section is fixed (always open, a plain heading); absent: collapsible (server `sectionCollapsible`, JSON `section_collapsible`, FB-0177). */
    sectionCollapsible?: false;
    /**
     * The field is its section's whole content (server `Field` `sectionFill`, JSON `section_fill`, FB-0181): a textarea or
     * file field alone in its section, named by the section's header (its own label stays its accessible name) that
     * carries its required mark; in an accordion form the textarea is the open section's body and a file field's drop
     * area fills it.
     */
    sectionFill?: true;
    /**
     * Conditional section (server `Field` `sectionVisibleWhen`, JSON `section_visible_when`, FB-0240): every field of the
     * section carries the same condition. Forms show the whole section (header, frame, fields) only while the field
     * `field` holds one of `in`; meanwhile its fields are not validated and the server keeps their stored values.
     */
    sectionVisibleWhen?: {
        field: string;
        in: string[];
    };
    /**
     * The form row of the field (server `Field` `row`, JSON `row`, FB-0196): consecutive fields of one section with the
     * same key share one row of the action forms; the row stacks into one column where the form is narrower than its
     * shares need (`--blade-form-column-min` per share). Absent: the field takes the full width.
     */
    row?: string;
    /** The field's share of its row's width (server `rowWidth`, JSON `row_width`); absent: 1. */
    rowWidth?: 2 | 3;
    /**
     * A time-range filter (server `Field` `timeRange`, JSON `time_range`, FB-0296): the list filters the field by a
     * half-open UTC interval `<start>/<end>` (`YYYY-MM-DDTHH:MM:SS[.fff]Z` each, start ≤ value < end) instead of by its
     * text. No header filter or filter dialog input offers it; a project sets it through `ListView.setFilter`.
     */
    timeRange?: true;
}
/** Confirmation the server declares for an action (`Action::$confirm`). Plain text. */
export interface ActionConfirmation {
    message: string;
    title?: string;
    severity?: Severity;
    confirmLabel?: string;
    cancelLabel?: string;
}
/**
 * One offered action (list: `Workspace::views`; files/diagram/calendar: their kind metadata). Calendar actions
 * carry no `fields`; only list actions carry `submitLabel`.
 */
export interface ActionMetadata {
    name: string;
    label: string;
    write: boolean;
    submitLabel?: string;
    icon?: string | null;
    bulk?: boolean;
    /** Runs once for the collection, without a cursor, marked rows or target id. */
    collection?: boolean;
    /** Collection command offered only while this view's live attention count is positive. UI condition, never authorization. */
    enabledWhen?: "attention";
    /** Field-free GET action usable through `Server.url`. */
    get?: boolean;
    confirm?: ActionConfirmation | null;
    /** A delete that previews references before confirmation. */
    usages?: boolean;
    /** The action receives files through the shared uploader with this policy. */
    upload?: UploadPolicy;
    /** A long-running job action (`Action::$job`, docs/toolkit.md#jobs): start it with `Jobs.start`. */
    job?: {
        heartbeat: number;
    };
    fields?: FieldMetadata[];
}
/** Derived media column parts (`RecordPresentation.ts` `MediaPart`). */
export type MediaPart = "type" | "resolution" | "duration";
/** A theme tone of a select value (`ColumnMetadata.tones`). */
export type ValueTone = "primary" | "secondary" | "success" | "warning" | "danger";
/** The place of a long text outside the sections in cards and details (`ColumnMetadata.placement`). */
export type ColumnPlacement = "end" | "row" | "group";
/** One grid/card column (`components/list/types.ts` `ViewDefinition["columns"]`, merged with its field by the server). */
export interface ColumnMetadata {
    id: string;
    header: string;
    type?: string;
    /** Show the value tooltip when this column's text is clipped. Defaults to the table's `cellTooltips`. */
    tooltip?: boolean;
    /** Media column: the value is a file id of this registered media source resource. */
    media?: string;
    /** `icon`, `image` or a dotted `presentations` name (the server checks the name shape only). */
    presentation?: string;
    /** The field's `editor` (a `fieldTypes` name): its `display` renders the value unless a presentation does. */
    editor?: string;
    /** The field's section label (`FieldMetadata.section`): the singleton's details form and the card and details groups follow it. */
    section?: string;
    /** `false`: a fixed section (`FieldMetadata.sectionCollapsible`). */
    sectionCollapsible?: false;
    /** The field's form row and share (`FieldMetadata.row`, `rowWidth`): the singleton's details form follows them. */
    row?: string;
    rowWidth?: 2 | 3;
    /** A long text's lines in a card (field `column.cardLines`, JSON `card_lines`, FB-0177): 0 all of it; default 4. */
    cardLines?: number;
    /**
     * Where a long text (a `textarea` without its own display) outside every section stands in the cards, `Adatok` and
     * `RecordDetails` of a record with sections (field `column.placement`, FB-0225): `"end"` (default) below all groups
     * across the width; `"row"` at its declaration place among the groups across the width; `"group"` at that place as a
     * group of its own, one column wide like a section's group, titled by its label, without a label row. Without
     * sections the fields stay one list and it has no effect.
     */
    placement?: ColumnPlacement;
    /**
     * A media column's image width in px in the record details (`RecordDetails`, `Adatok`; field `column.detailsWidth`,
     * JSON `details_width`, 160–800, FB-0218): the height follows the file's aspect ratio, at most the group's width.
     * A section whose only shown field is a media field, with or without this width, shows its heading and the media
     * without a field label (FB-0223).
     */
    detailsWidth?: number;
    /**
     * Value tones of a select field (field `column.tones`, FB-0212): option key → theme tone. The value is drawn as a label
     * in that tone in cells, cards, tiles and details; its text stays visible.
     */
    tones?: Record<string, ValueTone>;
    /**
     * Static image column (`presentation: "image"`): page-relative directory of the image files (configuration also
     * accepts `image_base`; the server always sends `imageBase`).
     */
    imageBase?: string;
    /** Static image column: the row field holding the image's accessible name (configuration `alt_of` too). */
    altOf?: string;
    /** Derived media column: the media field whose `_media` it presents (configuration `media_of`); with `part`. */
    mediaOf?: string;
    part?: MediaPart;
    options?: Record<string, string>;
    width?: number;
    minWidth?: number;
    maxWidth?: number;
    editable?: boolean;
    secondary?: boolean;
    align?: "left" | "center" | "right";
}
/** A layout tree region (`ViewLayout::metadata()`). */
export interface LayoutRegion {
    id?: "filter" | "grid" | "form";
    header?: string;
    rows?: LayoutRegion[];
    cols?: LayoutRegion[];
    width?: number;
    height?: number;
    minWidth?: number;
    minHeight?: number;
    resizable?: boolean;
    collapsable?: boolean;
    collapsed?: boolean;
}
/** An activation target (docs/workspaces.md#activation); `view:<id>` opens that record view for the row (O5). */
export type ActivationTarget = "details" | "subview" | "page" | `view:${string}` | (string & {});
/**
 * What double-click and Enter run on a record: one target, or a per-row map keyed by the string value of `field`
 * (O5). `"*"` is the default entry; a value without an entry and without `"*"` keeps the default behaviour. The
 * server validates every target at definition time; a target the actor or row is not offered opens the details.
 */
export type Activation = ActivationTarget | {
    field: string;
    map: Record<string, ActivationTarget>;
};
/** The resolved sub-view of a list (`Workspace::views` sub-view resolution). */
export interface SubviewMetadata {
    resource: string;
    field: string;
    /** The same resource (a hierarchy): the parent toolbar acts on a selected child. */
    shared?: boolean;
    /** The child view (its id, title, actions and list options). */
    view?: ViewDefinition<ListKindOptions> & {
        kind: "list";
    };
    select?: boolean;
    /** The child has its own page (`embed: false`), the target of `activate: 'page'`. */
    page?: boolean;
}
/**
 * The resolved tree navigation of a list: a tree of the `view` list's records (roots: an empty `parent`, children
 * loaded on expansion) beside the list, which shows only the records whose `field` holds the selected node's id.
 */
export interface TreeMetadata {
    /** The node view (its id, title, actions and list options, with its hierarchy sub-view). */
    view: ViewDefinition<ListKindOptions> & {
        kind: "list";
    };
    field: string;
    /** The node view's parent field (its hierarchy). */
    parent: string;
    /** The node view's field naming a node. */
    label: string;
    /** `false` when the tree has no alternating rows (docs/toolkit.md#tree-presentation). */
    striped?: boolean;
    /** `false` when the tree has no connecting lines and +/- boxes. */
    lines?: boolean;
    /** Icon of every node without an `iconField` value (`Registry::tree` `icon`, JSON `tree.icon`; docs/toolkit.md#tree-icons). */
    icon?: string;
    /** The node view's icon column whose value is each node's icon (`Registry::tree` `iconField`, JSON `tree.icon_field`). */
    iconField?: string;
}
/** `options` of kind `list`: today's list-specific top-level keys of `components/list/types.ts` `ViewDefinition`, unchanged. */
export interface ListKindOptions {
    singleton: boolean;
    columns: ColumnMetadata[];
    detailFields?: ColumnMetadata[];
    filters: FieldMetadata[];
    sortable?: string[];
    /**
     * The first sort (`Registry::view`/`SqlResource::register` `sort`, JSON `view.sort`) until the user picks one, which
     * the list keeps; only while the actor may sort by `field`. Without it, `id` descending.
     */
    sort?: {
        field: string;
        direction: "asc" | "desc";
    };
    layout: {
        formMode: "overlay" | "panel";
        tree: LayoutRegion;
    };
    rowNumbers?: boolean;
    selection?: boolean;
    rowSelection?: boolean;
    rowHeight?: number;
    /** Show value tooltips for clipped table cell text (JSON `view.cell_tooltips`). Defaults to true. */
    cellTooltips?: boolean;
    tileMinWidth?: number;
    /**
     * The width/height of every tile's media slot (`Registry::view`/`SqlResource::register` `tileRatio`, JSON
     * `view.tile_ratio`): `W/H` of two integers 1–9999 between 1/4 and 4/1, such as `"16/9"` or `"2/3"`. A picture of
     * another ratio keeps its fit (a video covers the slot, an image is contained). Absent: 4:3, 1:1 for an image.
     */
    tileRatio?: string;
    tiles?: boolean;
    /**
     * The presentations the view offers (`Registry::view`/`SqlResource::register` `modes`, JSON `view.modes`), the
     * first one the start: one hides the `Nézet` menu. Absent: table, cards and (when offered) tiles.
     */
    modes?: ("table" | "cards" | "tiles")[];
    /** At most this many card columns, 1–6 (`cardColumns`, JSON `view.card_columns`); absent: as many 340 px columns as fit. */
    cardColumns?: number;
    activate?: Activation;
    search?: {
        fields: string[];
    };
    subview?: SubviewMetadata;
    /** Tree navigation (`Registry::tree`, JSON `view.tree`). */
    tree?: TreeMetadata;
    /**
     * Declared client command names (`Registry::view`/`SqlResource::register` `commands`, JSON `view.commands`; dotted,
     * at most 20) shown on the list's toolbar after the view's actions, in this order; an unregistered name is skipped.
     */
    commands?: string[];
    /**
     * Manual order (`SqlResource` `order`, JSON `storage.order`): the list is sorted by the server-owned position
     * `field`, within the records sharing `scope`; with `move` offered its rows are dragged or moved (`Feljebb`,
     * `Lejjebb`, Alt+↑/↓) into place. No header or card sorting.
     */
    order?: {
        field: string;
        scope?: string;
    };
    /**
     * Records dragged in from a list of resource `from` become new records through `create`, the dragged record's id
     * in `field` (JSON `view.drop`); only while `create` is offered. In a manual order a drop lands where it is dropped.
     */
    drop?: {
        from: string;
        field: string;
    };
    /**
     * Emphasized records (`Registry::view`/`SqlResource::register` `emphasis`, JSON `view.emphasis`, FB-0212): the rows,
     * cards and tiles whose `field` holds `value` are drawn bold, like unread mail; `label` (translated) is the visually
     * hidden marker a screen reader hears on each of them (without it `field` is a column, whose text carries the meaning).
     */
    emphasis?: {
        field: string;
        value: string;
        label?: string;
    };
}
/** `options` of kind `files` (`FileManagerDefinition::metadata()` in camelCase; `FileManager.ts` `FileManagerConfig`). */
export interface FilesKindOptions {
    mounts: {
        id: string;
        label: string;
    }[];
    /** The `upload` action's rules, once: its policy (pass it to `app.uploads.open`). */
    upload: {
        policy: UploadPolicy;
    };
    text: {
        extension: string;
        maxBytes: number;
    };
    /** MIME types the viewer shows. */
    preview: string[];
    /** MIME types that get thumbnails (empty without the thumbnail service). */
    thumbnails?: string[];
    maxDepth: number;
    /** `archive` or `delete` (`FileManagerDefinition` `deletePolicy`). */
    deletePolicy?: string;
}
/** `options` of kind `diagram`: today's `diagram` key (`DiagramView.ts` `DiagramConfig`). */
export interface DiagramKindOptions {
    nodeTypes: {
        id: string;
        label: string;
        glyph: string;
        color: string;
        shape: string;
        custom: boolean;
    }[];
    linkTypes: {
        id: string;
        label: string;
        color: string;
        style: "solid" | "dashed" | "dotted";
        width: number;
    }[];
    glyphs: Record<string, string>;
    shapes: Record<string, string>;
    colors: string[];
    customTypes: boolean;
    maxNodes: number;
    maxLinks: number;
}
/** `options` of kind `calendar` (`CalendarDefinition::metadata()` in camelCase; `CalendarView.ts` `CalendarConfig`). */
export interface CalendarKindOptions {
    views: ("day" | "week" | "month")[];
    defaultView: string;
    firstHour: number;
    lastHour: number;
    maxRangeDays: number;
    /** The day action, only when offered to the actor. */
    dayAction: {
        resource: string;
        action: string;
        label: string;
    } | null;
    /** Event colours: the first rule whose (readable) field equals `value` or starts with `prefix` gives the tone. */
    tones: {
        field: string;
        tone: "primary" | "secondary" | "success" | "danger";
        value?: string;
        prefix?: string;
    }[];
    fields: FieldMetadata[];
}
/** File metadata the media surfaces use (`RecordPresentation.ts` `MediaDescriptor`, row `_media`). */
export interface MediaDescriptor {
    id: string;
    name: string;
    mime_type: string;
    revision: string;
    duration_ms: number | null;
    width: number | null;
    height: number | null;
    thumbnail: "ready" | "pending" | "failed" | "none";
}
/**
 * How files of some MIME types are presented (`Application.mediaTypes`). An exact type (`text/javascript`) wins over a
 * class (`audio/*`); a file no entry matches is a `Fájl` with the generic file icon. Presentation only: what a file
 * may be and who may read it stays the server's decision.
 */
export interface MediaType {
    /** Exact MIME types or classes (`audio/*`), lower case. */
    mime: readonly string[];
    /** Source text, translated through `app.i18n.t` (the `type` part, accessible names). */
    label: string;
    /** Icon classes shown while there is no thumbnail: Bootstrap Icons (`bi bi-image`, `bi bi-music-note-beamed`); legacy classes also work. */
    icon: string;
}
/** Rendering size: a grid cell, a card field or a tile. */
export type PresentationSize = "cell" | "card" | "tile";
/**
 * A column value renderer, chosen by `column.presentation`: grid cells (`cell`), card fields and record details
 * (`card`) and the secondary line of a tile (`tile`; a tile's title uses `text`). The built-in `image` is registered
 * here (its media slot in cards and tiles too); `icon` stays framework-internal. A list resolves its columns once
 * when it is created, and again when the modules that were loading then have finished; an unregistered name renders
 * the plain value with one console warning. Must be pure and synchronous: it runs for every visible row.
 */
export interface ColumnPresentation {
    /**
     * HTML for the value. The renderer owns escaping: every record value must pass through `escape` (row data is
     * never trusted). A throw renders the plain escaped text instead and is logged once per column.
     */
    render(value: unknown, row: Row, column: ColumnMetadata, size: PresentationSize, escape: (value: unknown) => string): string;
    /** Plain text for accessible names, tooltips and copy commands; default: the option label or the value. */
    text?(value: unknown, row: Row, column: ColumnMetadata): string;
}
/** Context of a field type in one form. */
export interface FieldTypeContext {
    readonly app: Application;
    /** The Suite Form that holds the item. */
    readonly form: Suite.Form;
    readonly field: FieldMetadata;
    readonly readOnly: boolean;
    /** Aborted when the form is destroyed. */
    readonly signal: AbortSignal;
}
/**
 * A field editor, chosen by `field.editor` (the server still validates the field by its storage `type`): the list's
 * create, update and bulk forms, a singleton's form, `RecordForm`, and the edit window an `editable` grid cell or card
 * field opens (a field type never uses the native Grid cell editor). Filters keep the built-in input. Unknown editors,
 * a throw or an item without the field's name fall back to the storage type's built-in editor (logged).
 */
export interface FieldType {
    /** Suite Form item configuration for the field; its `name` must be the field name so values save normally. */
    input(field: FieldMetadata, value: unknown, readOnly: boolean): Record<string, unknown>;
    /** Brings the item to life after the Form is created (listeners, popups); released through `context.signal`. */
    bind?(context: FieldTypeContext): void;
    /** HTML of the value in grid cells, cards and details; escaping as in `ColumnPresentation.render`. */
    display?(value: unknown, row: Row, field: FieldMetadata, size: PresentationSize, escape: (value: unknown) => string): string;
}
/**
 * What a client command acts on; every command sits in the list's command bar after the view's actions (and moves into
 * the `Műveletek` menu like them). `toolbar`: the view (no record needed); `record`: the toolbar's cursor record, like
 * the built-in record actions (disabled without one). A command with another placement is skipped (with a warning).
 * While a selected sub-view record holds the toolbar, a command the sub-view's list has too (the built-in `details`, a
 * name its view declares; every command of a `shared` sub-view) runs in the sub-view's context; any other stays on
 * the list's own cursor record and marks (docs/toolkit.md#registries).
 */
export type CommandPlacement = "toolbar" | "record";
/** All markable matches of this list query, except individually unchecked records. */
export interface ListMatchSelection {
    readonly query: {
        readonly filters: Readonly<Record<string, string>>;
        readonly scope?: {
            readonly field: string;
            readonly value: string;
        };
        readonly search?: string;
        readonly sort: {
            readonly field: string;
            readonly direction: "asc" | "desc";
        };
    };
    readonly except: readonly string[];
}
/** Context of one command run. */
export interface CommandContext {
    readonly app: Application;
    /** The view the record belongs to: the sub-view's for a command it has too while its record holds the toolbar. */
    readonly view: ViewDefinition;
    /**
     * The cursor record of `view`: the sub-view's selected record for a command delegated to it, otherwise the list's
     * own (never a record of another resource); absent without one.
     */
    readonly row?: Row;
    /** Marked rows in the loaded window. With a header selection, use `selection` for operations on all matches. */
    readonly rows: readonly Row[];
    /** The full result selected by the header, and its displayed count (including offscreen rows). */
    readonly selection?: ListMatchSelection;
    readonly markedCount?: number;
    /** Aborted when the view closes. */
    readonly signal: AbortSignal;
}
/**
 * A client-side command (for example "copy as text"). It runs in the browser only; anything it changes on the
 * server goes through `app.server.call`, so ACL, validation and audit apply. A rejection shows the error dialog.
 */
export interface ClientCommand {
    /** Source text, translated through `app.i18n.t`. */
    label: string;
    icon?: string;
    placement: CommandPlacement;
    /**
     * Enabled state for the current context, evaluated when the toolbar's record, marks or rows change; default:
     * `toolbar` always, `record` with a cursor record and at most one marked row (like the built-in record actions; a
     * command that acts on the marks declares its own rule). A throw disables it (logged).
     */
    enabled?(context: CommandContext): boolean;
    /** The push command's action; required unless `type` is `toggle`. */
    run?(context: CommandContext): void | Promise<void>;
    /**
     * `toggle`: a two-state command of the list's own toolbar (`placement: "toolbar"` only; a `record` toggle is skipped
     * with a warning). It shows `aria-pressed` in the bar and a checked entry (`menuitemcheckbox`) in `Műveletek`; the
     * state is kept per user and view id in `app.preferences.scope(<command name>)` under the view id, so a host reads it
     * before it mounts the list and a list of another scope keeps it. Default: a push button (`run`).
     */
    type?: "button" | "toggle";
    /** A toggle's state while the user has not changed it for that view. Default false. */
    pressed?: boolean;
    /**
     * true: the command stays in the list's toolbar when a narrow toolbar collapses the others into `Műveletek` (as a
     * `CommandBar` range does). Keep it to the few commands that must stay in view, such as a mode switch. Default false.
     */
    pinned?: boolean;
    /** A toggle's action after every user change, with the new state (the list's `toggle` event follows it). */
    toggle?(context: ToggleContext): void | Promise<void>;
}
/** Context of a menu-row command's run. */
export interface MenuCommandContext {
    readonly app: Application;
    /** The view open on the workspace page (not one in a window), or `undefined` on the empty workspace. */
    readonly view?: ViewDefinition;
}
/**
 * The handler of an application command of the menu row (docs/shell.md#menu-commands). The server declares the entry
 * (PHP `MenuCommand`, JSON `application.menu_commands`): its label, icon, tooltip, tone, visibility and attention; the
 * entry shows once a module registers this handler under the declared id. A run does not change the address or the
 * open view; a rejection shows the error dialog. Anything it changes on the server goes through `app.server.call`.
 */
export interface MenuCommand {
    placement: "menu";
    run(context: MenuCommandContext): void | Promise<void>;
}
/** Context of a menu-row selector's change. */
export interface MenuSelectContext extends MenuCommandContext {
    /** The chosen option's string id from the server-declared selector. */
    readonly value: string;
}
/**
 * The handler of a server-declared selector in the menu row. The entry shows once a module registers this handler
 * under its declared id. A change runs with the chosen option id; a rejection shows the error dialog.
 * Anything it changes on the server goes through `app.server.call`.
 */
export interface MenuSelectHandler {
    run(context: MenuSelectContext): void | Promise<void>;
}
/** Context of a toggle command's change: the list's own context (never a sub-view's) and the new state. */
export interface ToggleContext extends CommandContext {
    readonly pressed: boolean;
}
/** A Suite Layout cell (`layout.getCell(id)`), the usual mount target inside a project layout. */
export type LayoutCell = ReturnType<Suite.Layout["getCell"]>;
/** Content a host, cell or window can take: a Suite widget, a public component or a plain element. */
export type Mountable = HTMLElement | Suite.Layout | Suite.Form | Suite.Toolbar | Suite.Grid | Suite.DataView | Suite.Tree | Suite.List | Suite.Chart | Component<any>;
/** Where a component is mounted: an element (filled at 100 %), a Layout cell, an `AppWindow` or a `ViewHost`. */
export type MountTarget = HTMLElement | LayoutCell | AppWindow | ViewHost;
/**
 * Common lifecycle of every public component. The creator owns it: `mount` attaches its root Layout, `destroy`
 * releases everything (widgets, windows it opened, listeners, live subscriptions) and is idempotent. A component
 * created with `signal` destroys itself when the signal aborts. Events are delivered only while mounted.
 */
export interface Component<Events extends object = object> {
    /** The component's root Suite Layout. */
    readonly layout: Suite.Layout;
    /**
     * Places the component once. A second mount or one after `destroy()` throws `Error`; an `AppWindow` or `ViewHost`
     * destroys it when it closes (an already closed one at once); any other target throws `TypeError`.
     */
    mount(target: MountTarget): void;
    /** Idempotent; detaches the root Layout from its Layout cell (an open window or host is emptied). */
    destroy(): void;
    /**
     * Subscribes to a component event (`TypeError` for a non-function); returns the unsubscribe function. With
     * `options.signal`, unsubscribes when it aborts; `destroy()` releases every handler anyway.
     */
    on<K extends keyof Events>(event: K, handler: (payload: Events[K]) => void, options?: SignalOptions): () => void;
}
/** Common constructor options. */
export interface ComponentOptions {
    /** Destroys the component when aborted (pass `host.signal`); anything but an `AbortSignal` throws `TypeError`. */
    signal?: AbortSignal;
}
/**
 * A view reference: an offered view id, or a definition the caller already holds. Every component throws `Error` for
 * an id that is not offered to the actor and `TypeError` for a view of the wrong kind or shape.
 */
export type ViewReference<Options> = string | ViewDefinition<Options>;
/**
 * Options of `ListView` (the list's constructor arguments as one object). `view` must be a list view (kind `list`): an
 * id that is not offered throws `Error`, any other view `TypeError`, as does `compact` without `scope`.
 */
export interface ListViewOptions extends ComponentOptions {
    view: ViewReference<ListKindOptions>;
    /** Nested list limited to `field` = `id` (today's `WorkspaceScope`). */
    scope?: {
        field: string;
        id: string;
        select?: boolean;
    };
    /** A compact preview (sub-view row style): sortable headers only, no toolbar; `height` receives its content height. */
    compact?: {
        height(pixels: number): void;
    };
    /** Filters the list opens with instead of the saved ones (declared filters only). */
    filters?: Record<string, string>;
    /**
     * Values the built-in create form starts with (field name → value; a checkbox `"1"`/`"0"`), for a field the scope
     * implies but cannot set itself (a scope on a computed field). Only fields of that form take part (another name is
     * ignored with a warning); the user may change them, and the server checks and validates them as typed values.
     */
    createDefaults?: Record<string, string>;
    /**
     * The key of the user's saved mode, sort, columns and panel sizes (`[a-z][a-z0-9_.-]*`, at most 80 characters)
     * instead of the view id (a scoped list: `<view id>@<scope field>`), so lists of several scopes of one view share
     * them. Filter values stay unsaved for a scoped list.
     */
    preferencesKey?: string;
    /**
     * The rows can be dragged into a list on the page that declares `drop` from this view's resource
     * (`ListKindOptions.drop`, which copies them) or onto a `Tree` whose `drop.from` is this resource (its page moves
     * them); the dragged record, or every marked record when it is marked (`DraggedRecords`). The rows start with the
     * drag handle (`Húzható`). Default false.
     */
    dragSource?: boolean;
    /**
     * false: the list is placed in a panel of its host (a `PageLayout` region, a window) and draws no panel of its own:
     * its toolbar and data fill the host's region, which gives the title; a declared filter panel becomes the
     * `Szűrés` dialog and forms open as windows. Default true (the list is its own titled panel, as on a menu page).
     */
    panel?: boolean;
    /** false: no ID column and no `ID · n` line on cards (a page where the id means nothing to its users). Default true. */
    showId?: boolean;
    /** Override the view's table cell tooltips for this list. An explicit column `tooltip` takes precedence. */
    cellTooltips?: boolean;
    /**
     * The presentation the list opens in until its user picks one (the `Nézet` menu's choice is kept per list):
     * `tiles` only where the view offers tiles, a phone always shows cards. Default: the first of the list's `modes`,
     * else `table`. Outside the list's `modes` it throws `TypeError`.
     */
    mode?: "table" | "cards" | "tiles";
    /**
     * The presentations the user may choose instead of the view's `modes` (distinct `table`, `cards`, `tiles`; `tiles`
     * only where the view offers tiles; else `TypeError`). With one the `Nézet` menu is not shown and a kept choice of
     * another presentation is ignored, not overwritten. A phone still shows a table as cards. Default: the view's.
     */
    modes?: readonly ("table" | "cards" | "tiles")[];
    /**
     * At most this many card columns, an integer 1–6 (else `TypeError`), instead of the view's `cardColumns`: `1` shows
     * one card per row across the list's width. Default: as many 340 px columns as fit.
     */
    cardColumns?: number;
    /**
     * The width/height of every tile's media slot instead of the view's `tileRatio`: `W/H` of two integers 1–9999
     * between 1/4 and 4/1, such as `"16/9"` (else `TypeError`). Tables, cards and details are not affected.
     */
    tileRatio?: string;
    /**
     * The text of the loaded list without records instead of `Nincs megjeleníthető elem.` (a hint of the page, such as
     * what adds one): plain text of 1–200 characters, else `TypeError`. With an active filter or search the list says
     * `Nincs a szűrésnek vagy a keresésnek megfelelő elem.` either way (docs/toolkit.md#loading-and-empty-states).
     */
    emptyText?: string;
}
/** Active record context of a list, including its selected preview or foremost open sub-view window. */
export interface ListTarget {
    /** The offered list view the records belong to. */
    readonly view: ViewDefinition;
    /** The cursor record; absent without a selection. */
    readonly row: Row | undefined;
    /** Marked records in that view's loaded window. */
    readonly rows: readonly Row[];
    /** Present while the header selection includes the full query. */
    readonly selection?: ListMatchSelection;
    readonly markedCount?: number;
}
/** Events of `ListView`. */
export interface ListViewEvents {
    /** The cursor record changed (`undefined`: none); `user` is true for a deliberate pointer or keyboard selection. */
    select: {
        row: Row | undefined;
        user: boolean;
    };
    /**
     * The active record context changed: selection, marks, selected-record data, preview delegation or a sub-view
     * window opening/closing. Delivered after the current synchronous updates; `target()` returns the same state.
     * Command-specific delegation rules remain unchanged.
     */
    target: ListTarget;
    /**
     * Double-click/Enter resolved to `target` for `row` (after the activation map and its fallbacks), reported before it
     * runs; `details` also for a card or tile without a declared target and for the `#` cell.
     * Call `preventDefault()` synchronously to skip the default action and handle it in the project.
     */
    activate: {
        row: Row;
        target: ActivationTarget;
        preventDefault(): void;
    };
    /**
     * A form of the list (create, update, a record action with fields, the singleton's Save) or an inline cell/card edit
     * (`action` `update`) saved; `row` is the server's answer (for an edit: the row with the saved values).
     */
    saved: {
        action: string;
        row: Row;
    };
    /** The loaded window changed (load, live update, delete). */
    changed: {
        rows: readonly Row[];
        total?: number;
        matched?: number;
    };
    /** The user changed a toggle command of the list's toolbar (`command`: its registered name), after its callback. */
    toggle: {
        command: string;
        pressed: boolean;
    };
    /**
     * The list's filter conditions changed (header filters, the filter panel or dialog, `setFilter`, `setFilters`), as
     * `filters()` returns them; the list reloads with them. Not for the filters the list starts with, nor for an action
     * that leaves them as they were. A list with tree navigation keeps them when another node is selected.
     */
    filter: {
        filters: Readonly<Record<string, string>>;
    };
}
/**
 * The framework list (grid, cards, tiles, filters, search, forms, sub-views, live, preferences); the built-in `list`
 * kind mounts it (`src/components/list`). `destroy` also closes its forms, details and sub-view windows.
 */
export interface ListView extends Component<ListViewEvents> {
    editing(): boolean;
    refresh(): void;
    /** The cursor record. */
    selected(): Row | undefined;
    /**
     * Selects and shows an ID (null clears); uses the current authorized sort, filters and scope, paging lazily when
     * needed. False when unavailable, cancelled, superseded, non-selectable or destroyed; missing rows keep the prior
     * selection. Emits select/target, never activate or marks. A later query, selection or destroy supersedes it.
     */
    select(id: string | number | null, options?: SignalOptions): Promise<boolean>;
    /** Active context, including sub-views; undefined after destroy or before a tree node creates its list. */
    target(): ListTarget | undefined;
    /** Replaces the filters (declared filters only; other fields are ignored) and reloads. */
    setFilters(filters: Record<string, string>): void;
    /**
     * The active filter conditions (field → value), as the list requests them: declared filters only, never the
     * `scope`. A frozen copy; empty without a condition, after destroy or before a tree node creates its list.
     */
    filters(): Readonly<Record<string, string>>;
    /**
     * Sets (`value` a string) or removes (`undefined`) one condition and keeps the others, then reloads and emits
     * `filter`; an unchanged condition does nothing. `""` removes it unless the field is a select with an empty option. A
     * time-range field (`FieldMetadata.timeRange`) takes an interval `<start>/<end>`. Returns false for a field that is
     * not one of the list's filters (undeclared, denied, the scope's field) and after destroy. A value that is neither a
     * string nor undefined, or a malformed interval, throws `TypeError`.
     */
    setFilter(field: string, value: string | undefined): boolean;
    /**
     * Opens the list's own filter dialog (`Szűrés`: its declared filters without the scope's field and the time-range
     * fields, with Apply, Reset and Cancel) from a project's control, in any presentation. Returns false when the list
     * offers no such filter (none declared or allowed, a compact preview, a singleton) and after destroy.
     */
    openFilters(): boolean;
}
/** Options of `RecordForm`: one action form described by `Server.form`. */
export interface RecordFormOptions extends ComponentOptions {
    resource: string;
    /** Action name (`create`, `update` or a record action with fields). */
    action: string;
    id?: string | null;
    /** Initial values overriding the described ones (never sent unless they are fields of the action). */
    values?: Record<string, unknown>;
    /** false: no Cancel button (a form that stays on its page, such as a query's parameters). Default true. */
    cancel?: boolean;
    /**
     * Input fields of the action shown read-only in this form (FB-0171), for a value the host's context fixes (a parent
     * preset through `values`): rendered like the action's read-only fields, kept by user input, and still submitted with
     * their value (described, from `values`, or set by `setValues`, which a file field ignores). The server's validation and ACL are unchanged. A name
     * that is no input field of the form is ignored with a console warning; not a list of names: `TypeError`.
     */
    readOnly?: string[];
}
/**
 * Field types of a `SettingsForm`: the `RecordForm` types without a server value of their own (`file`, `password`), plus
 * the view controls `switch`, `segmented`, `range`, `color` and `chips`.
 */
export type SettingsFieldType = Exclude<BuiltinFieldType, "file" | "password"> | "switch" | "segmented" | "range" | "color" | "chips";
/** One chip of a `chips` field: its text and an optional small image (shown 20 px high, decorative). */
export interface SettingsChip {
    label: string;
    /** Image URL (same-origin or `data:`); the label stays the accessible name. */
    image?: string;
}
/**
 * One `SettingsForm` field, declared like a `RecordForm` field (`FieldMetadata`) without the server-only keys. Values
 * are native: `switch`/`checkbox` boolean; `range` a number, `number` a number or `null` when empty; `multiselect` and
 * `chips` with `multiple` a string array; every other type a string (`color` `#rrggbb`).
 */
export interface SettingsField {
    name: string;
    /** Plain text. */
    label: string;
    type: SettingsFieldType;
    /** `select`, `multiselect`, `segmented` (2–6) and `chips`: value → label (a chip may give an image too). */
    options?: Record<string, string | SettingsChip>;
    /** The value before the user's own (and after `reset()`); default: empty, `false`, a range's `min`, the first segment. */
    defaultValue?: unknown;
    required?: boolean;
    /** Text types: maximum length (default 255). `range`: the upper bound. */
    max?: number;
    /** `range`: the lower bound. */
    min?: number;
    /** `range`: default 1. */
    step?: number;
    /** `range`: the unit shown beside its number input and read with its name (`%`, `px`, `s`). */
    unit?: string;
    /** `chips`: several may be chosen (the value is an array). Default false. */
    multiple?: boolean;
    /** Client validation rules of the text types (`ValidationRules`). */
    validation?: ValidationRules;
    /** A registered `app.fieldTypes` editor for a built-in type; its value is the editor's. */
    editor?: string;
    /** Shown only while the field `field` holds one of `in` (a boolean as `"1"`/`"0"`), as in `RecordForm`. */
    visibleWhen?: {
        field: string;
        in: string[];
    };
    /** A value of this field resets these fields to their defaults, as `RecordForm` empties them. */
    clears?: string[];
    /** Shown but not changeable (also through `update`). */
    disabled?: boolean;
}
/** Fields under a heading (a native fieldset); groups do not nest. */
export interface SettingsGroup {
    /** The heading, plain text. */
    group: string;
    fields: SettingsField[];
}
/**
 * Options of `SettingsForm`. Field names are `[A-Za-z][A-Za-z0-9_]*` and unique; an unknown type, a malformed option
 * list or range, or a `visibleWhen`/`clears` naming no field throws `TypeError`.
 */
export interface SettingsFormOptions extends ComponentOptions {
    fields: Array<SettingsField | SettingsGroup>;
    /** Initial values (over the defaults, under the user's kept values); invalid ones are ignored. */
    values?: Record<string, unknown>;
    /**
     * Keeps the user's values per page and user (`UiPreferences`, as a list's view choices: they follow the account, with
     * no record action), under this key (1–80 characters); kept values the fields no longer accept are dropped.
     */
    key?: string;
    /** A submit row with this button (plain-text label): it validates and reports `submit`. Default: none. */
    submit?: {
        label: string;
        icon?: string;
    };
}
/** Events of `SettingsForm`. */
export interface SettingsFormEvents {
    /**
     * A user change: at once for switches, checkboxes, choices, chips and colours; text and numbers when the field is left;
     * a range at most every 100 ms while dragged and once more on release. `values` are all values after it.
     */
    change: {
        field: string;
        value: unknown;
        values: Record<string, unknown>;
    };
    /** The submit button was pressed and the values passed validation. */
    submit: {
        values: Record<string, unknown>;
    };
}
/** A form of local view settings: framework field types, no record and no server action. */
export interface SettingsForm extends Component<SettingsFormEvents> {
    /** Every field's current value (hidden conditional fields included). */
    values(): Record<string, unknown>;
    /** Sets the given fields (unknown names and invalid values are ignored) without `change`; kept with `key`. */
    setValues(values: Record<string, unknown>): void;
    /** Sets one field as the user would: reports `change` (when the value changed) and keeps it with `key`; `TypeError` for an invalid value. */
    set(field: string, value: unknown): void;
    /** Back to the defaults (and `options.values`), forgetting the kept values; no `change`. */
    reset(): void;
    /** Disables or enables a field. */
    update(field: string, changes: {
        disabled?: boolean;
    }): void;
    /** Runs the client validation and shows its messages; true when every shown field is valid. */
    validate(): boolean;
}
/** Events of `RecordForm`. */
export interface RecordFormEvents {
    /** The action succeeded: `action` is the submitted action's name, `result` its `data` (what `submit()` resolves). */
    saved: {
        action: string;
        result: unknown;
    };
    /** Cancel was pressed (the creator closes the form's window). */
    cancelled: Record<string, never>;
    /** A field value changed (dirty tracking). */
    changed: {
        field: string;
        value: unknown;
    };
}
/** A framework action form (validation parity, file fields, field types, Cancel + submit row). */
export interface RecordForm extends Component<RecordFormEvents> {
    /**
     * Validates and submits; rejects with `ServerFailure` after showing field errors in the form (or the error dialog).
     * A client-side validation failure sends nothing and rejects with status 400 and the field errors, the server's own
     * shape; a declined confirmation (the action's `confirm` from an offered view) rejects with an `AbortError`.
     */
    submit(): Promise<unknown>;
    values(): Record<string, unknown>;
    dirty(): boolean;
    /** Fills the action's fields (other keys ignored) once the form is shown, without submitting or `changed`. */
    setValues(values: Record<string, unknown>): Promise<void>;
}
/** Options of `RecordDetails`. */
export interface RecordDetailsOptions extends ComponentOptions {
    view: ViewReference<ListKindOptions>;
    /** The row to show, or a record id (loaded through the view's `get`). */
    record: Row | string;
    /** false: no `ID · n` line above the fields. Default true. */
    showId?: boolean;
    /**
     * Only these of the view's detail fields (FB-0223), in the view's detail-field order whatever the order here; a
     * derived media column (`mediaOf`) follows its media field. A field the row lacks is not shown. An empty array, a
     * non-string entry or an id that is not a detail field of the view throws `TypeError`. Default: every detail field.
     */
    fields?: string[];
}
/** Read-only record details as the list's `Adatok` command shows them (`recordFields`). */
export interface RecordDetails extends Component<Record<string, never>> {
    /** Shows another row (no request) or loads another id (a newer call wins); a failed load shows the error dialog and rejects. */
    show(record: Row | string): Promise<void>;
}
/** Options of `Tree`: the records of one list view with a hierarchy on itself, as a tree. */
export interface TreeOptions extends ComponentOptions {
    /**
     * An offered list view (or a held definition) whose resource has a sub-view on itself (`subview(view, view, parent)`,
     * `options.subview.shared`); `menu: false` keeps it out of the menu. Not offered: `Error`; another view `TypeError`.
     */
    view: ViewReference<ListKindOptions>;
    /** The column that names a node (a readable text or select field of the view); another id throws `TypeError`. */
    label: string;
    /**
     * The selection when the tree opens and nothing remembered applies: `"first"` (the first root, default), `"none"`,
     * or a root id (a node that is not a loaded root falls back to none).
     */
    initial?: "first" | "none" | {
        id: string;
    };
    /**
     * Selects a navigation target on mount. Give the node ids from its root through the target, at most 11.
     * The tree keeps its ordinary expansion and brings the target row into view. An unavailable path falls back to `initial`
     * and the kept preferences. Use the same `id` and defaults as the ordinary entry to the tree.
     */
    initialPath?: readonly string[];
    /** The owning page host. With a unique tree id, selection follows browser history, reloads and deep links. */
    history?: ViewHost;
    /**
     * Remembers the selection and, once the user changed it, the expansion per page and user under this key
     * (`[a-z][a-z0-9_.-]*`).
     */
    id?: string;
    /**
     * Levels opened while no expansion is remembered (docs/toolkit.md#tree-expansion): `0` (default) none, `1` the roots,
     * `2` the roots and their children, at most `10`; the children still load level by level. Another value: `TypeError`.
     */
    expand?: number;
    /**
     * One icon button in a `CommandBar` (docs/toolkit.md#tree-expansion): `Mindet kinyit` while a node is collapsed,
     * `Mindet bezár` once everything is open. `true` puts the bar above the tree, `{placement: "bottom"}` below it.
     */
    expandControl?: boolean | {
        placement?: "top" | "bottom";
    };
    /**
     * Alternating row backgrounds in displayed order, like the grid's (docs/toolkit.md#tree-presentation); default `true`.
     * Another value than a boolean: `TypeError`.
     */
    striped?: boolean;
    /** Dotted lines connecting the nodes and a dashed +/- box on an expandable node instead of the arrow; default `true`. */
    lines?: boolean;
    /**
     * Icon of every node (docs/toolkit.md#tree-icons): one catalog class pair (`bi bi-<name>`) in place of the folder
     * glyph, open or closed alike, decorative. Another value: `TypeError`.
     */
    icon?: string;
    /**
     * An icon column of the view (`column.presentation: "icon"`, not the parent field): each node shows its record's value,
     * named by the column's option (the treeitem's `aria-description` and the glyph's tooltip); an empty or other value
     * shows `icon`, without it the folder glyph. Another id: `TypeError`.
     */
    iconField?: string;
    /**
     * The nodes take records dragged from a `ListView` of resource `from` created with `dragSource: true`
     * (docs/toolkit.md#tree-drop): a node that takes them is highlighted, a collapsed node opens after a short hover,
     * and a drop on a node that takes them reports `drop`. Neither the tree nor the list changes; the page saves the
     * move through its own action. Without it the tree is no drop target. A wrong shape: `TypeError`.
     */
    drop?: TreeDrop;
}
/** Records dragged out of a `ListView` created with `dragSource: true`. */
export interface DraggedRecords {
    /** The source list's resource. */
    resource: string;
    /** The dragged record's id, or every marked record's id when the dragged record is marked. */
    ids: string[];
}
/** `TreeOptions.drop`: which dragged records the nodes take (docs/toolkit.md#tree-drop). */
export interface TreeDrop {
    /** The resource whose records the tree takes; records of another resource are refused. */
    from: string;
    /**
     * Whether node `row` takes `records`, asked while they are over it and again at the drop; a falsy result (or a
     * throw, logged) refuses. Keep it synchronous and cheap. Without it every node takes them.
     */
    canDrop?: (row: Row, records: DraggedRecords) => boolean;
}
/** What `Tree.expandAll()` reached (docs/toolkit.md#tree-expansion). */
export interface TreeExpansion {
    /** Every node is loaded and expanded. */
    complete: boolean;
    /** The nodes loaded in the tree when it settled. */
    nodes: number;
    /**
     * Why it is not complete: `"nodes"` (the next load would pass 2000 loaded nodes), `"depth"` (nodes below 10 opened
     * levels have children), `"children"` (a node has more than the 1000 children one node loads), `"cancelled"`
     * (`refresh`, `collapseAll`, another expansion or `destroy`), `"error"` (a load failed; its dialog was shown).
     */
    reason?: "nodes" | "depth" | "children" | "cancelled" | "error";
}
/** Events of `Tree`. */
export interface TreeEvents {
    /** The selected node changed (a click, the keys, `select(id)`, the initial or restored selection); `undefined`: none. */
    select: {
        row: Row | undefined;
    };
    /** Double-click or Enter on a node (after it is selected). */
    activate: {
        row: Row;
    };
    /**
     * `drop`: records of `drop.from` were dropped on node `row`, which takes them; once per drop. The tree and the
     * source list are unchanged.
     */
    drop: {
        row: Row;
        records: DraggedRecords;
    };
}
/**
 * The records of a self-hierarchy as a tree (`components/list/RecordTree.ts`, also the panel of tree navigation):
 * roots are the records with an empty parent field, a node's children load through the resource's ordinary `list` when
 * it is first expanded. Keyboard and screen-reader tree semantics; not live (`refresh` after a change elsewhere).
 */
export interface Tree extends Component<TreeEvents> {
    /** The selected node's row, `undefined` without a selection. */
    selected(): Row | undefined;
    /**
     * Selects a loaded node and expands its ancestors (reports `select` when it changed); false for an id that is not
     * loaded (a node below a collapsed, never-expanded parent), which changes nothing.
     */
    select(id: string): boolean;
    /**
     * Synchronously patch readable display values on loaded rows by id, without a request, reordering or a selection
     * event. Omitted fields, unknown rows, the parent and server metadata are ignored. Reapply old values to undo.
     * Older reads keep newer patches only on fields still returned. A subsequent refresh reads authoritative values.
     */
    updateRows(rows: readonly Row[]): void;
    /**
     * Reloads the roots and every expanded level (`id`: only that node's children) and keeps the expansion, the
     * selection and the focus where the nodes still exist; a selection that disappeared reports `select` with `undefined`.
     */
    refresh(id?: string): Promise<void>;
    /**
     * Expands every node down to 10 levels, loading what is not loaded (4 loads at a time, within 2000 loaded nodes),
     * and stores the result as the user's expansion; settles when the loading has finished or stopped. The selection
     * and the focus stay.
     */
    expandAll(): Promise<TreeExpansion>;
    /** Collapses every node (cancels a running `expandAll`) and stores it; the selection stays, a hidden focus moves to its root. */
    collapseAll(): Promise<void>;
}
/** Options of `FileManager` (implemented P3 C-2). */
export interface FileManagerOptions extends ComponentOptions {
    /**
     * A files view: an offered view id or a held definition of any kind with a `resource`, its `actions` and
     * `FilesKindOptions` (at least one mount). A string that is not offered throws `Error`; a wrong shape `TypeError`.
     */
    view: ViewReference<FilesKindOptions>;
}
/**
 * Two-panel virtual file manager (`components/files/FileManager.ts` over `FileManager.ts`), the same class as the
 * built-in `files` kind; what it offers follows the view's `actions`. `opened` fires each time the viewer or the text
 * editor shows a file (also on previous/next). `destroy()` also closes its windows and aborts its pending reads.
 */
export interface FileManager extends Component<FileManagerEvents> {
    /** `true` while a rename or new-folder form is open or the text editor holds unsaved text. */
    editing(): boolean;
}
/** Events of `FileManager`. */
export interface FileManagerEvents {
    /** The viewer or the text editor showed a file (also on previous/next). */
    opened: {
        id: string;
        mimeType: string;
    };
}
/** Options of `FilePicker.pick`. */
export interface FilePickerOptions {
    /** A `file` field's configuration (`FieldMetadata.file`, as `Server.form` describes it). */
    field: FileFieldConfig;
    /** Field label shown in the window title. */
    title: string;
    /** Currently chosen file id, preselected. */
    current?: string;
    signal?: AbortSignal;
}
/** The modal tiles picker of `file` fields (`FilePicker.ts`; implemented P3 C-2 as `components/files/FilePicker.ts`). */
export interface FilePicker {
    /**
     * Opens the picker over the field's folder (`folderId`, otherwise the mount root), limited to its accepted MIME
     * classes. Resolves the chosen file or `null` (Cancel, Escape, abort; an already aborted signal opens nothing).
     * Malformed options throw `TypeError` before anything opens.
     */
    pick(options: FilePickerOptions): Promise<MediaDescriptor | null>;
}
/** Options of `Calendar` (implemented P3 C-2). */
export interface CalendarOptions extends ComponentOptions {
    /**
     * A calendar view: an offered view id or a held definition of any kind with a `resource`, its `actions` and
     * `CalendarKindOptions`. A string that is not offered throws `Error`; a wrong shape throws `TypeError`.
     */
    view: ViewReference<CalendarKindOptions>;
}
/**
 * Event calendar over Scheduler Standard (`components/calendar/Calendar.ts` over `CalendarView.ts`), the same class
 * as the built-in `calendar` kind. Writes go through the view resource's `create`/`update`/`delete`; read-only when
 * neither `create` nor `update` is offered. One instance per page: constructing a second Calendar before the first
 * is destroyed throws `Error`.
 */
export interface Calendar extends Component<Record<string, never>> {
    /** `true` while the event form is open. */
    editing(): boolean;
}
/** Options of `DiagramEditor` (implemented P3 C-2). */
export interface DiagramEditorOptions extends ComponentOptions {
    /** A diagram view: an offered view id or a held definition with a `resource`, `actions` and `DiagramKindOptions`. */
    view: ViewReference<DiagramKindOptions>;
}
/**
 * Visual diagram editor (`components/diagram/DiagramEditor.ts` over `DiagramView.ts`), the same class as the
 * built-in `diagram` kind. `saved` fires after the open diagram's content was saved; read-only without `save`.
 */
export interface DiagramEditor extends Component<DiagramEditorEvents> {
    /** `true` while the open diagram has unsaved changes. */
    editing(): boolean;
}
/** Events of `DiagramEditor`. */
export interface DiagramEditorEvents {
    /** The open diagram's content was saved (`Mentés`, Ctrl+S). */
    saved: Record<string, never>;
}
/**
 * Media source of `MediaPlayer`: a GET-capable action (`app.server.url`, fetched by the element with the session cookie
 * and HTTP Range requests), a URL the caller owns (same origin or `blob:`), or a Blob the player turns into an object
 * URL and revokes on `destroy()`.
 */
export type MediaSource = {
    resource: string;
    action: string;
    id: string;
    version?: string;
} | {
    url: string;
} | {
    blob: Blob;
};
/** Options of `MediaPlayer` (P3 C-3, extracted from the file manager's image viewer and video player). */
export interface MediaPlayerOptions extends ComponentOptions {
    /** Explicit null keeps the frame and focusable, disabled controls without loading a file or emitting events. */
    source: MediaSource | null;
    /** MIME type of the source (`image/*`, `video/*`, `audio/*`); decides the element. Any other type throws `TypeError`. */
    mime: string;
    /** Accessible name and image `alt` (plain text; the audio stage shows it); default the localized `Médiatartalom`. */
    name?: string;
    /** Plain text appended to the toolbar's dimensions, length and format (the file manager passes the file size). */
    info?: string;
    /** The player's toolbar (image zoom/rotation; video/audio loop and speed; the info text). Default true. */
    toolbar?: boolean;
    /** Player toolbar placement, default top. Ignored when toolbar is false. */
    toolbarPosition?: "top" | "bottom";
    /** Playback controls (default true). Native with a file, passive with a null source. */
    controls?: boolean;
    /** Optional logarithmic frequency spectrum, audio only; other values/kinds throw TypeError. Default off. */
    visualizer?: "spectrum";
    loop?: boolean;
    /** Native autoplay request (default false); browser gesture policies still apply. */
    autoplay?: boolean;
    muted?: boolean;
    playbackRate?: number;
}
/** Events of `MediaPlayer`. */
export interface MediaPlayerEvents {
    /** Repeat changed through setLoop() or the player toolbar. No event for an unchanged value. */
    loop: {
        loop: boolean;
    };
    /** Metadata known: duration in seconds (0 for images), natural size for images and videos. */
    loaded: {
        duration: number;
        width?: number;
        height?: number;
    };
    /** Playback position, at most every 250 ms while playing, on pause and after every `seek`. */
    position: {
        seconds: number;
    };
    ended: Record<string, never>;
    /** Playback started or stopped (also through the native controls, the keyboard or the end): drives a play/pause toggle. */
    play: Record<string, never>;
    pause: Record<string, never>;
    /** The source cannot be shown or played; `message` is localized and shown on the stage. */
    error: {
        message: string;
    };
}
/**
 * Image, video and audio player with the framework's look and keyboard handling (media element: Space/K play or
 * pause, arrows seek 5 s, Home/End; image stage: `+`, `-`, `0`). Images and null sources have no playback:
 * play() resolves immediately, position and duration are zero, loop is false and the other media methods do nothing.
 */
export interface MediaPlayer extends Component<MediaPlayerEvents> {
    /** Repeat state; false for images. */
    loop(): boolean;
    /** Updates native playback and the player toolbar together; no-op for images or after destruction. */
    setLoop(loop: boolean): void;
    /** Resolves when playback starts; rejects like `HTMLMediaElement.play()` (for example a refused autoplay). */
    play(): Promise<void>;
    pause(): void;
    /** Clamped to `0 … duration()`; emits `position` when the seek completes. */
    seek(seconds: number): void;
    position(): number;
    /** Seconds; 0 until the metadata is known and for images. */
    duration(): number;
    /** Focuses the media element, passive play button or stage. */
    focus(): void;
}
/** `unified`: one column, removed lines above added ones; `split`: the two texts side by side (from 720 px of width). */
export type TextDiffMode = "unified" | "split";
/** Options of `TextDiff`: two plain texts compared line by line, with word highlights inside a changed line. */
export interface TextDiffOptions extends ComponentOptions {
    /** The earlier text; with `after` anything but a string throws `TypeError`. */
    before: string;
    after: string;
    /** Default `unified`. `split` falls back to unified while the component is narrower than 720 px. Another value: `TypeError`. */
    mode?: TextDiffMode;
    /** Unchanged lines kept around each change (0–50, default 3); longer unchanged stretches fold behind an expander. */
    context?: number;
    /** Accessible name of the difference region and the toolbar; default the localized `Különbség`. */
    label?: string;
    /** Side-by-side column headings; default the localized `Eredeti` and `Módosított`. */
    beforeLabel?: string;
    afterLabel?: string;
    /** The toolbar (previous/next change, side by side, expand all). Default true. */
    toolbar?: boolean;
}
/** Line counts of a difference; `label` is `+N −M` (U+2212 minus), ready for a window title or a list column. */
export interface TextDiffSummary {
    added: number;
    removed: number;
    /** Change groups (runs of removed and added lines between unchanged ones). */
    changes: number;
    label: string;
}
/**
 * Read-only difference of two texts. Keyboard inside the region: `n` or F7 moves to the next change, `p` or Shift+F7
 * to the previous one; a fold is a button (Enter/Space opens it).
 */
export interface TextDiff extends Component<Record<string, never>> {
    summary(): TextDiffSummary;
    /** Compares two other texts (folds close again, the navigation starts over); non-strings throw `TypeError`. */
    show(before: string, after: string): void;
    /** Moves the focus to the next or previous change and scrolls it into view (stays at the first or last one). */
    next(): void;
    previous(): void;
    /** Focuses the current change, else the difference region. */
    focus(): void;
}
/**
 * Message between a `SandboxFrame` and its document (`postMessage`, structured clone). `id` is unique per sender
 * (1–64 characters); `type` `load`, `ready` and `error` are reserved for the protocol, project types are dotted
 * registry names (at most 128 characters). Anything else is a protocol violation.
 */
export interface SandboxMessage<T = unknown> {
    blade: 1;
    id: string;
    type: string;
    payload: T;
}
/** Payload of the parent's `load` message. */
export interface SandboxLoad {
    /** Untrusted script source, run inside the opaque-origin frame only (O7) as the body of an async function. */
    code: string;
    /** Named data the code may use (media as Blobs; the frame turns them into `blob:` URLs). */
    files: Record<string, Blob | string>;
}
/** Options of `SandboxFrame` (toolkit C-4). */
export interface SandboxFrameOptions extends ComponentOptions {
    /** Delegate autoplay permission to the opaque frame (default false). Browser/user policy still applies. */
    autoplay?: boolean;
    /** Maximum UTF-8 size of `code` (default 1 MiB) and total size of `files` (default 32 MiB); a larger load fails with `size`. */
    maxCodeBytes?: number;
    maxFileBytes?: number;
    /** `ready` must arrive within this many ms after `load` (default 10 000), otherwise `error` with `timeout` and the frame is removed. */
    readyTimeout?: number;
    /** Accessible name of the iframe (default: the translated `Tartalom`). */
    title?: string;
}
/**
 * Events of `SandboxFrame` (delivered while mounted). Every failure is also the page's `sandbox:error` event, mounted or
 * not. A frame document reports only the first failure its own messages cause (`error`, or `protocol` for an invalid
 * or reserved message); its later ones are dropped.
 */
export interface SandboxFrameEvents {
    ready: Record<string, never>;
    /**
     * `error`: the frame reported a throw, rejection or uncaught error (`message` is the frame's untrusted text, at most
     * 1000 characters plus an ellipsis; the frame's own protocol violations arrive here too); `timeout`: no `ready` in time; `size`: a limit was exceeded; `protocol`: an invalid or reserved
     * message, or the frame document navigated or reloaded (the frame is then removed).
     */
    error: {
        message: string;
        code: SandboxErrorCode;
    };
    /**
     * A project message from the frame (reserved types are not delivered here), while its document lives: also before
     * `ready` and after an `error`.
     */
    message: {
        type: string;
        payload: unknown;
    };
}
/** Code of a `SandboxFrame` failure (`error` event, `sandbox:error`, `SandboxError`). */
export type SandboxErrorCode = "error" | "timeout" | "size" | "protocol";
/** Rejection of `SandboxFrame.load()` for a frame failure: `message` and `code` are the `error` event's. */
export interface SandboxError extends Error {
    readonly code: SandboxErrorCode;
}
/**
 * `<iframe sandbox="allow-scripts">` running `dist/sandbox.html` beside `admin.js` (opaque origin: no cookies, no
 * session, no CSRF). The parent accepts only messages whose `source` is its own frame and whose origin is `"null"`;
 * everything the frame sends, `ready` and `error` included, is untrusted input. Inside the frame the code sees
 * `blade.on(type, handler)`, `blade.post(type, payload)` and `blade.files`. `destroy()` removes the frame at once
 * (kill switch). Never pass the frame data the actor may not see: it can always navigate itself and leak it.
 */
export interface SandboxFrame extends Component<SandboxFrameEvents> {
    /**
     * Checks the limits, replaces the frame document and sends `load`; resolves on `ready`, rejects with a `SandboxError`
     * (its `code` is the `error` event's code), with an `AbortError` when a later `load` or `destroy()` replaces it, or
     * with a `TypeError` for malformed arguments (a plain `Error` when `sandbox.html` cannot be located beside `admin.js`).
     * Mount the component first: the timeout runs from this call.
     */
    load(code: string, files?: Record<string, Blob | string>): Promise<void>;
    /** Sends a project message (dotted type); throws before `ready`, does nothing after `destroy()`. */
    post(type: string, payload?: unknown): void;
}
/**
 * One command bar item: a title, a button (`type` omitted or `button`), a toggle, a select, a segmented choice, a
 * range, a group of buttons, a menu, a popup menu, a separator or a spacer; the last three need no id.
 */
export type CommandItem = CommandTitle | CommandButton | CommandToggle | CommandSelect | CommandSegmented | CommandRange | CommandGroup | CommandMenu | CommandPopup | CommandSeparator | CommandSpacer;
/**
 * The bar's heading text (a panel's or a conversation's name): only as the first item, at most one. It stays first in
 * the bar, also beside the collapsed `Műveletek` menu, and shortens with `…`; it is not a command. Without the bar's
 * `label` it is the toolbar's accessible name. `update(id, { label, badge, hidden })` changes it.
 */
export interface CommandTitle {
    type: "title";
    id: string;
    /** Plain text (escaped). */
    label: string;
    /** A short state marker beside the title (plain text, escaped); `""` in `update` removes it. */
    badge?: string;
    hidden?: boolean;
}
/** A command bar button; its `id` is what `click` reports and `update` addresses. */
export interface CommandButton {
    type?: "button";
    id: string;
    /** Plain text (escaped). */
    label: string;
    icon?: string;
    /** Only the icon shows in the bar (a transport control); the label is the tooltip and accessible name, and the text in the collapsed menu. */
    iconOnly?: boolean;
    /** Stays in the bar beside the collapsed `Műveletek` menu (below 768 px or when the bar is full); with every item pinned there is no menu. Default false. */
    pinned?: boolean;
    disabled?: boolean;
    hidden?: boolean;
}
/**
 * A button with a pressed state (`aria-pressed`, the pressed styling): a click flips it and reports `toggle`, not
 * `click`; in the collapsed `Műveletek` menu it is a checked entry (`menuitemcheckbox`).
 */
export interface CommandToggle extends Omit<CommandButton, "type"> {
    type: "toggle";
    /** Default false. */
    pressed?: boolean;
}
/** One choice of a select or a segmented choice; `value` is what `change` reports, `label` plain text (escaped). */
export interface CommandOption {
    value: string;
    label: string;
    /** Segmented choice only: the option's icon (with `iconOnly` of the item the option shows its icon only). */
    icon?: string;
}
/**
 * A short choice (a speed, a view): a menu button `label: <chosen option>` (its icon only with `iconOnly`) whose
 * options are checked entries (`menuitemradio`); a submenu in the collapsed menu. A pick reports `change`.
 */
export interface CommandSelect {
    type: "select";
    id: string;
    label: string;
    icon?: string;
    iconOnly?: boolean;
    /** 2–20 options with unique values. */
    options: CommandOption[];
    /** One of the options' values; default the first. */
    value?: string;
    disabled?: boolean;
    hidden?: boolean;
}
/**
 * An exclusive choice shown as joined buttons in the bar (the chosen one pressed), a submenu `label: <chosen option>`
 * in the collapsed menu. `label` names the choice (each button's tooltip is `label: option`). A pick reports `change`.
 */
export interface CommandSegmented extends Omit<CommandSelect, "type" | "icon"> {
    type: "segmented";
}
/**
 * A native range input in the bar (`role="slider"` with its value text). It never moves into the collapsed menu: it
 * stays beside `Műveletek` and takes the remaining width (at least 120 px). The label is its accessible name and
 * tooltip (hidden text). Dragging reports `change` at most every 100 ms and once more on release.
 */
export interface CommandRange {
    type: "range";
    id: string;
    label: string;
    min: number;
    max: number;
    /** Default 1. */
    step?: number;
    /** Default `min`; clamped to `min`–`max`. */
    value?: number;
    /** Shows the value beside the input (true: the number; a function: its text, also the value text read out). */
    valueLabel?: boolean | ((value: number) => string);
    disabled?: boolean;
    hidden?: boolean;
}
/** Buttons and toggles kept together: joined in the bar, a block between separators in the collapsed menu. */
export interface CommandGroup {
    type: "group";
    /** 2–12 buttons or toggles. */
    items: Array<CommandButton | CommandToggle>;
}
/**
 * One button that opens a menu of commands (a *more actions* button): in the bar a menu button, in the collapsed
 * `Műveletek` menu a submenu. Each entry is a button of the bar: it reports `click {id}` and `update(id, …)` changes its
 * label, icon, disabled or hidden state, also while the bar is collapsed. `update` of the menu's own id changes the
 * menu button.
 */
export interface CommandMenu {
    type: "menu";
    id: string;
    /** Plain text (escaped): the button's text, or its tooltip and accessible name with `iconOnly`. */
    label: string;
    icon?: string;
    iconOnly?: boolean;
    disabled?: boolean;
    hidden?: boolean;
    /** 1–12 entries: buttons (at least one) and separators. */
    items: Array<CommandButton | CommandSeparator>;
}
/**
 * A button that opens an `app.ui.menu` popup menu (docs/toolkit.md#popup-menu: group headings, checked entries, details,
 * scrolling, APG menu-button keys). The bar binds the menu to its drawn button and again after every redraw. It always
 * stays in the bar (also beside the collapsed `Műveletek` menu). A pick reports `select {id, item}`; a click reports
 * nothing. `update(id, …)` changes its label, icon, disabled or hidden state.
 */
export interface CommandPopup {
    type: "popup";
    id: string;
    /** Plain text (escaped): the button's text (its tooltip with `iconOnly`) and, without `menuLabel`, the menu's accessible name. */
    label: string;
    /** The menu's accessible name when the button's text carries a state (`Modell: Automatikus` → `Modell`). */
    menuLabel?: string;
    icon?: string;
    iconOnly?: boolean;
    disabled?: boolean;
    hidden?: boolean;
    /** The menu's items; a function is read at every opening (a history list, the current choice). */
    items: PopupMenuItem[] | (() => PopupMenuItem[]);
    /** The note of a menu without entries. */
    empty?: string;
}
/** A divider line between groups of buttons (also in the collapsed `Műveletek` menu). */
export interface CommandSeparator {
    type: "separator";
}
/** Pushes the following items to the right (left out of the collapsed `Műveletek` menu). */
export interface CommandSpacer {
    type: "spacer";
}
/**
 * Options of `CommandBar`. Item ids (also inside groups) are `[A-Za-z0-9_.:-]+` and unique within the bar
 * (`blade-command-menu` is reserved); a malformed item (options, range bounds, group) throws `TypeError` too. Several
 * bars on a page (a player's bars above and below its viewer) may use the same ids: menus and ids stay per bar.
 */
export interface CommandBarOptions extends ComponentOptions {
    items: CommandItem[];
    /** Height in CSS pixels for a plain element mount. A Layout cell uses its own height. */
    height?: number;
    /** The toolbar's accessible name (plain text), to tell several bars of a page apart. */
    label?: string;
    /** `bottom`: a bar below its content, with its rule on top instead of below. Default `top`. */
    placement?: "top" | "bottom";
    /**
     * Below 768 px: `menu` (default) moves the items into `Műveletek`; `icons` (a panel header) shows each item that has
     * an icon as its icon only, the label as its tooltip and accessible name, and collapses only when the bar still does
     * not fit.
     */
    narrow?: "menu" | "icons";
}
/** What `CommandBar.update` changes; each key applies to the item kinds that have it (others ignore it). */
export interface CommandChanges {
    label?: string;
    /** A title's badge (`""` removes it). */
    badge?: string;
    icon?: string;
    disabled?: boolean;
    hidden?: boolean;
    /** A toggle's state (no `toggle` event). */
    pressed?: boolean;
    /** A select's or segmented choice's option value, or a range's number (no `change` event). */
    value?: string | number;
    /** A select's or segmented choice's options (the value stays if still offered, else the first). */
    options?: CommandOption[];
    /** A range's bounds (the value is clamped). */
    min?: number;
    max?: number;
}
/**
 * The framework's responsive toolbar (`ResponsiveToolbar.ts`): collapses into `Műveletek` when it does not fit or below
 * 768 px. Escape closes an open menu (also one opened with the mouse) and returns the focus to its toggle.
 */
export interface CommandBar extends Component<CommandBarEvents> {
    readonly toolbar: Suite.Toolbar;
    /**
     * Changes one item (also while it sits in the collapsed menu); an unknown id does nothing, an invalid value throws
     * `TypeError`. Changes from code report no event.
     */
    update(id: string, changes: CommandChanges): void;
    /** A toggle's state, a select's or segmented choice's value, a range's number; `undefined` for other ids. */
    value(id: string): boolean | string | number | undefined;
}
/**
 * A region of a page's panel tree (`PageLayout`): a leaf with its own `id` (`[a-z][a-z0-9_-]*`, unique, not starting
 * with `blade-`), or a branch of `rows`, `cols`, `tabs` or `accordion`; the options of a list view's `LayoutRegion`. At
 * most 6 levels and 30 regions; sizes 40–3000 px. A `tabs` branch holds 1–12 leaves, each a tab with its `header` as
 * the label and no other option; an `accordion` branch holds 1–12 leaves, each a section with its `header` as the label
 * and optionally `open`. Either branch takes the sizes and `resizable`; an `accordion` branch also `multiple`.
 */
export interface PageRegion {
    id?: string;
    /**
     * Plain text (escaped; a view's declared header arrives translated). In a `tabs` branch: the tab's label. On a
     * region of an `inner` layout (1–150 characters, FB-0227): a one-line frameless header above its content, the
     * region's accessible name; the content (`cell`, `attach`, `placeholder`) is below it and scrolls on its own, while
     * the sizes and `minHeight` are the whole region's. Change it with `PageLayout.header`.
     */
    header?: string;
    /**
     * A region of an `inner` layout with a `header` (FB-0227): a non-negative integer shown as a badge beside the title
     * (formatted in the locale, spoken as part of the name, such as "3 items"). Without `header` it throws `TypeError`.
     */
    count?: number;
    rows?: PageRegion[];
    cols?: PageRegion[];
    /** Tabbed leaves (`app.components.Tabs`); the last active tab is kept per page and user. */
    tabs?: PageRegion[];
    /** A `tabs` branch's logical selection key with `PageLayoutOptions.history`; use the same key across arrangements. */
    historyKey?: string;
    /** Stacked collapsible leaves (`app.components.Accordion`); the open sections are kept per page and user. */
    accordion?: PageRegion[];
    /**
     * A frameless layout inside this region (FB-0222): a `rows` or `cols` branch whose regions have no frame and are
     * divided by draggable lines. Its regions are ordinary regions of the page (`cell`, `attach`, `placeholder`, kept
     * sizes); this region itself keeps its header, size and collapsing but is not a mount target, and needs an `id`
     * only to keep its size or to collapse. Inside it: no collapsing, `tabs`, `accordion` or `inner`, and only a
     * region (not a branch) takes a `header` and `count`. A tree that is only `{ inner }` is frameless as a whole, for
     * the content of a tab or a region.
     */
    inner?: PageRegion;
    /** An `accordion` branch: several sections may be open at once (`AccordionOptions.multiple`). */
    multiple?: boolean;
    /** A leaf of an `accordion` branch: open at first (without `multiple`, at most one); default the first section. */
    open?: boolean;
    width?: number;
    height?: number;
    minWidth?: number;
    minHeight?: number;
    /** A draggable line after the region; for the last region of its branch, before it. */
    resizable?: boolean;
    collapsable?: boolean;
    collapsed?: boolean;
    /**
     * FB-0287, docs/toolkit.md#pagelayout-maximize: a `Teljes méret` button shows the region's content in a modal window
     * that fills the viewport (12 px from its edges), neither moved nor resized; `Eredeti méret`, the close button and
     * Escape put it back. On a leaf with a `header` (framed: in its panel header; of an inner layout: in its own header) or
     * on a `tabs` branch (at the end of its tab row; the window shows the tabs). Below 768 px the region leaves the
     * panels: a row with its title above the remaining ones opens it full screen. Anything else throws `TypeError`.
     */
    maximizable?: boolean;
}
export interface PageLayoutOptions extends ComponentOptions {
    /** The preference key of the panel sizes and collapsed panels (per page and user), usually the view id. */
    id: string;
    /** The declared panel tree, typically the view's `options.layout`; an invalid tree throws `TypeError`. */
    tree: PageRegion;
    /** The guard of every `tabs` branch (`TabsOptions.guard`, with the region ids as `from` and `to`). */
    guard?: TabsOptions["guard"];
    /** Binds branches with a `historyKey` to this page's selection history, including after a viewport switch. */
    history?: ViewHost;
    /**
     * The tree below 768 px (docs/toolkit.md#pagelayout-narrow): the same leaf regions (ids) as `tree` in another
     * arrangement, typically `tabs` or `rows` for side-by-side columns. Crossing the width rebuilds the panels in place and
     * moves every region's content (components, widgets, elements) with its placeholder, busy mark and header; sizes are
     * kept per arrangement. Another leaf set throws `TypeError`.
     */
    narrow?: PageRegion;
}
/** Events of `PageLayout`. */
export interface PageLayoutEvents {
    /**
     * A `collapsable` leaf collapsed or expanded: a header click, its keys, or `collapse`/`expand` of the page. A call
     * that changes nothing reports nothing.
     */
    collapse: {
        id: string;
        collapsed: boolean;
    };
    /** The layout switched between `tree` and `narrow` (its `Tabs`/`Accordion` are new: ask `tabsOf` again). */
    variant: {
        narrow: boolean;
    };
    /**
     * A maximizable region (a `tabs` branch: by its first tab) went into its full-size window or came back: its button,
     * its row below 768 px, the window's buttons, Escape, `maximize`, or a switch across 768 px.
     */
    maximize: {
        id: string;
        maximized: boolean;
    };
}
/**
 * What a region without content shows (`placeholder` of `PageLayout`, `Tabs` and `Accordion`,
 * docs/toolkit.md#loading-and-empty-states). Keys left out keep their value.
 */
/** What a content state's text says: nothing is there, nothing matches, or the data is not available. */
export type ContentStateKind = "empty" | "search" | "error";
/** The state of a project's own content area, from `app.ui.status` (docs/toolkit.md#content-state). */
export interface ContentState {
    /** Starts or ends a load: `aria-busy` at once, the spinner after 300 ms; the text waits meanwhile. */
    busy(on: boolean): void;
    /**
     * The text shown while not loading (plain text, 1–200 characters) under the picture of its `kind` (default
     * `"empty"`), or `null` for none (the content shows). Anything else throws `TypeError`.
     */
    text(text: string | null, kind?: ContentStateKind): void;
    /** Removes the state; idempotent. */
    destroy(): void;
}
export interface RegionPlaceholder {
    /** The region's own text (plain text, 1–200 characters), such as the selection it waits for; `null`: the default. */
    text?: string | null;
    /**
     * Content is coming: the loading indicator after a short delay (the text waits meanwhile). Content mounted into the
     * region ends it; on a region that holds content it is ignored (`busy(id, true)` of the owner marks a filled region).
     */
    busy?: boolean;
}
export interface PageLayout extends Component<PageLayoutEvents> {
    /** The cell of a declared region, a mount target of every component; an undeclared id throws `Error`. */
    cell(id: string): LayoutCell;
    /** Puts a Suite widget, a public component or a plain element into a declared region (released with the layout). */
    attach(id: string, content: Mountable): void;
    /**
     * A region without content (nothing mounted or attached, also after its component was destroyed) shows
     * `Nincs megjeleníthető tartalom.`, its own `text`, or while `busy` the loading indicator; content replaces it. A
     * tab or section region is its `Tabs` or `Accordion`'s. An undeclared id throws `Error`, other options `TypeError`.
     */
    placeholder(id: string, placeholder: RegionPlaceholder): void;
    /**
     * Marks a region whose content is about to change (`true`), such as a view of a record a running job will replace,
     * or ends the mark (`false`), docs/toolkit.md#loading-and-empty-states. While marked the content is `aria-busy` and,
     * after the usual delay, lies under the loading indicator (faded, still readable, taking no clicks or wheel
     * scrolling; focus inside stays); the status says `A tartalom frissül…` once. Mounting or replacing content and a
     * component's own loading keep the mark; only this call and destroying the layout end it. A tab or section region is
     * its `Tabs` or `Accordion`'s. An undeclared id and a region holding an inner layout throw `Error`, another `on`
     * `TypeError`.
     */
    busy(id: string, on: boolean): void;
    /**
     * The `Tabs` of the `tabs` branch that holds region $id in the arrangement shown now (to `select` it or follow
     * `change`), else `undefined`; after `variant` a new instance.
     */
    tabsOf(id: string): Tabs | undefined;
    /**
     * The `Accordion` of the `accordion` branch that holds region $id in the arrangement shown now (to `open` a section
     * or follow `toggle`), else `undefined`; after `variant` a new instance.
     */
    accordionOf(id: string): Accordion | undefined;
    /**
     * Changes the title (plain text, 1–150 characters) or the count (a non-negative integer; `null` hides the badge) of
     * an `inner` region declared with a `header` (FB-0227; with `narrow`, in either tree: one title and count shown
     * wherever the arrangement has the header), without rebuilding the layout; keys left out keep their value. An id
     * without a header, a region holding an inner layout and an undeclared id throw `Error`, other changes `TypeError`.
     */
    header(id: string, changes: {
        label?: string;
        count?: number | null;
    }): void;
    /**
     * Whether a `collapsable` leaf (in a `rows`/`cols` branch) of the arrangement shown now is collapsed; any other id
     * throws `Error`, with `narrow` also a leaf that is `collapsable` only in the other tree.
     */
    isCollapsed(id: string): boolean;
    /**
     * Collapses a `collapsable` leaf of the arrangement shown now (as `isCollapsed`) to its header, as its header click
     * does, and returns `true`. Not kept: the user's own choice stays in `UiPreferences` and applies when the page is
     * built again; a switch to the other arrangement does not carry it. Reports `collapse` when it changed.
     */
    collapse(id: string): boolean;
    /** Expands a `collapsable` leaf of the arrangement shown now (not kept, like `collapse`) and returns `false`. */
    expand(id: string): boolean;
    /**
     * Whether the arrangement below 768 px is shown: the `narrow` tree, or without one, with a `maximizable` region, the
     * tree with that region as a row (false otherwise).
     */
    readonly narrow: boolean;
    /**
     * Shows `maximizable` region $id of the arrangement shown (a `tabs` branch: any of its tabs) in its full-size window
     * (`true`; another region there goes back first) or puts it back (`false`), as its button does. Another id throws
     * `Error`.
     */
    maximize(id: string, maximized: boolean): void;
    /** The region in its full-size window (a `tabs` branch: its first tab), else `null`. */
    readonly maximized: string | null;
}
/** One section of `Accordion`: an id (`[a-z][a-z0-9_-]*`, unique) and a plain-text label (escaped). */
export interface AccordionSection {
    id: string;
    /** 1–80 characters. */
    label: string;
    /** A disabled section stays closed and cannot be opened; at least one section is enabled. */
    disabled?: boolean;
}
export interface AccordionOptions extends ComponentOptions {
    /** 1–12 sections in display order; an invalid list throws `TypeError`. */
    sections: AccordionSection[];
    /** Several sections may be open at once (and all may be closed). Default `false`: exactly one section is open. */
    multiple?: boolean;
    /**
     * The sections open at first (enabled ones; exactly one without `multiple`). Default: the remembered sections with
     * `id`, else the first enabled section.
     */
    open?: string[];
    /** Remembers the open sections per page and user under this key (`[a-z][a-z0-9_.-]*`). */
    id?: string;
}
/** Events of `Accordion`. */
export interface AccordionEvents {
    /** A section opened or closed (a header click, the keys, `open`, `close`, `toggle`); closings are reported first. */
    toggle: {
        id: string;
        open: boolean;
    };
}
/**
 * Stacked collapsible sections: a Suite Layout cell per section under its header (plain-text label), the open ones
 * sharing the height. Every section stays rendered and a closed one is hidden, so its content keeps its state and may
 * update while closed. Headers are buttons (`aria-expanded`) over labelled regions; Enter and Space toggle.
 */
export interface Accordion extends Component<AccordionEvents> {
    /** A section's cell, a mount target of every component; an undeclared id throws `Error`. */
    cell(id: string): LayoutCell;
    /** Puts a Suite widget, a public component or a plain element into a section (released with the accordion). */
    attach(id: string, content: Mountable): void;
    /** What a section without content shows (as `PageLayout.placeholder`); an undeclared id throws `Error`. */
    placeholder(id: string, placeholder: RegionPlaceholder): void;
    /** Marks a section whose content is about to change or ends the mark (as `PageLayout.busy`); an undeclared id throws `Error`. */
    busy(id: string, on: boolean): void;
    /** The open sections' ids in display order. */
    openSections(): string[];
    /** Whether a section is open; an undeclared id throws `Error`. */
    isOpen(id: string): boolean;
    /** Opens a section (without `multiple` the open one closes); returns whether it is open. A disabled one stays closed. */
    open(id: string): boolean;
    /** Closes a section; without `multiple` the open section stays open (`false`). Returns whether it is closed. */
    close(id: string): boolean;
    /** Opens a closed section or closes an open one (as a header click); returns whether it is open. */
    toggle(id: string): boolean;
    /** Changes a label or the disabled state; disabling an open section throws `Error`. */
    update(id: string, changes: {
        label?: string;
        disabled?: boolean;
    }): void;
}
/** One tab of `Tabs`: an id (`[a-z][a-z0-9_-]*`, unique) and a plain-text label (escaped). */
export interface TabDefinition {
    id: string;
    /** 1–80 characters. */
    label: string;
    /** A disabled tab cannot be opened; at least one tab is enabled. */
    disabled?: boolean;
}
export interface TabsOptions extends ComponentOptions {
    /** Height of this tab header row in CSS pixels. Defaults to the shared header row height. */
    headerHeight?: number;
    /** 1–12 tabs in display order; an invalid list throws `TypeError`. */
    tabs: TabDefinition[];
    /** The first active tab (an enabled one); default: the remembered tab with `id`, else the first enabled tab. */
    active?: string;
    /** Remembers the last active tab per page and user under this key (`[a-z][a-z0-9_.-]*`). */
    id?: string;
    /**
     * Asked before every change, also from `select`: `true` (or a promise of it) lets the change happen, anything else
     * keeps the current tab. A pending answer holds the change; a throw keeps the current tab and is logged.
     */
    guard?: (change: {
        from: string;
        to: string;
    }) => boolean | Promise<boolean>;
    /** Address the active tab through the owning page's selection key; URL state precedes the remembered tab. */
    history?: {
        host: ViewHost;
        key: string;
    };
}
/** Events of `Tabs`. */
export interface TabsEvents {
    /** Another tab became active (a click, the keys, `select`). */
    change: {
        id: string;
        previous: string;
    };
}
/**
 * Tabbed panels: the native Suite Tabbar as the tab row (plain-text labels), a Layout cell per tab, an optional guard,
 * the WAI-ARIA tab roles and the remembered tab. Every panel stays rendered and the inactive ones are hidden, so content
 * in another tab keeps its state and may update while hidden.
 */
export interface Tabs extends Component<TabsEvents> {
    /** The tab row (a header-only Suite Tabbar, `noContent`); the panels are cells of `layout`. */
    readonly tabbar: Suite.Tabbar;
    /** A tab's cell, a mount target of every component; an undeclared id throws `Error`. */
    cell(id: string): LayoutCell;
    /** Puts a Suite widget, a public component or a plain element into a tab (released with the tabs). */
    attach(id: string, content: Mountable): void;
    /** What a tab without content shows (as `PageLayout.placeholder`); an undeclared id throws `Error`. */
    placeholder(id: string, placeholder: RegionPlaceholder): void;
    /** Marks a tab whose content is about to change or ends the mark (as `PageLayout.busy`); an undeclared id throws `Error`. */
    busy(id: string, on: boolean): void;
    /** The active tab's id. */
    active(): string;
    /** Opens a tab like a click (guard included); resolves whether it is active. A disabled tab resolves `false`. */
    select(id: string): Promise<boolean>;
    /** Changes a label or the disabled state; disabling the active tab throws `Error`. */
    update(id: string, changes: {
        label?: string;
        disabled?: boolean;
    }): void;
}
/** Events of `CommandBar`. */
export interface CommandBarEvents {
    /** An item was clicked, also from the collapsed `Műveletek` menu. */
    click: {
        id: string;
    };
    /** A toggle was flipped by the user (also from the collapsed menu). */
    toggle: {
        id: string;
        pressed: boolean;
    };
    /** A select, segmented choice or range got a new value from the user. */
    change: {
        id: string;
        value: string | number;
    };
    /** An entry (`item`, its id) of popup menu `id` was picked. */
    select: {
        id: string;
        item: string;
    };
}
/** A component class bound to the application. */
export type ComponentClass<Options, Instance> = new (options: Options) => Instance;
/** One file of `Attachments`. */
export interface AttachmentItem {
    /** The upload action's id of a done file (`UploadResult.succeeded[].id`, or the given one); a local key before. */
    id: string;
    name: string;
    /** Bytes; 0 when unknown (a given file). */
    size: number;
    status: "uploading" | "done" | "failed";
    /** 0–100 while uploading. */
    percent?: number;
    /** A failed file's message (plain text). */
    error?: string;
}
export interface AttachmentsOptions extends ComponentOptions {
    /** The upload target (`Uploads.open` without files): files go through the page's one uploader in the background. */
    upload: Pick<UploadOpenOptions, "resource" | "action" | "target" | "targetLabel" | "policy">;
    /** The list's accessible name (plain text), such as `Csatolmányok`. */
    label: string;
    /** Files already attached (done). */
    items?: {
        id: string;
        name: string;
        size?: number;
    }[];
    /**
     * Called before a done file leaves the list (the server-side discard); a rejection keeps it and shows its message.
     * Failed files leave without it.
     */
    remove?(item: AttachmentItem): void | Promise<void>;
    /** A thumbnail URL for a done file (for example `app.server.url(...)`), or `null` for the file type's icon. */
    thumbnail?(item: AttachmentItem): string | null;
}
export interface AttachmentsEvents {
    /** Files were added, progressed, finished, failed or left. */
    change: {
        items: AttachmentItem[];
    };
    /** A file left the list (its × button, Delete/Backspace, `remove`). */
    remove: {
        item: AttachmentItem;
    };
}
/**
 * The files attached to something being written (a message, a request): chips with name, progress and a remove
 * button, over the page's one uploader (docs/toolkit.md#attachments). Delete or Backspace on a chip removes it.
 */
export interface Attachments extends Component<AttachmentsEvents> {
    /** Queues files (a drop's DataTransfer: synchronously in the drop handler). */
    add(files: File[] | FileList | DataTransfer): void;
    /** Opens the browser's file chooser for the target's policy. */
    choose(): void;
    items(): AttachmentItem[];
    /** The ids of the done files, in order (what a send passes on). */
    ids(): string[];
    /** A file is still uploading (a send waits). */
    readonly pending: boolean;
    /** Removes a file as its × button does; resolves whether it left. */
    remove(id: string): Promise<boolean>;
    /** Empties the list without `remove` (after a send). */
    clear(): void;
}
export interface StepsOptions extends ComponentOptions {
    /** 1–20 steps in order. */
    steps: StepDefinition[];
    /** The list's accessible name (plain text). */
    label: string;
    /** The current step at first; default none (every step pending). */
    current?: string;
}
/**
 * A phase list (docs/toolkit.md#steps): an ordered list whose steps show pending, current (`aria-current="step"`), done
 * or failed by icon and text, not colour alone. Changes are announced politely.
 */
export interface Steps extends Component<Record<string, never>> {
    /** Makes a step current: the earlier ones done, the later ones pending; `null` marks every step done. */
    current(id: string | null): void;
    /** Sets one step's state; an undeclared id throws `Error`. */
    state(id: string, state: StepState): void;
    /** The steps' states in order. */
    states(): {
        id: string;
        state: StepState;
    }[];
    /**
     * Replaces the steps (checked as the option). `current` names the new current step; without it the current step stays
     * current if the new list declares it, else every step is pending.
     */
    steps(steps: StepDefinition[], current?: string): void;
}
/** `Application.components`. Each class needs no shell internals beyond the `Application` it is bound to. */
export interface Components {
    readonly ListView: ComponentClass<ListViewOptions, ListView>;
    readonly RecordForm: ComponentClass<RecordFormOptions, RecordForm>;
    readonly SettingsForm: ComponentClass<SettingsFormOptions, SettingsForm>;
    readonly RecordDetails: ComponentClass<RecordDetailsOptions, RecordDetails>;
    readonly Tree: ComponentClass<TreeOptions, Tree>;
    readonly FileManager: ComponentClass<FileManagerOptions, FileManager>;
    readonly FilePicker: FilePicker;
    readonly Calendar: ComponentClass<CalendarOptions, Calendar>;
    readonly DiagramEditor: ComponentClass<DiagramEditorOptions, DiagramEditor>;
    readonly MediaPlayer: ComponentClass<MediaPlayerOptions, MediaPlayer>;
    readonly TextDiff: ComponentClass<TextDiffOptions, TextDiff>;
    readonly JobView: ComponentClass<JobViewOptions, JobView>;
    readonly SandboxFrame: ComponentClass<SandboxFrameOptions, SandboxFrame>;
    readonly CommandBar: ComponentClass<CommandBarOptions, CommandBar>;
    readonly PageLayout: ComponentClass<PageLayoutOptions, PageLayout>;
    readonly Tabs: ComponentClass<TabsOptions, Tabs>;
    readonly Accordion: ComponentClass<AccordionOptions, Accordion>;
    readonly Attachments: ComponentClass<AttachmentsOptions, Attachments>;
    readonly Steps: ComponentClass<StepsOptions, Steps>;
}
/**
 * Sign-in extension point (docs/shell.md#sign-in-modules): the restricted API a project's sign-in module receives on
 * the sign-in, e-mail confirmation and password-change pages. Runtime: `src/SignIn.ts`.
 *
 * Trust: a sign-in module is trusted project code like `modules`, on a page that holds the password field. The
 * restriction is the contract (no transport, identity, registries, CSRF token or form values), not isolation;
 * untrusted code never runs here (it belongs in `SandboxFrame`, and not on the sign-in pages).
 */
/** The signed-out page kind, equal to `data-blade-page` on `<html>`. */
export type SignInPage = "sign-in" | "confirmation" | "password-change";
/**
 * Default export of a sign-in module (`ApplicationDefinition::$signInModules`, JSON `application.sign_in_modules`).
 * The shell mounts the window first, then imports every declared module in parallel and calls the exports in
 * declaration order. A failed import, a missing default export, a throw, a rejection or more than 5 s (per import
 * and per call) is reported on the console and skipped; the sign-in always works.
 */
export type SignInModule = (app: SignInApplication) => void | Promise<void>;
/** The restricted application object of a signed-out page; one per page load (each page kind is its own load). */
export interface SignInApplication {
    /** Contract generation; the same value as `Application.apiVersion`. */
    readonly apiVersion: 1;
    /** Which signed-out page this is. */
    readonly page: SignInPage;
    /** The page's server-provided catalog (framework and project texts of the locale). */
    readonly i18n: SignInI18n;
    /** The applied factory theme (the signed-out pages never use skins). */
    readonly theme: SignInTheme;
    /** The DHTMLX Suite namespace the shell uses (same instances and theme state); never bundle a second Suite. */
    readonly dhx: typeof import("@dhtmlx/suite");
    /** Empty elements inside the window, above (`header`) and below (`footer`) the form; the window refits to them. */
    readonly slots: SignInSlots;
}
export interface SignInI18n {
    /** Message for `key`, `{name}` placeholders from `params`; the key itself when no catalog has it. Plain text. */
    t(key: string, params?: Record<string, unknown>): string;
    /** Active locale code. A language switch reloads the page. */
    locale(): string;
}
export interface SignInTheme {
    /** Applied DHTMLX theme: `blade`, `light` or `dark` (also under Blade Night). */
    current(): string;
    /** Called after each theme switch until `signal` aborts. */
    onChange(listener: (theme: string) => void, options?: {
        signal?: AbortSignal;
    }): void;
}
export interface SignInSlots {
    readonly header: HTMLElement;
    readonly footer: HTMLElement;
}
/**
 * Public type entry of the 61ade toolkit API (docs/toolkit.md). The runtime is the `Application` the shell hands to
 * every module (`src/app/Application.ts`); its contract generation is `Application.apiVersion` (type `ApiVersion`).
 * `tools/build.mjs` emits `dist/admin.d.ts` from this file for project modules (development use only); it may only
 * re-export `./types` and the import-free `./sign-in`, so `admin.d.ts` declares no run-time value a module could try
 * to import.
 */
