# Demos: full feature demo and starter admin

Status: implemented and verified on 2026-10-21
([FB-0044](feedback.md#fb-0044--demók-szétválasztása-checkboxos-fiókállapot-oauth-kétfaktor-parancsos-levél-nyelv-api-kulcs));
user acceptance is not claimed.

The demos share the Composer consumer `examples/demo-app` and managed server.
The starter and tenant demos have separate SQLite stores; the public example
reuses the feature store, with its own session and cookie path:

| Demo | URL | Definition | Data | Purpose |
| --- | --- | --- | --- | --- |
| Full feature demo (kitchen sink, R11) | https://demo.61ade.com/ | [application.php](../examples/demo-app/application.php) | `tmp/web/features.sqlite` | Every demonstrable capability on synthetic data. |
| Starter admin | https://demo.61ade.com/admin/ | [admin-application.php](../examples/demo-app/admin-application.php) | `tmp/web/admin.sqlite` | Exactly the mandatory starter: login, language/theme selectors and admin module. |
| Public access | https://demo.61ade.com/public/ | [public-application.php](../examples/demo-app/public-application.php) | `tmp/web/features.sqlite` | Catalogue without login; Sign in switches to the member's rights. |
| Tenant demo | https://demo.61ade.com/tenants/ | [tenant-application.php](../examples/demo-app/tenant-application.php) | `tmp/web/tenants.sqlite` | The starter admin with optional [multi-tenancy](tenancy.md) on. |

## Public access demo

Open https://demo.61ade.com/public/#view=demo_catalog without signing in. The
ordinary catalogue view is available through the dedicated `guest@example.test`
account, which has only `demo_catalog.list/get` UI grants and an unknown random
password. Notes and administration require a member with their own grants.
**Sign in** is immediately before the rightmost logo on desktop and immediately
after the controls hamburger on phones, where the public shell hides the logo.
Sign in opens over the current catalogue without clearing it; Cancel before a
challenge keeps its filters and view instance without reloading. Sign in as
`demo@example.test` / `61ade-demo` to see the member's notes/admin views, then log
out to return to the public catalogue. The URL's view address is kept.

The definition uses the public `ApplicationDefinition.publicIdentity` contract,
the existing catalogue module and normal account administration. Its runtime is
`tmp/web/public`, session `blade_public_demo`, cookie path `/public/`, assets
`../assets`; `features.sqlite` and its guest grants are prepared by the existing
setup script. The same visitor sandbox rules apply. Polling is used in visitor
sandboxes; the shared developer instance also uses the existing WebSocket service
at `/live/public`. No extra service or host configuration is required.
See [public access](authentication.md#public-access) for setup, shared-identity
limits, API/CSRF behavior and account revocation. Other demos keep mandatory login.

Use this single development environment directly. Visitors work in their own
[sandbox](#visitor-sandboxes); development and testing use the shared instance
through the developer key. Development and testing happen
there; there is no deployment, post-deployment testing or project backup workflow
([FB-0049](feedback.md#fb-0049), [FB-0051](feedback.md#fb-0051)).
CLI fixture tools do not establish a second environment.
See [development](development.md#development-environment) for build/asset preparation.

The feature demo's sign-in footer displays the shared synthetic credentials
`demo@example.test` / `61ade-demo` as selectable text; the input fields remain
empty.

<a id="tenant-demo-tenants"></a>

## Tenant demo (`/tenants/`)

[Multi-tenancy](tenancy.md) is opt-in and changes what every view returns, so it
has its own application instead of entering the full feature demo. The full
demo and the starter admin keep tenancy off, which is what keeps their
behavior, rendering and suites unchanged (the exception to the
[continuous extension](#continuous-extension-mandatory) rule).
Tenants `Alfa` and `Béta`; password `61ade-demo`:

| Account | Memberships | Shows |
| --- | --- | --- |
| `demo@example.test` (admin, editor) | Alfa, Béta | Tenant selector in the navigation row; Administration → Tenantok, `Tenantok` on Users, tenant on API keys |
| `single@example.test` (editor) | Alfa | No selector; Alfa projects and tasks only |
| `none@example.test` (editor) | none | "Nincs hozzárendelt tenant" in the lower bar; only `Közös hirdetőtábla` |
| `shared@example.test` (editor, shared editor) | none | Only the [shared](tenancy.md#shared-rows) `Tételek`, which it creates and edits (role key `shared_editor`) |

`Tenant demó` → `Projektek` and `Feladatok` are tenant-scoped (the task's project
choice is a scoped lookup); `Közös hirdetőtábla` is global. The editor role is
global, and membership decides where it applies.

`Kategóriák` is a global two-level hierarchy with two
[count fields](workspaces.md#count-fields): `Tételek (alkategóriákkal)` counts
the tenant-scoped `Tételek` of the category and its subcategories (the item's
category or that category's parent, a scope-only computed field), and
`Jegyzetek (közvetlenül)` the notes attached directly. Switching the tenant
changes the counts (Alfa: Documentation 5 / 2; Béta: 2 / 1, both with the
shared items); an archived item stops counting; `none@` sees the categories
without counts. `Tételek` sits beside the category tree
([tree navigation](workspaces.md#tree-navigation)), whose nodes all show one
tag icon (`icon: 'bi bi-tag'`, [tree icons](toolkit.md#tree-icons)). It declares
[shared rows](tenancy.md#shared-rows): two shared items (tenant `''`, `Forrás`
`Shared`, a computed column over the tenant column) appear in every tenant
beside its own, read-only (`Módosítás` and `Törlés` disabled), and `shared@`
edits them without a tenant.
Checks: `php8.4 tests/shell/counts.php`, shell `count-fields.spec.cjs`.

[View availability](workspaces.md#view-availability): `Tenant demó` →
`Szolgáltatások` lists the active tenant's services with an editable
`Bekapcsolva` switch (Alpha: on, Beta: off). Select a service and open
`Beállítások` (gear icon) to edit the same switch in a form: the one `update`
action uses an optional [command caption](workspaces.md#action-command-label),
also in the window title and the phone's `Műveletek` menu. `Visszajelzések` (group
`Ügyfélszolgálat`, with an attention count of new feedback) is offered only
while the tenant's `feedback` service is on. In Beta the group, the menu entry,
the count and the address `#view=tenant_feedback` are absent. The switch
reloads the shell, and the view comes back with Beta's retained feedback.
Checks: `php8.4 tests/shell/tenancy.php`, shell `tenancy.spec.cjs`
(`view availability`).

[Tenant singleton](tenancy.md#tenant-singleton): `Tenant demó` →
`Tenant beállítások` is one settings record per tenant. It opens empty, the
first save creates it, and the other tenant keeps its own; `Projektek száma` is
a computed field. Checks: the same PHP script, shell `tenancy.spec.cjs`
(`tenant singleton`).

[Sub-views](workspaces.md#sub-views), one per kind:

In cards, the child-list button overlays the cover's upper-right corner, or
stays in the footer without a cover. In tiles, it spans the cover's bottom edge;
neither overlay increases the item's height. The media-library demo offers both
presentations through its native view selector.

| Where | Sub-view | Shows |
| --- | --- | --- |
| Administration → `Tenantok` | access list (`blade_tenant_members`, embedded, `select: false`) | Every user with the editable `Hozzáférés` switch; rows are not selectable and the toolbar stays on the tenant; the toolbar's `Hozzáférések` opens the same list (switch only) in a window; on a phone the card's `Hozzáférések (n)` button (users with access) opens the window |
| `Projektek` | the project's tasks (not embedded: `Feladatok` keeps its menu entry) | A tenant-scoped child list with the editable `Kész` switch; top-level tasks only |
| `Feladatok` | subtasks (the same resource: a hierarchy) | Top-level tasks; a task expands to its subtasks; a selected subtask takes the toolbar over; `Alelemek` opens the hierarchy below the task in a window |
| Feature demo → `Médiatár` | the default contents using the item (JSON `view.subview`) | A usage preview declared in [signage.json](../examples/demo-app/modules/signage.json) | Setup adds the tenant demo to
the same `setup-workspace.php` run.

<a id="alapadmin-admin"></a>

## Starter admin (`/admin/`)

Menu: `Adminisztráció` → Users, Roles, Role memberships, Role permissions and
Individual permissions, plus the root `API-kulcsok` item. No business modules. Hungarian/English
selector and per-account default language. Login:
`demo@example.test` / `61ade-demo`; the first admin comes from explicit
`Permissions::grantAdministration` in setup.

Assembly is account mapping plus [Administration::register](admin.md#kötelező-adminmodul-egy-lépésben).
The subpath uses `cookiePath: '/admin/'`, `assets: '../assets'`; see [shell](shell.md).

<a id="teljes-feature-demó-"></a>

## Full feature demo (`/`)

| Area | Demonstration | Try |
| --- | --- | --- |
| Password login | E-mail/password, 90-day remember option | `demo@example.test` / `61ade-demo` |
| [Image and connect sources](shell.md#image-and-connect-sources) | The optional demo setting `BLADE_DEMO_MAP_SOURCES=1` declares synthetic tile and geocoding origins in `application.php`. It defaults to off and initiates no requests. | Compare the PHP policy before and after sign-in. Use browser routes for the PNG and CORS API responses. See [FB-0306](feedback.md#fb-0306) for the managed header limitation. |
| E-mail second factor | Code after password; formatted message with project text/color overrides | `twofactor@example.test` / `61ade-demo`; code in [mailbox](#demó-postafiók-mailbox) |
| OAuth (AuthHandler) | External-account button → native provider overlay; existing OAuth-enabled accounts only, no password | Native Google/Facebook buttons; missing keys show setup feedback, configured keys start the real provider flow; [setup](authentication.md#szolgáltatói-beállítás-google-facebook), HTTPS required |
| Language | Hungarian/English selector before theme, language row in login form, account default used for login and mail | `twofactor@example.test` defaults to English |
| [View submenu](shell.md#submenus-within-view-groups) | Two read-only views share a submenu and show its label in their location bar | Open Skinek → Classic fantasy, then Lapnéző or Szövegek |
| Menu group separator | Optional `menuSeparators` inserts one native separator before a declared view group; ACL, declaration order, current-view marking and the compact menu are preserved | The demo leaves group separators off; the existing separator before logout remains |
| Menu icons ([FB-0216](feedback.md#fb-0216)) | Every menu view, static menu item, view group (`menuGroupIcons`) and project command declares its own icon, distinct within the application's menu ([icon choice](icons.md#icon-choice)); the framework's `Adminisztráció` group shows `bi-sliders` | Open `Feature demó`, `Digitális kijelző` and `Adminisztráció`: no entry repeats another's icon or shows a fallback |
| User admin | Disabled, OAuth, e-mail confirmation, default language as form/grid checkbox/select | Administration → Users |
| ACL | Roles, memberships and catalog-based rules | Administration |
| API keys | Once-only secret, multiselect action scope, revocation checkbox | Root menu → API keys |
| Workspace | Filters, sorting, panel forms, cards, inline text/select/checkbox edits, related storage, pattern validation, multiselect, delete, marks and bulk business action | Feature demo → Tasks; Notes |
| Section column sizing | The project's `record-groups.css` sets the shared section columns to `1:2`; unequal amounts of content keep equal section heights in a row (`Alapadatok` beside the reason's group), with content at the top. Below 492 px of record content, the sections stack using CSS alone ([section columns](workspaces.md#card-group-columns)) | Feature demo → Mellékletek → Kártyák and Adatok; narrow the panel or viewport |
| Business rule hook | `after_save` rule across main and related storage: an in-progress task cannot turn notifications off; the field error rolls the save back (form and inline edit) | Tasks → set `Folyamatban` with `Értesítés` off |
| Project field type and command (toolkit D4) | The demo module's `demo.rating` editor/display on `Prioritás` (forms, table cell and card edit windows, details) and the `Másolás szövegként` record command ([D4](#toolkit-d4-tasks)) | Tasks → `Prioritás` stars; select or mark tasks → `Másolás szövegként` |
| Mounted page selections | The D5 playlist editor keeps its media library cursor and details/settings tab in the address | Choose an asset, switch tabs, choose another asset, then use Back and Forward or open the copied address |
| Large list | 1801 read-only rows, server-side sorting/filtering and virtual scrolling with a bounded client window. Narrow the name column to try its [clipped-text tooltip](workspaces.md#grid-cell-tooltips). | Feature demo → Mérések |
| Field-level ACL | Read-only account; the description field is denied on list/get, so details, cards and responses never contain it | `reader@example.test` → Tasks |
| File manager | Two panels with independent Drive A/B/C mounts and a draggable divider, each switchable between file listing (row marking, MIME icons) and a folder tree with files, new folder (depth ≤ 5), copy/move to the opposite panel with the conflict dialog, the framework [uploader](uploader.md) (txt, md, csv, json, png, jpg, mp4, webm, mp3, wav, m4a; 5 MB, 20 files; chunked and resumable, folders, paste, background with a shell indicator), TXT editor with revision conflicts; listing/tiles/tree per panel with server search, type filter, sort and paging; rename (F2), delete (Del, real delete policy), single-file and streamed ZIP download; drop/paste onto a panel; image viewer, video and audio player streamed with HTTP Range, 320 px WebP thumbnails from background tasks, content in a disk store; desktop only (`desktopOnly`), narrower windows show a notice; [details](files.md) | Feature demo → Fájlkezelő; `reader@example.test` browses and reads only; below 768 px |
| Network topology builder | Visual diagram editor: drag network elements from the palette, move them, connect them by the element handle with Ethernet/fibre/Wi-Fi/VPN/WAN connections, edit captions and details in the property form, save with revision check; define new element types (name, glyph, shape, colour) at runtime; two synthetic topologies; desktop only; [details](diagrams.md) | Feature demo → Hálózati topológia; `reader@example.test` views only |
| Static image column | Fixed catalog: image file names as a table cell, `Csempék` tile, card and details image; a missing file shows the placeholder, values with `..`, `/`, a scheme or a bad extension show none; the files are `examples/demo-app/public/demo-images/` ([static image column](workspaces.md#media-tiles)) | `Feature demó` → Katalógus |
| Registry editor (tree navigation, conditional fields) | `Regisztrációs adatbázis` ([registry.json](../examples/demo-app/modules/registry.json)): a Windows registry editor imitation. The key tree (`Registry::tree` over the `Kulcsok` hierarchy) loads children on expansion and shows each key's icon from a computed icon column (`icon_field`: root keys a drive stack, other keys a folder), its toolbar adds, edits (renames or moves, guarded against cycles) and deletes keys (with their subtree and values); the value list beside it is scoped to the selected key. The value form shows the editor of the chosen `Típus` only (`visible_when`): text, multi-line text, hexadecimal DWORD/QWORD or a byte string, each with its own pattern; the `Adat` column is computed SQL | Feature demo → Regisztrációs adatbázis; `reader@example.test` browses only |
| Tree component and toggle command | `Kulcsböngésző` ([D8](#d8-key-browser)): the public `Tree` beside tabs of a scoped value list and key details, and value details; the list's pinned toggle `Alkulcsok értékei` switches between the key's own values and its subkeys' with one shared set of view choices; on the subkey scope `Hozzáadás` presets the key; the computed parent is a scope-only field | Feature demó → Kulcsböngésző: arrows, Space, Enter, `*` and `Mindet kinyit` / `Mindet bezár` in the tree; the toggle in the values toolbar; reload |
| Conditional sections | `Értesítési szabályok` ([notifications.json](../examples/demo-app/modules/notifications.json)): notification rules in accordion form sections whose sections follow a field's value ([conditional sections](workspaces.md#form-section-conditional), `section_visible_when`): the `Értesítés bekapcsolva` checkbox shows the section-filling `E-mail szövege` and `SMS szövege`, the `Kézbesítés` choice one of `Azonnali kézbesítés`, `Napi összesítő` and `Ütemezés`. A hidden section disappears with its header, its required fields are not checked, and the server keeps their stored texts: `Heti összefoglaló` is switched off and still holds its texts, which return when it is switched on | Feature demó → Értesítési szabályok: `Hozzáadás`, untick `Értesítés bekapcsolva`, change `Kézbesítés`; `Módosítás` of `Heti összefoglaló`, tick `Értesítés bekapcsolva` |
| Provider list | `Szolgáltatásjelentés` ([service-report.php](../examples/demo-app/service-report.php)): 36 synthetic service rows computed in PHP on every read, not an SQL table ([provider lists](workspaces.md#provider-lists)). It has the standard header filters, search, sort, counts, cards, `Adatok` with the `Részletek` section and the list's notice (the report's generation time, toned `warning` while a service is down). The menu attention counts the down services. The states change every minute, so the live list refreshes on its own. `Újraellenőrzés` is a consumer action on a provider row, and double-click opens the record view `Szolgáltatáslap` (`demo.service-page`, [service-report.ts](../examples/demo-app/frontend/src/service-report.ts)) | Feature demó → Szolgáltatásjelentés: filter `Régió`, search `Fizetés`, sort `Válaszidő (ms)`, `Adatok`, `Újraellenőrzés`, double-click a row |
| Long-running job | `Régióellenőrzés` on a `Szolgáltatásjelentés` row ([service-report.php](../examples/demo-app/service-report.php), [jobs](workspaces.md#jobs)): a `job: true` action on 61ade's `JobQueue`, run after the response. It takes one step per service of the row's region, about 1.5 s each, and logs every service (warnings and errors for slow and down ones) with a checkpoint per step. The job window shows the stage, progress, `Lépés: n / 9`, elapsed time, log and the result. `Megszakítás` stops it; reloading the page asks first and reopens the running job | Feature demó → Szolgáltatásjelentés: select a row, `Régióellenőrzés`; `Megszakítás`; start again and reload |
| Stored file field | `Mellékletek` ([attachments.php](../examples/demo-app/attachments.php)): a record with a role, a reason and an image the project stores itself (a content-addressed directory and pending rows), not in a file manager mount; the image uploads in the background by the native dialog, paste or drop and is saved with the other fields in one save; `Mégse` leaves no record; the edit form shows the stored image through the project's GET action; the list's `Fájlnév` is a computed column of the project's rows ([stored file field](workspaces.md#stored-file-field)). The image and a second one (`Részletkép`) form the collapsible `Képek` section, closed while the record holds no image; the title and the role form the fixed `Alapadatok` section ([form sections](workspaces.md#form-sections)); the role is chosen at create and shown read-only by `Módosítás` ([read-only fields](workspaces.md#read-only-fields)). With `Képek` open the window stops at 800 px and the fields scroll above the action row ([window sizing](workspaces.md#window-sizing)); the demo declares no application `windowMaxHeight`, since its window specs check the 800 px default (`record-forms.spec.cjs` checks a declared one through a fixture bootstrap). The cards (one per row) and `Adatok` show `Alapadatok` and `Képek` (`Fájlnév`) as groups and the reason, a long text outside the sections with `column.placement: 'group'`, as a group of its own between them, titled `Indoklás` with six lines in a card: `Alapadatok` and the reason side by side, `Képek` in the next row ([card groups](workspaces.md#card-groups), [long-text placement](workspaces.md#long-text-placement)) | Feature demó → Mellékletek: `Hozzáadás`, open `Képek`, paste an image with Ctrl+V, `Mentés`; `Módosítás` (the role read-only, `Képek` open), drop another image; `Nézet: Kártyák`, double-click a card |
| Accordion form sections, form rows | `Kapcsolatok` ([contacts.php](../examples/demo-app/contacts.php)): a contact of many short fields whose create and update forms declare `formSections: 'accordion'` and `flushSections: true` ([accordion form sections](workspaces.md#form-accordion)) and lay out the short fields in [form rows](workspaces.md#form-rows): the name and the organization side by side under the window's title, `Beosztás`, a double-width `E-mail` and `Telefon` in `Elérhetőség`, `Irányítószám`, `Település` and `Ország` in `Cím`, the contact method beside the newsletter checkbox in `Beállítások`; `Weboldal`, `Utca, házszám` and the section-filling note and photo take the full width. The window opens as wide as its widest row; a narrow window or a phone stacks every row into one column. Below the name, edge to edge, the collapsible `Elérhetőség` (open), `Cím`, `Beállítások`, `Megjegyzés` and `Fénykép` under the `Accordion` component's header, one open at a time; `Megjegyzés`, `Fénykép` and `Galéria` are [section-filling fields](workspaces.md#form-section-fill): the open section is the note's text area (opening it focuses the caret at the text's end), the photo's drop area (a stored image in the `Mellékletek` store), or the gallery's upload zone and queue of up to six images ([several stored files](workspaces.md#stored-file-multiple)); the window keeps its size when another opens, and a section taller than its share scrolls its own fields. A missing e-mail opens `Elérhetőség`. The `Mellékletek` forms keep the framed panels | Feature demó → Kapcsolatok: `Hozzáadás`, open `Cím`, then `Beállítások` (the window stays the same), `Megjegyzés`, `Fénykép` (drop an image) and `Galéria` (several images), `Mentés` without an e-mail; narrow the browser window below about 880 px, or open it on a phone, to see the rows stack |
| Delegated access | `Gyűjtemények` ([collections.json](../examples/demo-app/modules/collections.json)): synthetic collections A, B and C, with the consumer-owned tables `demo_collection_readers` and `demo_collection_writers` declared as `storage.delegation`. `delegate@example.test` has `delegated` rules on `list`, `get` and `update`: it lists and opens A and B, edits only A (B offers no `Módosítás`) and cannot reach C, also by a forged id. The demo account's ordinary `all` grants see, create and edit all three ([delegated access](access-and-actions.md#delegated-access)) | Feature demó → Gyűjtemények as `delegate@example.test` / `61ade-demo`, then as `demo@example.test` |
| Menu attention | `Jóváhagyások` ([approvals](#approvals-attention)): a live count of the pending items on the entry, its branch and `Menü`, in the warning tone; the plain entry at zero | Change an item's `Állapot` and watch the menu; `reader@example.test` sees no entry |
| Filter dialog and quick filters of a page's own toolbar, time-range filter | `Üzenetek` ([D14](#d14-message-list)): a page toolbar above a list scoped to one folder; `Szűrés…` opens the list's own filter dialog (no folder, no arrival input), `Olvasatlan` and `Érkezés` (`Ma`, `Tegnap`, the browser's local day as a UTC interval) each change one condition and keep the others; Reset in the dialog releases both | Feature demó → Üzenetek: type a subject in `Szűrés…`, then `Olvasatlan` and `Tegnap`; `Üzenet érkezése`; untick an `Olvasatlan` cell; switch `Mappa`; 390 px |
| Value tones, emphasized records, attention label, computed select | `Változások` ([change inbox](#changes-inbox)): unseen rows and cards bold with a hidden `Új` marker, toned `Hatókör` and `Jóváhagyás` labels (the latter computed from `Jóváhagyások`), the entry named `Változások, 3 új` | Tick `Látott` and watch the row and the menu; filter `Jóváhagyás`; open it at 390 px for the cards |
| Menu command, long-lived window | `Munkaasztal` ([D9](#d9-workbench)): an emphasized command in the menu row of every view opens a non-modal work window that keeps its note across navigation, maximizes into the workspace and reopens where it was left; the entry also shows the pending approvals' count | Click `Munkaasztal`, write a note, open other views, Back; `Ablak maximalizálása`; move it, reload and reopen; at 320 px the entry shows its icon only |
| Location bar | Every page view's [location bar](shell.md#location-bar) below the menu row: the menu path, a record page's source path and record title (`record_title`), the task page's own levels (`host.setLocation`: the task, the open tab and the selected note), and the note page under its parent task (`parent`: `Feature demó › Feladatok › ‹task› › ‹note›`, the task a link); the middle levels collapse into `…` on a long path, a phone shows the parent and the current level. The application switches the [Back button](shell.md#location-bar-back) on (`locationBack: true` in `application.php`): `←`, a divider, then the levels, with history Back disabled on the tab's first entry; `Feladatlap` overrides Back on its secondary tabs to return to the first tab, then opens `Feladatok` via `location_back_target` even on a direct landing; the levels are text only, and `Mérések` (`location_back: false`, `location_icons: true`) has no button and shows its [level icons](shell.md#location-bar-icons) | Feature demó → Feladatok: the bar shows `← │ Feature demó › Feladatok`, `←` returns to the previous place; open `Mérések` (no button, icons); a direct link to `Feladatok` has `←` disabled; open a direct link to `Feladatlap`, switch to `Vázlat`, then click `←` twice to return to `Munka` and `Feladatok`; double-click a note, reload, click the task in the bar; narrow the window below 768 px |
| Bootstrap Icons | The shell, built-in commands, file/media types and player controls use the bundled icon catalog ([icons](icons.md)); the work window shows `bi bi-clock-history` and `bi bi-sliders` | Open `Munkaasztal`, file/media views and the viewer in each theme; narrow the window to see the same icons in collapsed menus |
| Popup menu, panel header | `Munkaasztal` ([D9](#d9-workbench)): `CommandBar` header (the draft's title) and composer rows whose `popup` items carry the menus: `Előzmények` (drafts grouped `Ma` / `Az elmúlt 7 nap` / `Régebbi`, the current one checked, a time as detail, scrolling) and the model picker (`Automatikus`, the models, the chosen model's efforts) with the APG menu-button keys ([popup menu](toolkit.md#popup-menu), [header](toolkit.md#commandbar-title)) | Open `Munkaasztal`, then `Előzmények` and `Modell: …` by mouse and with ArrowDown/Enter/Escape/Tab; at 390 px; in every theme |
| Text difference | `Szövegváltozatok` ([D10](#d10-text-revisions)): append-only revisions of a ~60 000-character handbook and a short letter; the project record command `Különbség` compares the selected revision with the previous one in the [TextDiff](toolkit.md#textdiff) component: removed and added lines with signs and word highlights, unchanged stretches folded, `+N −M` in the title, side by side in a wide window | Select a handbook revision → `Különbség`; `n`/`p` or F7/Shift+F7, open a fold, `Egymás mellett`; the first revision; at 390 px |
| Sized image in the details, a media field alone in its section | `Médialapok` ([D11](#d11-media-sheets)): the image at its `details_width` (480 px) by the file's ratio beside the data, its section without a label row, and the brief below them across the width, on the record page (a plain `RecordDetails`) and in `Adatok` | Open a sheet and scroll it; go to 390 px; the sheet without an image; `Adatok` |
| Inner layout of a panel, a field subset of the details, passive image stage | `Médiaböngésző` ([D12](#d12-media-browser)) shows the sheet's data (`RecordDetails` with `fields`), image (`MediaPlayer`) and brief in frameless regions of a `PageLayout` inner layout. | Switch between sheets with and without an image. Drag the inner lines, reload, double-click a line, collapse `Médialapok` and try 390 px and English. |
| View guides | Every view that opens as a page (menu entries and the record views `Médianéző` and `Lejátszásilista-szerkesztő`) has a closable `Útmutató` window saying which 61ade capability it demonstrates and what to try; it opens automatically once per user and view in the same browser profile, and the top row's `Útmutató` button (left of the language selector; in the `Beállítások` controls menu below 768 px) shows it again. The administration and API-key views get theirs through `ApplicationDefinition` `guides` (`blade_demo_admin_guides()` in `common.php`), `Jegyzetek` through `SqlResource::register()` `guide`; the tenant demo uses both. The starter admin has none ([FB-0044](feedback.md#fb-0044--demók-szétválasztása-checkboxos-fiókállapot-oauth-kétfaktor-parancsos-levél-nyelv-api-kulcs)) | Any guided menu entry. Revisit it after signing out and back in, then open the guide from the top row. |
| Record activation | `Polcok` declares `activate: subview`: double-click or Enter on a shelf in the table, `Kártyák` or `Csempék` opens its `Polc tételei` window, also for the empty `Empty shelf`; in the window an item's double-click runs its registered `Készlet` action (toast, `activate: stock`); `reader@example.test` is not offered the item list, so a shelf opens its details; `Raktárzónák` declares `activate: page`: a zone opens the `Polcok` page filtered to it (`Zóna` filter, `Alaphelyzet` removes it, Back returns), the empty `Zone C` too | Feature demo → Polcok, Raktárzónák ([shelves.json](../examples/demo-app/modules/shelves.json)) |
| Signage scheduler (event calendar) | Native DHTMLX Scheduler day/week/month views: drag, the shared event form with the content select (a playlist or a single asset; playlist events in their own colour, the calendar's `tones`) and the recurrence fields, single-occurrence edits; `Médiatár` image, video and audio assets whose files live in the file manager's `Signage` mount: thumbnail, derived type/resolution/length, play time and usage count columns, `Csempék` tiles, title and type header filters (no free-text search, [search justification](workspaces.md#search-justification)), the single-file `file` field with a native file dialog, clipboard paste/drop, background transfer and proportional preview, `Feltöltés` (upload as assets in one step), double-click/Enter or the toolbar `Lejátszás` opening images, video, audio and animations (scenes) in the project record view `Médianéző` ([toolkit consumer](#toolkit-consumer)), delete with usage warnings that clear defaults and events ([media tiles](workspaces.md#media-tiles), [file field](workspaces.md#file-field)), `Alapértelmezett tartalom` per weekday or per date, an asset or a playlist (two selects clearing each other, [exclusive fields](workspaces.md#exclusive-fields); a `date` field: date picker in the form and the grid cell); `Lejátszási listák` (item count, length, usage) edited by drag and drop in the project record view `Lejátszásilista-szerkesztő` ([D5](#d5-playlist-editor)); `Napi műsor (API)` shows the `signage_playlist.day` answer (gap-free timeline with default fill) and the matching API request; the project view `Napi műsor`, a separate menu entry beside it (the calendar's `Napi műsor (API)` day button stays), previews that day with a timeline, the MediaPlayer and a sandboxed scene asset ([D2](#toolkit-d2-playlist)); [details](calendar.md) | `Digitális kijelző` → Lejátszási listák, Műsorterv, Napi műsor; API key with scope `signage_playlist.day`; `reader@example.test` views only |
| Dialogs | Six severity/mode combinations, long messages and mobile | Select a task and use `Párbeszéd: …` actions, confirmation then acknowledgment; [details](dialogs.md); also at ≤480 px |
| Progress dialog, steps | `Feladatok` record command `Ellenőrzés (demó)`: [`app.ui.progress`](dialogs.md#progress) with [`Steps`](toolkit.md#steps) (a real `get`, after which `steps()` replaces the three phases with four simulated, labelled ones), a determinate then indeterminate bar, no close button, a leave confirmation while it runs, then a toast. Its `Leállítás` stop command asks a confirmation, then the check ends after its current tick (`Az ellenőrzés leállt.`); the last phase hides it (`stoppable(false)`) | Select a task → `Ellenőrzés (demó)`; press Escape; `Leállítás`, `Mégse`, `Leállítás` again and confirm; run it again to the end; try to reload the tab; at 390 px |
| Attachments | `Munkaasztal` ([D9](#d9-workbench)): the composer's `Csatolás` opens the file chooser; the chosen images upload in the background as [`Attachments`](toolkit.md#attachments) chips above the composer (progress, failure, × and Delete/Backspace) | Open `Munkaasztal` → `Csatolás`, pick two images and a text file; remove a chip with Delete; at 390 px |
| Responsive page layout | `Médiaböngésző` ([D12](#d12-media-browser)) and `Kulcsböngésző` ([D8](#d8-key-browser)) declare a [`narrow` tree](toolkit.md#pagelayout-narrow): crossing 768 px stacks the panels and moves the selected sheet, the tree's expansion and the lists over without rebuilding them; `Mérések` and the asset viewer follow `viewport:change` | Select a sheet, narrow the window below 768 px and widen it again: the selection and scroll stay |
| Full-size regions | `Kulcsböngésző` ([D8](#d8-key-browser)): the tabs and `Érték adatai` are [`maximizable`](toolkit.md#pagelayout-maximize); below 768 px `Érték adatai` is a row that opens it full screen | `Teljes méret` at the end of the tab row and in the `Érték adatai` header; Escape or `Eredeti méret`; on a phone the `Érték adatai` row |
| Tree drop target | `Kulcsböngésző` ([D8](#d8-key-browser)): values dragged from the list (`dragSource`) onto another key of the [`Tree`](toolkit.md#tree-drop) (`drop`) move there through the values' ordinary `update`; a key that holds them all, or values the user may not update, refuse | Drag a value's row (or its marked rows) onto another key: an accepting key is framed, a collapsed key opens after a short hover, the toast reports the move and the key now lists the value |
| [Tree display updates](toolkit.md#tree-update-rows) | [D8](#d8-key-browser) developer example on the loaded key tree | Change a key label and undo it with `updateRows`. The selection, address and value list stay in place. [Browser evidence](feedback.md#fb-0302) |
| Record watch | `Feladatlap` ([D7](#d7-task-page)) watches its task with [`app.live.watch`](toolkit.md#record-watch): an edit of the task elsewhere (another tab, the `Feladatok` list) updates the title, the location bar and `Adatok` | Open a task page, edit the task's title in `Feladatok` in another tab |
| Menu | Unimplemented disabled item and policy-filtered item | `Nyilvántartás` |
| Appearance | Blade/Blade Night/light/dark, lower information bar and mobile menu; in Blade and Blade Night the [theme motion](shell.md#theme-motion) of accordion sections, accordion form sections, collapsable panels and tree folders | Any view; `Médiatár` asset viewer (`Adatok`/`Szerkesztés`), `Kulcsböngésző` (collapse `Kulcsok`, open and close `HKEY_CURRENT_USER`), `Kapcsolatok` → `Hozzáadás` (open `Cím`); switch to light to compare |
| Application skins | Synthetic neutral skins over a factory base instead of the factory themes: one skin without selector, a light- and a dark-based skin in the selector, and the `demo-ember` Blade Night child recolouring the chrome through the [public Blade palette](shell.md#blade-palette) ([details](shell.md#application-skins)) | `skin@example.test`, `skins@example.test`, `bladeskin@example.test` |
| Sign-in customization | The framework's [product logo](brand.md) kept with `new Logo(placement: 'both')` (inline SVG named `blade`: above the sign-in, e-mail confirmation and password-change forms, and a hidden-from-screen-readers copy at the end of the top row; after sign-in at the end of the top menu row), light or dark variant by the applied theme; the starter admin and the tenant demo show it by default (window placement); `branding/sign-in.css` on the signed-out pages only, through the supported hooks (smaller window logo, a green primary hue before sign-in); a notice below the form; the sign-in module `branding/sign-in.js` writing a theme line into the footer slot ([details](shell.md#sign-in-branding)) | Sign-in page in Blade and `Éjjeli` (reload); sign in and switch the theme; `skins@example.test` → `Tinta`; `twofactor@example.test` for the confirmation window; narrow to 390 px (the top row leaves the logo out) |

<a id="toolkit-consumer"></a>

### Toolkit consumer (project module)

The feature demo is the reference consumer of the [toolkit](toolkit.md)
([plan section 6](toolkit-plan.md#6-feature-demo-transformation)): it keeps its
declarations and adds its own browser code where the toolkit is the point. The
starter admin and the tenant demo stay declarative and load no project module.

- **Sources:** `examples/demo-app/frontend/src/*.ts`, TypeScript with 61ade
  types only (`import type` from `@61ade/admin`, mapped to
  `packages/frontend/dist/admin.d.ts` by
  [frontend/tsconfig.json](../examples/demo-app/frontend/tsconfig.json));
  everything else comes from `app`
  ([recipe](toolkit.md#typescript-recipe)).
- **Build:** `tools/build.mjs` bundles `src/index.ts` (ESM, es2022) into the
  tracked `examples/demo-app/public/app/demo.js`, and the CSS files the sources
  import (`import "./readings.css";`, one file per D-row) into the tracked
  `demo.css` beside it; `node tools/build.mjs --check` refuses a stale or
  missing bundle or stylesheet exactly like `dist`, the build fails when no
  source imports CSS (the stylesheet is declared), and it rejects any import
  outside `frontend/src`. `npm run typecheck` includes
  `tsc -p examples/demo-app/frontend`; after a change to
  `packages/frontend/src/api`, run `npm run build` first so `admin.d.ts` is
  current.
- **Declaration:** `application.php` `modules: ['app/demo.js']`; the shell
  imports it as `app/demo.js?v=<mtime>-<size>` after sign-in. The key comes
  from the built file ([cache keys](toolkit.md#cache-keys)), so a rebuilt
  bundle is fetched on the next page load without a version bump.
  `stylesheets: ['app/demo.css']` links the built stylesheet on signed-in
  pages after `admin.css` and skins, keyed the same way.
- **Structure:** `index.ts` is the module's default export. It calls one part
  per D-row in order; a failing part does not stop the later parts, and the
  failures are rethrown together so the loader reports the module once. A
  D-row adds `src/<file>.ts` with a default-exported `ApplicationModule` and
  replaces only its own slot line in `index.ts` with the import. Excerpts of
  every part are the toolkit's [worked examples](toolkit.md#worked-examples).
- **Gate G4 (2026-10-30):** the owner tried D1–D4 on the managed URL and
  accepted them. Decided at the gate, stated as limits, not open work: no
  `ListView` `marked` event (D3), no `Hang` in the `Médiatár` type filter and
  the file picker (D1), no `MediaPlayer` playback-state event; a project that
  needs one builds it itself ([toolkit limits](toolkit.md#limits)). Marks and
  row selection are transient and never persisted.

| Row | Area | File | Status |
| --- | --- | --- | --- |
| D0 | Build, declaration, empty module | `index.ts` | Implemented; registers nothing visible |
| D1 | Signage `Médiatár` asset viewer | `assets.ts` | Implemented ([below](#d1-asset-viewer)) |
| D2 | Signage `Napi műsor` playlist preview | `playlist.ts`, `player.ts` | Implemented ([below](#toolkit-d2-playlist)) |
| D3 | `Mérések` dashboard | `readings.ts` | Implemented ([below](#readings-dashboard)) |
| D4 | `Tasks` field type and command | `tasks.ts` | Implemented: field type `demo.rating` on `Prioritás` and record command `demo.copy-text` ([below](#toolkit-d4-tasks)) |
| D5 | Signage `Lejátszási listák` playlist editor | `playlist-editor.ts` | Implemented: record view kind `demo.playlist-editor` and record command `demo.edit-playlist` ([below](#d5-playlist-editor)) |
| D6 | Starter admin and tenant demo stay declarative | — | Implemented: `contracts.php` asserts no `modules`/`stylesheets` there and exactly `app/demo.js` and `app/demo.css` on the feature demo |
| D7 | `Feladatlap` task page | `task-page.ts` | Implemented: record view kinds `demo.task-page` and `demo.task-note` (the note page under its parent task) and record command `demo.task-page` ([below](#d7-task-page)) |
| D8 | `Kulcsböngésző` key browser | `registry-browser.ts` | Implemented: view kind `demo.registry-browser` (the `Tree` component) and toggle command `demo.subkey-values` ([below](#d8-key-browser)) |
| D9 | `Munkaasztal` work window | `workbench.ts` | Implemented: menu command `demo.workbench` and its long-lived window, with the popup menus `Előzmények` and `Modell` (`CommandBar` `popup` items) ([below](#d9-workbench)) |
| D10 | `Szövegváltozatok` text revisions | `text-revisions.ts` | Implemented: record command `demo.text-diff` opening the `TextDiff` component ([below](#d10-text-revisions)) |
| D11 | `Médialapok` media sheets | `media-sheet.ts`, `media-sheet.css` | Implemented: record view kind `demo.media-sheet` (a plain `RecordDetails`) and the view's section columns ([below](#d11-media-sheets)) |
| D12 | `Médiaböngésző` media browser | `media-browser.ts`, `media-browser.css` | Implemented: view kind `demo.media-browser`, a `PageLayout` panel with an inner layout (`inner`) of components, its data a `RecordDetails` with `fields` ([below](#d12-media-browser)) |
| D14 | `Üzenetek` message list | `messages.ts` | Implemented: view kind `demo.message-list`, a page toolbar driving a scoped `ListView` through `openFilters`, `setFilter` and `filter`, and the presentation `demo.local-time` ([below](#d14-message-list)) |

<a id="readings-dashboard"></a>

**D3 `Mérések` dashboard** (`readings.ts`, declared in
[readings.json](../examples/demo-app/modules/readings.json)):

- **Presentation `demo.reading-bar`:** the `reading` field's
  `"column": {"presentation": "demo.reading-bar"}` draws an inline bar of the
  value on the fixed 0–100 reading scale with the escaped number beside it (the
  visible text alternative; the bar is `aria-hidden`, the tooltip reads
  `{value} a 100-ból`). Sizes: `cell` in the table, `card` in cards and the
  record details, `tile` (implemented, unused: the readings list has no tiles).
  A value that is not a number renders as escaped text. Its rules (and the
  summary's) are `frontend/src/readings.css`, built into `app/demo.css`;
  colours are Suite theme variables. The plain `Mérések` list keeps its declaration otherwise unchanged
  (no marks, no tiles), so it stays the large-list performance reference.
- **View `demo.readings-dashboard`** (`Feature demó → Mérési irányítópult`, an
  additional menu entry beside `Mérések`): a module-level JSON `views` entry of
  the project kind with `actions: ["list"]` (offered with the readings ACL) and
  the options `list` (the list view shown), `value`, `name`, `max` and
  `buckets`, checked when the view opens. It declares `location_bar: false`,
  so the page has no [location bar](shell.md#location-bar-off). The page is a Suite Layout: a
  summary cell (loaded/matched rows, minimum, maximum, average and the selected
  row with its distance from the average) and a Suite Chart cell
  (`app.dhx.Chart`, a stacked bar histogram of the values in ten bins; the
  selected row's bin is a second segment) above `app.components.ListView` of
  `demo_readings`. The list's `changed` event (load, scroll window, filter, live
  update) and `select` event (cursor record) update both. The figures describe
  the **loaded window** of the list, not the full result: unfiltered that is
  the bounded window out of 1801; with a filter such as `Reading 000` it is the
  whole match. A visually hidden paragraph lists every bin (and the selected
  bin) as the chart's text alternative. The list keeps its own saved mode,
  sort, columns and filters: a `ListView` keys them by the id of the
  definition it gets, so the dashboard passes the offered `demo_readings`
  definition under its own view id (`demo.readings-dashboard`), and a filter
  set here never changes the `Mérések` page.
- **Activation:** the dashboard handles `activate` with synchronous
  `preventDefault()`: double-click and Enter keep the selected reading in
  its summary instead of opening duplicate details. The ordinary readings
  list keeps its default activation.
- **Themes and mobile:** chart colours are read from `--dhx-color-primary` and
  `--dhx-color-success` and repainted through `app.theme.onChange`, so Blade,
  light, dark and skins apply; axis text follows the Suite CSS. Below 768 px
  summary (compact four-column grid) and chart stack above the list, which
  shows cards; crossing the breakpoint rebuilds the page (the list's state
  comes back from its preferences).
- **Lifecycle:** closing the view (navigation, sign-out) aborts its session:
  the ListView (with its live subscription), the theme listener, the
  breakpoint listener, the Chart and the Layout are destroyed.
- **Limits:** the toolkit `ListView` reports the cursor record but not the
  marked rows (no `marked` event, owner decision at G4), so the dashboard
  follows selection and filters, not marks. A presentation has no per-column
  options, so the bar's scale is fixed at 100. The
  feature demo offers Hungarian and English only; the English texts are in
  `resources/locales/en.json`.
- **What to try:** open `Mérési irányítópult`, type `Reading 000` into the
  `Megnevezés` header filter (summary `9 / 9`, the chart shows nine rows),
  click a row (summary and chart mark it), switch the theme, narrow the window
  below 768 px, then open `Mérések` and its cards and details to see the bar.

<a id="toolkit-d4-tasks"></a>

**D4 `Feladatok`** ([tasks.ts](../examples/demo-app/frontend/src/tasks.ts),
declared in [tasks.json](../examples/demo-app/modules/tasks.json)):

- **Field type `demo.rating`** on the `Prioritás` field (`type: number`,
  `editor: demo.rating`, pattern `^[0-5]$`, default 0, editable column). The
  editor is a Suite number input (the labelled, keyboard control: arrow keys
  step within 0–5) plus a star strip, a Suite `togglegroup` item named
  `Prioritás — csillagok` of five toggle buttons pressed up to the rating
  (Space/Enter or click; the current star clears to 0), kept in step with the
  input through Suite events and released with the form's `signal` (the Form
  `container` item is PRO-only). Suite marks a pressed toggle by class and its
  ★/☆ name, without `aria-pressed`, so the number input stays the accessible
  control. `display` renders ★/☆ with one accessible name (`3 / 5 csillag`) in
  the table, cards and record details, taking the theme's text colour. Used by
  the create and update forms (panel), the table cell's edit button and the
  card field's edit window; every save goes through the framework (`create`,
  `update`, `__edit`), and the server validation by the storage type and
  pattern stays authoritative. Not a bulk field: the bulk form sends every
  field it shows.
- **Filtered bulk action.** In `Feladatok`, filter by status, check the
  selection column's header, uncheck an exception and choose `Lezárás`. The
  remaining matches are closed, including tasks outside the loaded window.
- **Record command `demo.copy-text`** (`Másolás szövegként`) after the view's
  actions on the toolbar (in `Műveletek` when narrow): it reads the cursor
  record, or every marked task (at most 50; its own `enabled` rule accepts
  marks), through `get` and writes `label: value` lines with option labels to
  the clipboard, then shows a toast. Disabled without a cursor record and
  marks. A missing or refused clipboard goes to the shared error dialog, which
  carries the text for copying by hand.
- **Try:** Feature demó → Feladatok: the `Prioritás` column's stars, its edit
  button (Enter or click), the update and create forms, `Kártyák`; select a
  task (or mark several) and run `Másolás szövegként`; at 390 px through
  `Műveletek`. English texts are in the demo catalogue; the demo offers only
  Hungarian and English.
- **Data:** setup adds the `priority` column to an existing `demo_tasks` table
  (synthetic tasks get `n mod 6`); the managed demo needs
  `BLADE_DEMO_INSTANCE=web php8.4 examples/demo-app/setup-workspace.php`
  once before the new `tasks.json` is served.

<a id="d1-asset-viewer"></a>

#### D1: `Médiatár` asset viewer (`demo.asset-viewer`)

- **Data:** the four music tracks of the [signage media](#signage-media)
  (`Calm music`, `Exciting music`, `Cheerful music`, `Dramatic music`, MP3, about
  3 min each) beside the images and videos. An existing demo database gains
  them with the idempotent setup
  (`BLADE_DEMO_INSTANCE=web php8.4 examples/demo-app/setup-workspace.php`, see
  [web-server execution](#webszerveres-futtatás-apache--php-fpm)); deleting a
  media asset by hand and running setup again restores only that asset.
- **Audio upload:** the demo file manager allows `mp3`, `wav` and `m4a`; the
  asset's `Médiafájl` field accepts `audio` beside `image` and `video`, so
  `Fájl megadása…` in the asset form and the list's `Feltöltés` command
  take audio files. The row shows `Hang` as the type and the probed length.
  The `Médiatár` type filter offers no `Hang`: the file manager has no audio
  class (owner decision at G4, a
  stated limit; [files limits](files.md#limits)).
- **Declaration** ([signage.json](../examples/demo-app/modules/signage.json)):
  the record view `views.demo.asset-viewer` (kind `demo.asset-viewer`,
  `record: signage_assets`, action `get`, `open: page`, options `loop` and
  `details`, the list view whose details and media column it uses) and the
  `Médiatár` activation map
  `{"field": "file_id", "map": {"image": "view:demo.asset-viewer", "audio": "view:demo.asset-viewer", "video": "view:demo.asset-viewer", "text/javascript": "view:demo.asset-viewer", "*": "details"}}`,
  keyed by the exact MIME type, else the class, of the file field's file
  ([activation map](toolkit.md#activation-map)), and the view command
  `demo.play` (`Lejátszás`, a record command on the toolbar, enabled for an
  asset with something to play).
- **Kind** ([assets.ts](../examples/demo-app/frontend/src/assets.ts)): an
  `app.dhx.Layout` with the 61ade `CommandBar` (`Vissza a listához`, a
  divider, then icon-only transport controls like a player's: `Elejére`,
  `Vissza 5 mp`, one `Lejátszás`/`Szünet` toggle following the stage (also its
  native controls and keys), `Előre 5 mp`, `Ismétlés: ki/be`; the position
  `Pozíció: m:ss / m:ss`), the asset's
  `RecordDetails` and a stage cell with the `MediaPlayer` (native controls;
  the player's own toolbar only for an image, whose zoom it keeps) or, for an
  animation (a scene file, `text/javascript`), a `SandboxFrame` running the
  scene code from `signage_playlist.scene` with the shared runtime of
  [scene.ts](../examples/demo-app/frontend/src/scene.ts): the commands drive
  the scene clock (`scene.play`/`pause`/`seek`), the position follows its
  `scene.state`, the loop command is hidden (a scene loops by its length).
  The module also registers the media type `demo.scene` (`Animáció`, the 61ade
  animation glyph) for scene files. The loop
  is the command bar's: at the end it seeks to 0 and plays again; the choice
  is the `demo.asset-viewer` browser preference. Every build owns an
  `AbortController` that the host's signal aborts, which destroys the command
  bar, details, form and player (media element, listeners) and then the
  layout; a record change or a navigation creates a new instance.
- **Accordion:** when the list view offers `update` and the record's
  `_actions` allow it, the side region is a declared `accordion` branch of the
  page's `PageLayout` ([Accordion](toolkit.md#accordion)) without `multiple`:
  `Adatok` (open at first) above `Szerkesztés`, the asset's own `RecordForm`
  of `update` without Cancel, created when the section first opens. One
  section is open at a time: opening another closes it, and the open one
  fills the column. A save refreshes the details and the title, and the open
  section is kept per user (separately for the wide and narrow layout).
  Without `update` (`reader@example.test`) the side region is the collapsible
  `Adatok` panel as before. Crossing 768 px rebuilds the content, which drops
  unsaved input in the form.
- **Menu-less list:** a third section, `Lejátszási listákban`, shows the
  asset's playlist items as cards: a `ListView` of `signage_asset_items`, a
  list view of `signage_playlist_items` declared in
  [signage.php](../examples/demo-app/signage.php) with
  [`menu: false`](toolkit.md#menu-less-views) (columns `Lejátszási lista`,
  `Sorrend`, `Ma`, `Lejátszási idő (mp)`; `get` only), scoped to
  `asset_id`, created when the section first opens. It is in no menu, and
  `#view=signage_asset_items` opens the empty workspace. The accordion shows
  whenever this list or `update` is offered.
- **Responsive:** from 768 px the details sit beside the stage (380 px), below
  it they stack under the stage and the commands collapse into `Műveletek`;
  crossing the width rebuilds the content and keeps the position. Colours come
  from the Suite variables (Blade, Blade Night, light, dark, skins); no project CSS.
- **Try:** `Digitális kijelző` → `Médiatár`: double-click or Enter on an
  image, video, audio or animation asset (table, `Kártyák`, `Csempék`), or
  `Lejátszás` on the toolbar, opens `Médianéző` at
  `#view=demo.asset-viewer&record=<id>` (reload keeps it, Back returns); an
  asset without a file opens its `Rekordadatok`. `reader@example.test` views too. Texts are
  Hungarian source keys with English in `resources/locales/en.json`; the demo
  offers no German ([FB-0052](feedback.md#fb-0052)), so German exists only in
  the framework catalogue (`Hang`).

<a id="toolkit-d2-playlist"></a>

#### D2: `Napi műsor` playlist preview (`demo.playlist-preview`)

- **Declaration** (`signage.php`, after the `signage_playlist.day` action):
  the view `demo.playlist-preview` (kind of the same name, generic project
  provider) titled `Napi műsor` in `Digitális kijelző`, resource
  `signage_playlist`, actions `day` and `scene`, options `{"media": "files"}`
  (the resource whose `content_stream` plays the media). It is offered with
  `signage_playlist.day`; without `scene` a scene entry shows a notice.
- **Scene asset:** a synthetic asset type, a canvas animation whose code is
  a file of stored type `text/javascript`. The file is the body of a function returning
  `{load(canvas), duration(), renderAt(seconds), play(), pause(), seek(seconds)}`;
  `renderAt` is deterministic, so a seek shows that moment. The playlist
  answer gives such an asset the type `scene`. The demo's scene is
  `Blade brand animation` (20 s loop, `resources/files/blade-brand.js`: the
  [b1ade logo](brand.md) of the dark palette building up, glowing, swept by
  light and dissolving), stored with the [signage media](#signage-media). The
  seeded programme makes it the default of all seven weekdays, so free time
  loops it endlessly, and plays it as `Brand animation` 10–12 on weekdays
  and in `Morning playlist`.
  Scenes are seeded only: the asset form and `Feltöltés` accept image,
  video and audio, and the file manager neither uploads nor previews scripts.
- **Code delivery:** `signage_playlist.scene` (`values.asset`, label
  `Jelenet kódja`) answers `{asset, title, name, bytes, code}` for a scene
  asset's live file of at most 256 KiB UTF-8 (404 unknown or without a file,
  415 not a scene, 413 larger). It serves only a scene file the actor may also
  read through the file manager (`files.content_stream` on the file's mount,
  else 404); setup grants both actions to
  `demo@example.test` and `reader@example.test`. The page fetches the code
  through the action, never as a static file: the frame has
  `connect-src 'none'`.
- **Declaration panels:** `options.layout` is the page's
  [`PageLayout`](toolkit.md#pagelayout) tree: `commands` above `player`
  (`Előnézet`); one tree for every width. The `day` action has the icon
  `bi bi-calendar-event`.
- **Kind** ([playlist.ts](../examples/demo-app/frontend/src/playlist.ts)),
  built from 61ade components ([FB-0108](feedback.md#fb-0108)): the
  `CommandBar` `Előző nap`, the shown day (`YYYY-MM-DD · weekday`),
  `Következő nap`, `Ma` and `Naptár…`, which opens a framework window with the
  `day` action's own `RecordForm` (the date with its date picker, submit
  `Napi műsor`); its answer is the day shown. Its title `Nap választása: <view> /
  <day>` keeps the prefix and is cut at its start
  ([`titleOverflow`](toolkit.md#app-window)), so the day stays visible. The day is today by default;
  `#view=demo.playlist-preview&filter.date=YYYY-MM-DD` presets it. The page
  asks the day through `signage_playlist.day`; the request and its JSON answer
  are the calendar's `Napi műsor (API)` window, not repeated here.
- **Player** ([player.ts](../examples/demo-app/frontend/src/player.ts)), the
  demo's shared player, also the playlist editor's preview: the stage (caption
  and screen), its `CommandBar` (icon-only transport controls like a
  player's: `Elejére`, `Előző elem`, one `Lejátszás`/`Szünet` toggle,
  `Következő elem`; `Pozíció: m:ss / m:ss`) and the timeline strip. It plays every timeline entry once, in order, for the asset's play
  time (`Lejátszási idő`, 1–3600 s); an entry without content takes 3 s; a
  playlist slot plays one round of its items with their transitions. The strip
  shows each entry (time range, title, type, seconds; width by play time) with
  a playhead; a click seeks to that point of the entry (Enter, Space: to its
  start). Image, video and audio entries play in the `MediaPlayer` (no toolbar
  or native controls, looped within the entry, resynchronised when more than
  1 s off); a scene runs in a `SandboxFrame` (`readyTimeout` 5 s, the frame's
  1 MiB code limit). Each entry enters on its own layer, with its transition
  where it has one. The run stops at its end; a day change starts the new day
  at 0, paused.
- **Module ↔ frame protocol** (project messages of the documented
  `SandboxFrame` envelope): the player sends the delivered code wrapped in its
  scene runtime (canvas, scene clock, method check) through `load`;
  parent → frame `scene.play`, `scene.pause` and `scene.seek` with
  `{at}` (seconds into the entry; the scene loops by its own duration),
  frame → parent `scene.state` `{time, local, duration, playing, frames}`
  after every command and twice a second while playing. The playhead drives
  the scene: play and pause with the run, `scene.seek` on every jump.
  The caption shows the reported state (`Jelenet: 3,2 / 12,0 mp`) and keeps
  it as `data-demo-scene-*` attributes; a frame error arrives through the
  frame's `error` event (and the page's `sandbox:error`) as
  `A jelenet hibát jelzett: …` over the screen and leaves the rest of the
  page working.
- **States** ([content state](toolkit.md#content-state), FB-0288): the screen
  shows the framework's loading indicator while a day is read and while a
  scene loads, `Nincs megjeleníthető tartalom.` for a day without items (the
  timeline is hidden then), and a failed day, a failed scene, a scene that
  may not run and an item type that cannot play as a failure; an image,
  video or audio entry has the `MediaPlayer`'s own indicator.
- **Lifecycle:** the view's `AbortController` (aborted by the host's signal)
  destroys the command bars, the open `Naptár…` window, the `MediaPlayer` or
  `SandboxFrame` (the iframe is removed), the strip's listeners, the playback
  interval and the animation frame; the page layout goes last. Each entry's
  layer owns another controller, aborted when the playhead leaves the entry
  (after its transition) and on a day change.
- **Responsive and themes:** below 768 px both command bars collapse into
  `Műveletek` and the strip scrolls sideways; widening keeps the day, position
  and playback. Colours are Suite variables in
  `frontend/src/player.css` (light, dark, skins); the scene draws its own
  content colours.
- **Limits:** the preview plays entries once each; it does not simulate
  wall-clock time of day. The strip is the demo's own HTML (in its own
  element of the player); its buttons are the keyboard route.
- **Data step** for an existing demo database (the managed URL):
  `BLADE_DEMO_INSTANCE=web php8.4 examples/demo-app/setup-workspace.php`
  adds missing media files and assets and the `signage_playlist.scene`
  rights.
- **Try:** `Digitális kijelző` → `Napi műsor` (today, with the brand scene at
  10:00 on a weekday): `Lejátszás`, click into an entry while the scene is on the
  stage, `Következő nap`, `Naptár…`, switch the theme and narrow the window
  below 768 px. English texts are in `resources/locales/en.json`.
- **Checks:** `php8.4 tests/shell/signage.php` (media, programme, idempotence,
  `scene` type, code action, limits, rights, view metadata),
  `php8.4 tests/shell/contracts.php` (the view after the real setup);
  `npm run test:browser -- tests/shell/toolkit-demo-playlist.spec.cjs`
  (timeline, playhead, seeking within an entry through the scene protocol,
  day change and `Naptár…`, a failing scene, destruction, phone width, dark
  theme). `calendar.spec.cjs` (Friday timeline) and
  `browser.spec.cjs` (five `Digitális kijelző` siblings at 1366 px) follow
  the new data and menu entry.
- **Playlists:** a scheduled playlist slot plays one round of its items, each
  for its own play time; its strip items carry the list's name
  (`data-demo-list`) and the calendar's playlist tone as a top rule.

<a id="d5-playlist-editor"></a>

#### D5: `Lejátszási listák` playlist editor (`demo.playlist-editor`)

Modelled on common signage CMS editors (per-item play time as in Yodeck and
OptiSigns, a list-wide transition with a per-item override as in AbleSign,
item scheduling and switches as in OptiSigns, shuffle as ScreenCloud's
dynamic playback).

- **Data** (`signage.php`, project domain): `signage_playlists` (`title`,
  `transition` none/fade/slide/zoom, `transition_ms` 0–5000, `shuffle`) and
  `signage_playlist_items` (`playlist_id`, `asset_id`, `position`, and per
  item `duration` (play time override, 1–3600 s, empty = the asset's),
  `transition` (empty = the list's), `enabled`, `valid_from`/`valid_to`
  (inclusive dates, either may be empty)); an asset may repeat, at most 200
  items. Setup adds missing columns to existing demo databases. The JSON
  resource `signage_playlists` (`modules/signage.json`) lists them with
  computed `Elemek`, `Hossz (mp)` (play times with overrides, switched-off
  items left out) and `Használat`; its form edits the list settings. Its
  activation map opens every row in the record view (the editable title cell
  renames inline on double-click), and the record command
  `demo.edit-playlist` (`Lista szerkesztése`) does the same from the toolbar.
  The shell inherits this list's menu context in the editor: `Digitális kijelző`
  stays underlined, and compact desktop navigation keeps the list's siblings
  with `Lejátszási listák` selected, also on a direct link or reload.
- **Items as a resource** (`modules/signage.json`, [FB-0108](feedback.md#fb-0108)):
  `signage_playlist_items` is a JSON resource embedded in `signage_playlists`
  (its sub-view: no menu entry, the playlist rows expand to their items). Its
  manual order (`storage.order` on `position` within `playlist_id`) gives the
  `move` action; computed columns give the asset's thumbnail (`file_id`, a
  media column through the asset), the effective play time and today's status
  (`Ma`: an icon column, `Ma lejátszódik`, `Kikapcsolva`, `Lejárt`,
  `Még nem érvényes`). Play time (pattern 1–3600), transition, switch and
  validity are editable in the cell and in bulk; `valid_to` is not before
  `valid_from` and the reverse (the range rules); the guard
  `signage.playlist_item_limit` refuses a 201st item; the view takes assets
  dropped from `signage_assets` (`view.drop`). The reader gets `list` and
  `get`; the editor `create`, `update`, `delete` and `move` too. The list
  settings go through the playlist's `update`.
- **Programme:** the calendar's `content` field offers playlists
  (`playlist:<id>`, `Lejátszási lista: <title>`) and assets (`asset:<id>`);
  playlist events have the `success` tone. In `signage_playlist.day` a
  playlist slot lists only the items that play on that date (switched on,
  within their validity), each with its effective `duration` and
  `transition` (`{type, ms}`); a shuffled list comes in a stable order per
  date. A day default (`signage_defaults`) is an asset (`asset_id`) or a
  playlist (`playlist_id`): two selects that clear each other
  ([exclusive fields](workspaces.md#exclusive-fields)), one of them required
  by the `after_save` rule. Setup migrates older events' `asset_id` to
  `content`, rebuilds older defaults tables with both columns and seeds the
  four [sample playlists](#signage-media) on a fresh database. Deleting an asset removes its
  playlist items; deleting a playlist removes its items and day defaults and blanks its events
  (usage warnings in both confirmations). Time without events, the night
  included, plays the day's default content.
- **View** (`playlist-editor.ts`, desktop only), only 61ade components in the
  panels the view declares (`options.layout`, [`PageLayout`](toolkit.md#pagelayout)),
  none showing record ids (`showId: false`):
  - **Médiatár:** a `ListView` of `signage_assets` under the editor's own view
    id (`panel: false`: the region is its panel; opens in tiles (`mode`) until
    the user picks table or cards; header
    filters, the cards' `Szűrés` dialog, sorting; picking only), whose rows are
    a drag source (`dragSource`; the marked ones together).
  - **Előnézet:** the demo's shared player ([D2](#toolkit-d2-playlist),
    `player.ts`): today's playing items in list order, looping and muted, each
    for its play time with its own or the list's transition.
  - **A lista elemei:** the items' `ListView` scoped to the playlist: dropped
    assets land where they are dropped, rows are dragged into order or moved
    with `Feljebb`/`Lejjebb` and Alt+↑/↓ (a drag-handle column marks them),
    the switch and the other editable cells save in place, a double-click opens
    the item's form, marked rows share one bulk form, `Hozzáadás` adds an item
    by form.
  - **Összesítés** (`RecordDetails` of the playlist: settings, item count,
    length, usage; refreshed after every change, also while its tab is
    hidden) and **Lista beállításai** (`RecordForm` over `update`: title,
    transition, transition length, shuffle) are the two tabs of the right
    column, a declared `tabs` branch of the page ([Tabs](toolkit.md#tabs)):
    the page keeps the last open tab per user; leaving the settings with
    unsaved changes asks first (the page's `guard`), and discarding them
    gives the tab a fresh form with the stored values on its next opening.
    The reader sees the lists and details without commands, drops, moves or
    the settings form.
- **Try:** `Digitális kijelző` → `Lejátszási listák`, double-click a list,
  drag assets from `Médiatár` into it, then pick it in a `Műsorterv` event.
- **Checks:** `php8.4 tests/shell/signage.php` (the items resource: order,
  `move`, validation and range rules, the limit, rights, status and effective
  length; list settings through `update`; day programme with overrides,
  switch, validity and stable shuffle; usage clearing; content choices and
  tone), `php8.4 tests/shell/calendar.php` (tone rules), `npm run test:browser --
  tests/shell/toolkit-demo-playlist-editor.spec.cjs` (opening; the library's
  header filters and its `Szűrés` dialog in tiles; drops of one and of marked
  assets; dragging, Alt+↑/↓ and `Feljebb`/`Lejjebb`; the switch, the form
  with its validation and the bulk form; list settings; preview controls and
  transition layer; reader; day programme) and `tests/shell/tabs.spec.cjs`
  (the tabs, their guard and the remembered tab).

<a id="d7-task-page"></a>

**D7 `Feladatlap` task page** ([task-page.ts](../examples/demo-app/frontend/src/task-page.ts),
declared in [tasks.json](../examples/demo-app/modules/tasks.json)): the
record view kind `demo.task-page` of `demo_tasks`, opened by the record
command `demo.task-page` (`Feladatlap`) of the `Feladatok` toolbar. A 2U
`PageLayout` from public components only:

- **Location bar:** the [location bar](shell.md#location-bar) shows
  `Feature demó › Feladatok › <task title> › <open tab>` and, in `Munka`
  with a selected note, the note's first 60 characters; the task's title
  (`record_title: "title"`) is a button that returns to the first tab
  (`host.setLocation` with `onSelect`). Switching tabs or notes redraws only
  the bar. The asset viewer and the playlist editor declare
  `record_title` too and keep the default path.
- **Note page** (`demo.task-note`, the second kind of
  [task-page.ts](../examples/demo-app/frontend/src/task-page.ts)): a
  double-click or Enter on a note in `Munka` or `Jegyzetek` opens the note's
  own page, because the notes list declares
  `"activate": "view:demo.task-note"`. The page shows the note's
  `RecordDetails`. The record view declares
  `"parent": {"field": "task_id", "view": "demo.task-page"}`
  ([parent records](shell.md#location-bar-parent)) on the notes' `number`
  field `task_id`. The bar therefore reads
  `Feature demó › Feladatok › <task title> › <note>`, also after a reload or
  a direct link: the task is resolved from the note's row through
  `demo_tasks.get` and links to its task page, and the note's level is its
  first 60 characters (`host.setLocation`). Once the task has arrived, the
  menu marks `Feature demó` through the task page's source `Feladatok`.
  Until then, and for a note whose task cannot be read, the bar is
  `<note>` alone with the note view's icon and no marker, without a dialog
  (the note view has no menu source of its own).
- **Control region:** the collapsible leaf `Feladat` holds an `Accordion`
  of its own: `Adatok` (`RecordDetails`, open) and `Szerkesztés` (the
  `update` form, created when it first opens; disabled without `update`).
  On a desktop it sits left of the tabs (360 px, resizable); below 768 px
  the page is rows, the tabs above it.
- **`Munka` tab** (first): a nested `PageLayout` attached into the tab: a
  `CommandBar` above the task's notes as a table (the same list under the
  page's own id `demo.task-page.work`, so it keeps a table beside the
  cards; its `modes: ["table", "cards"]` win over the view's cards only),
  and the collapsible side panel `Kijelölt jegyzet` with the
  selected note (`RecordDetails`; below the table on a phone). The bar's
  toggle `Oldalpanel` collapses and opens it from code
  ([collapse](toolkit.md#pagelayout-collapse)), and follows the panel's own
  header through the `collapse` event. On a phone the control region
  collapses to its header while `Munka` is shown and opens again on
  `Jegyzetek`; a header click of the user while `Munka` is shown is kept as
  the user's choice. The bar's icon-only [menu](toolkit.md#commandbar-menu)
  `További műveletek` holds the selected note's commands, enabled while a
  note is selected: `Megjelenítés az oldalpanelen` (opens the panel),
  `Szöveg másolása` (the clipboard) and, with `delete` offered, `Törlés`
  (after a confirmation; both lists refresh).
- **`Jegyzetek` tab:** the task's notes, `demo_task_notes`, a list view
  with [`menu: false`](toolkit.md#menu-less-views) and the [first
  sort](workspaces.md#list-sort) `id` ascending (oldest first), mounted as
  a scoped `ListView` (`task_id`, `panel: false`, `showId: false`). The
  view declares [cards only, one per row](workspaces.md#cards-only-and-full-width-cards)
  (`"modes": ["cards"], "card_columns": 1`), so there is no `Nézet` menu.
  New notes get the task. A long note shows a [4-line
  preview](workspaces.md#long-text-in-cards); `Adatok` shows all of it.
- **`Vázlat` tab:** the module's own drawing surface, a canvas created
  once per opening, between two `CommandBar`s in a borderless `type: "none"`
  box Layout attached to the tab, put into the box's stage cell with
  [`app.ui.attach`](toolkit.md#cell-content). It fills the stage edge to edge,
  with no card or inset. The top bar has the colour (`Tinta`, `Kék`,
  `Piros`) and `Törlés`; the bottom bar has the line width and
  `Visszavonás`, also Ctrl+Z on the focused canvas. Strokes are kept
  relative to the size and repainted in an animation frame after every
  change and resize, so the drawing, its listeners and its focus survive a
  panel resize, a tab switch and the phone rebuild. Nothing is saved; the
  canvas leaves with the page.
- **Data:** setup creates `demo_task_notes` and three notes for each of the
  first three synthetic tasks (the first task's second note is about 4,300
  characters). `demo@example.test` has every note action, the reader `list`
  and `get`.
- **Verification:** `npm run test:browser -- tests/shell/task-page.spec.cjs`
  (the command opens the page; no menu entry; at 1366 and 390 px the cards
  in declared order, the long note at most 4 lines and clipped, `Adatok`
  with the whole text; `Munka`: the selected note in the panel, the toggle
  and the header in step, the header collapse kept and the toggle's not,
  the phone's control region; the menu's entries disabled without a
  selection, opening the panel and copying the selected note; the notes
  without a `Nézet` menu, one card per row and a kept table choice ignored,
  in Hungarian and English, `Munka` offering table and cards),
  `tests/shell/page-layout-collapse.spec.cjs`, `tests/shell/command-menu.spec.cjs`,
  `php8.4 tests/shell/toolkit.php` and `configuration.php` (`sort`).

<a id="d8-key-browser"></a>

**D8 `Kulcsböngésző` key browser** ([registry-browser.ts](../examples/demo-app/frontend/src/registry-browser.ts),
declared in [registry.json](../examples/demo-app/modules/registry.json)
`views` and, for its two menu-less list views, in
[application.php](../examples/demo-app/application.php)): the view kind
`demo.registry-browser` over the registry editor's keys, a three-column
`PageLayout` (rows below 768 px, rebuilt when the breakpoint changes) driven
only by the [Tree](toolkit.md#tree)'s `select`:

- **Tree:** `app.components.Tree` over `demo_registry_nodes`, a `menu: false`
  view of `demo_registry_keys` with the hierarchy on itself (the registry
  editor's own node view is embedded by its tree navigation), with `id` so
  the open branches, selection and scroll position come back on return or
  an authenticated reload in the same tab, and
  `expandControl` for the `Mindet kinyit` / `Mindet bezár` icon buttons above it
  ([expansion](toolkit.md#tree-expansion)), and `iconField: "kind"`, the
  computed icon column `Kulcstípus` ([tree icons](toolkit.md#tree-icons)).
  A link with `#view=demo.registry-browser&filter.key_path=<root>,<parent>,<key>`
  passes the keys' numeric IDs to `initialPath` on the same Tree. Its
  `history: host` keeps the selected key in the address. Back and Forward
  switch keys in place, and reloading opens the key's ancestors.
  [Tree navigation to a node](toolkit.md#tree), [FB-0246](feedback.md#fb-0246).
  Its `drop` takes values dragged from the values list
  ([tree drop](toolkit.md#tree-drop), [FB-0298](feedback.md#fb-0298)). A key
  accepts them when at least one of them is not in it yet and the user may
  update it (`canDrop`). On `drop` the page saves each such value through the
  values' ordinary `update`, using the update form's fields with the new key,
  then reloads the list and reports `<n> érték áthelyezve ide: <key>.`. The
  server checks every save, and the first refused save stops with its error.
  The demo has no keyboard route for this move.
- **Developer example for a local label change.** In the D8 page module,
  with a key selected, use the existing `nodeTree` and its readable `name`
  column. Watch the network panel for `list` calls and inspect the selected
  tree item's accessible name after each call. The count is illustrative.

  ```ts
  const key = nodeTree.selected();
  if (key?.name) {
    nodeTree.updateRows([{ id: key.id, name: `${key.name} (2)` }]);
    nodeTree.updateRows([{ id: key.id, name: key.name }]);
  }
  ```

- **Tabs:** `Értékek`, the selected key's values as a scoped `ListView` of
  `demo_registry_browser_values` (`menu: false`, `get` and `create`, rows
  dragged out with `dragSource`), and `Kulcs adatai`, the key's `RecordDetails`. Enter or a
  double-click on a key (`activate`) opens `Kulcs adatai`.
- **Value details:** the value selected in the list (`RecordDetails`), a
  collapsible panel.
- **Full size** ([FB-0287](feedback.md#fb-0287)): the tabs and the value
  details are [`maximizable`](toolkit.md#pagelayout-maximize). `Teljes méret`
  at the end of the tab row or in the details' header shows them in a fixed
  window over the page. Below 768 px the details are a row above the panels
  that opens them full screen.
- **Toggle command** [`demo.subkey-values`](toolkit.md#registries)
  (`Alkulcsok értékei`, `type: "toggle"`, `pinned`) on the values list's toolbar: on,
  the list shows the values of the key's direct subkeys (scope
  `parent_key_id`, a computed field of the values) instead of its own
  (`key_id`). The page reads the kept state before the first list and mounts
  the list of the other scope on the list's `toggle` event; the state
  survives that change, a reload and the collapsed `Műveletek` at 390 px.
- **Scope helpers** ([FB-0162](feedback.md#fb-0162)–[FB-0165](feedback.md#fb-0165)):
  the values list of both scopes shares one `preferencesKey`
  (`demo.registry-browser.values`: mode, sort, columns), the toggle is
  `pinned` (it stays beside `Műveletek` at 390 px), on the subkey scope
  `Hozzáadás` presets `Kulcs` with the selected key (`createDefaults`; the
  server still checks the key and the unique name), the computed
  `Szülőkulcs` is a [scope-only field](field-presentation.md#scope-only)
  (`scope_only`, [FB-0166](feedback.md#fb-0166)): the subkey scope uses it, and
  no column, header filter, card sort, `Szűrés` entry or details show it; and
  `Kulcs` (the raw key id) is `column.details: false`, absent from
  `Érték adatai`.
- **Regions as mount targets:** each panel shows its region's
  [placeholder](toolkit.md#loading-and-empty-states) until it has a record:
  the tabs `Válassz egy kulcsot a fában.`, the value panel
  `Válassz egy értéket a listában.` ([FB-0185](feedback.md#fb-0185)). Its
  component is then mounted into the region itself and replaced there on
  every selection or toggle change ([FB-0161](feedback.md#fb-0161)); the page
  keeps no elements of its own. An empty values list says
  `A kulcsnak nincs saját értéke.` or, on the subkey scope,
  `Az alkulcsoknak nincs értéke.` (`emptyText`); Control Panel has no values
  of its own.

Checks: `tests/shell/tree-component.spec.cjs` (roles, keys, selection and
restore at 1366 and 390 px; the component's options, `select`, `activate`,
`refresh(id)`, `refresh()` and destroy on a fixture; the actor without the
node view), `tests/shell/list-toggle.spec.cjs` (pressed state, scope
switch, the first load after a reload, an unpinned toggle's
`menuitemcheckbox` at 390 px, the option checks) and
`tests/shell/scoped-list.spec.cjs` (the create preset and its server
validation, the shared sort, the scope-only parent offered nowhere, the key
hidden from the details, the pinned toggle at 390 px) and
`tests/shell/tree-drop.spec.cjs` (a value dropped on another key moves there,
its own key refuses it).

<a id="d9-workbench"></a>

**D9 `Munkaasztal` work window** ([workbench.ts](../examples/demo-app/frontend/src/workbench.ts),
declared in [application.php](../examples/demo-app/application.php)
`menuCommands`): the [menu command](shell.md#menu-commands)
`demo.workbench`, emphasized, with the tooltip `Munkaablak: nézetváltáskor
is nyitva marad` and the attention of `Jóváhagyások`, opens one
[long-lived window](toolkit.md#long-lived-windows) (`modal: false`, no view
signal, `maximizable`, `id: "demo.workbench"`); a second click brings the
open one forward. The window's Suite Form shows the page's current view
(`view:opened` / `view:closed`) and a note that is only browser state of the
open window: it survives navigation, Back/Forward and record windows, and is
gone once the window closes. `Jegyzet törlése` asks for confirmation, which
stacks above the window and returns the focus to it. Check:
`tests/shell/menu-commands.spec.cjs`.

**Popup menus in `Munkaasztal`** ([popup menu](toolkit.md#popup-menu),
[FB-0202](feedback.md#fb-0202), [FB-0248](feedback.md#fb-0248)): two
`CommandBar` rows, a header (the current draft's `title`, the `popup`
`Előzmények`, `narrow: "icons"`) and a composer below the note (the `popup`
`Modell: …`, its menu named `Modell`). Both are synthetic, nothing is
saved:

- `Előzmények`: 18 drafts dated relative to the window's opening, grouped
  `Ma`, `Az elmúlt 7 nap`, `Régebbi`. Each has its time, `n napja` or date as
  the right-hand detail, the current draft is checked, and the list scrolls.
  A pick makes it current (the header title follows).
- `Modell`: `Automatikus` (detail `a feladat alapján`), then the models `Gyors`,
  `Kiegyensúlyozott` (`alapértelmezett`) and `Alapos`, then, once a model with
  several efforts is chosen, an `Erősség` group. The current choice is
  checked in each group, and the button shows it (`Modell: Kiegyensúlyozott ·
  Közepes`). The menu opens above the composer when there is no room below.
- **What to try:** at 1366 and 390 px, open `Előzmények` with the mouse or
  focus it and press ArrowDown: the checked draft takes the focus, Home/End
  and the arrows move, Enter picks. Escape closes only the menu, and the next
  Escape closes the window. Tab leaves the menu. Switch the theme (Blade,
  Blade Night, `Világos`, `Éjjeli`) with a menu open again. Check:
  `tests/shell/toolkit-menu.spec.cjs`.

<a id="d10-text-revisions"></a>

**D10 `Szövegváltozatok` text revisions** ([text-revisions.json](../examples/demo-app/modules/text-revisions.json),
[text-revisions.php](../examples/demo-app/text-revisions.php),
[text-revisions.ts](../examples/demo-app/frontend/src/text-revisions.ts),
[FB-0207](feedback.md#fb-0207)): an append-only resource, `get` and `create`
only, so a new revision is a new record and none changes. `Változat` is
computed from the insertion order within the document and `Karakter` from the
text; the text itself (`Szöveg`) is not a list column and not in `Adatok`.
The seed has four revisions of `Felhasználói kézikönyv` (about 60 000
characters each: three reworded lines, then a new paragraph and a removed
one, then a renamed chapter heading and a closing line) and three of
`Üdvözlő levél`. The project's read action `previous` names the revision
before the record in the same document, which is the project's rule, not
61ade's. The record command `demo.text-diff` (`Különbség`) then reads both
texts through `get` and opens the [TextDiff](toolkit.md#textdiff)
component in a window that closes with the list. On a document's first
revision it says there is nothing to compare. The demo account may list,
read, create and compare; the reader may list, read and compare.

- **What to try:** select the second handbook revision and press
  `Különbség`: three changes, everything else folded. `n` and `p` (or F7 and
  Shift+F7) move between the changes; open a fold, then `Összes sor
  kibontása`; `Egymás mellett` shows the two revisions side by side. At 390 px
  the window is full screen, the lines wrap and the change buttons stay
  beside `Műveletek`. Switch the theme. Check: `tests/shell/text-diff.spec.cjs`.

<a id="d11-media-sheets"></a>

**D11 `Médialapok` media sheets** ([media-sheets.json](../examples/demo-app/modules/media-sheets.json),
[media-sheets.php](../examples/demo-app/media-sheets.php),
[media-sheet.ts](../examples/demo-app/frontend/src/media-sheet.ts),
[FB-0218](feedback.md#fb-0218), [FB-0223](feedback.md#fb-0223)): campaign
visuals with their data, image and brief. `Adatok` (title, client, channel,
year) and `Kép` are fixed sections; `Kép` holds only the image, a `file`
field of the Signage mount with `details_width: 480`, so it shows its heading
and the image without a label row
([media alone in a section](workspaces.md#details-media-alone)), and
`Leírás` is a long text outside the sections. The
project stylesheet `media-sheet.css` sets `minmax(0, 1fr) auto` columns for
the view (`data-blade-view="demo_media_sheets"`), so the data take the width
the image leaves ([sized image in the details](workspaces.md#details-media-width)).
A double-click or Enter opens the record view `demo.media-sheet`: the page's
`Vissza a listához` command row above a plain `RecordDetails`
([RecordDetails](toolkit.md#recorddetails)), with the brief below the groups
across the width. The seed (web
setup, table `demo_media_sheets`) has three sheets with Signage images (1672 ×
941) and one without an image. The demo account may list, read, create,
update and delete; the reader may list and read.

- **What to try:** open `Éjszakai komp a ködben` at 1366 × 800: the image is
  480 px wide beside the data, the brief follows below them in full, and the
  sheet scrolls as a whole. At 390 px the groups stack and the image is at
  most its group's width. `Tavaszi programajánló` keeps the image's box
  without one. `Adatok` on the list shows the same image width. Switch the
  theme and the language. Check: `tests/shell/record-details-layout.spec.cjs`
  (also `RecordDetails` `fields` and a media field alone in its section
  without a details width, on a fixture page).

<a id="d12-media-browser"></a>

**D12 `Médiaböngésző` media browser** ([media-sheets.json](../examples/demo-app/modules/media-sheets.json),
[media-browser.ts](../examples/demo-app/frontend/src/media-browser.ts),
[FB-0222](feedback.md#fb-0222), [FB-0223](feedback.md#fb-0223)): a page
view over the D11 media sheets whose right-hand panel holds an inner layout
([inner layout](toolkit.md#pagelayout-inner)). The framed `Médialapok` panel
(420 px, resizable, collapsible) holds the list (`ListView`, `panel: false`);
the framed `Kiválasztott médialap` panel declares `inner`: the selected
sheet's `Adatok` fields (`RecordDetails` with those ids as `fields`,
[field subset](toolkit.md#recorddetails-fields), 320 px) beside its image
(`MediaPlayer` without its toolbar, no size, so it fills) over its brief (a
plain element of the page, `attach`, 200 px, the last region, declared
`resizable`). Until a sheet is
selected each inner region shows its placeholder. Select `Tavaszi programajánló`
to see the [passive player](toolkit.md#mediaplayer) with `source: null`.
The empty stage keeps its size when you switch to a sheet with a picture.
On a phone the two panels
and the three inner regions stack, with their own kept sizes. The view needs
`list` and `get` on `demo_media_sheets`.

- **What to try:** select `Éjszakai komp a ködben`, drag the inner lines
  (both neighbours change and the image refits), reload (the sizes stay),
  double-click a line (the declared sizes return), collapse `Médialapok`
  (the inner layout widens), go to 390 px, switch the language. Check:
  `tests/shell/page-layout-inner.spec.cjs`.
- **Own location path** ([FB-0226](feedback.md#fb-0226)): with a sheet
  selected the page sets the whole location bar itself
  (`setLocation(…, {from: "root"})`): `Médialapok › ‹channel› › ‹sheet›`, the
  channel a link to the `Médialapok` list filtered by it. With no sheet
  selected the bar is empty (`setLocation([], {from: "root"})`,
  [FB-0236](feedback.md#fb-0236)): the line stays, without levels, and the
  browser title is the application title. A sheet that cannot be read returns
  the bar to the menu path (`setLocation([])`). Check:
  `tests/shell/location-bar.spec.cjs`.

<a id="d14-message-list"></a>

**D14 `Üzenetek` message list** ([messages.php](../examples/demo-app/messages.php),
[messages.ts](../examples/demo-app/frontend/src/messages.ts),
[FB-0296](feedback.md#fb-0296)): synthetic messages in two folders
(`Beérkezett`, `Archívum`) on a page of its own: a `CommandBar` above a
`ListView` scoped to the chosen folder (`scope: {field: "folder"}`). The
bar's `Szűrés…` opens the list's own `Szűrés` dialog
([`openFilters`](toolkit.md#listview-filter-api)) with `Tárgy`, `Feladó`
and `Olvasatlan`: no folder (the scope) and no arrival (a
[time-range field](workspaces.md#time-range-filters)). `Olvasatlan` (a
toggle) and `Érkezés` (`Bármikor`, `Ma`, `Tegnap`) each change one
condition through `setFilter` and keep the others; the page computes the day
from the browser's local calendar as a UTC interval, so the 25-hour
2026-10-25 of Budapest (the seed's `Óraátállítás…` messages) is exact. The bar
follows the list's `filter` event: Reset in the dialog releases both. A new
folder's list starts with the previous list's conditions. Arrival times show
in the browser's local time (presentation `demo.local-time`); the seed's
recent messages are relative to the setup. `Üzenet érkezése` adds an unread
message received now to `Beérkezett`; the `Olvasatlan` cell is editable, and
the filtered list drops a message read there or elsewhere live.
`reader@example.test` reads the list without `Feladó` (a field deny), so
neither its column nor its dialog input is offered.

- **What to try:** type `jelentés` in `Szűrés…`, then `Olvasatlan` and
  `Ma`; press `Üzenet érkezése`; untick a row's `Olvasatlan`; `Alaphelyzet`
  in the dialog; switch `Mappa`; go to 390 px and use `Szűrés…` over the
  cards. Check: `tests/shell/list-quick-filters.spec.cjs`.

<a id="approvals-attention"></a>

**`Jóváhagyások` approval queue** ([approvals.json](../examples/demo-app/modules/approvals.json)):
a small declarative view whose menu entry shows how many items wait for
approval ([menu attention](shell.md#menu-attention)): `attention` with the
filter `status: pending` and the tone `warning`. The seed has three pending
items; changing an item's `Állapot` in the table (or on the server) updates
the count on the entry, the `Feature demó` branch and the collapsed `Menü`
live. The demo account may list and update; the reader has no access and sees
neither the entry nor a count. Check: `tests/shell/menu-attention.spec.cjs`.

<a id="changes-inbox"></a>

**`Változások` change inbox** ([changes.json](../examples/demo-app/modules/changes.json),
[FB-0212](feedback.md#fb-0212)): synthetic automatic changes reviewed like an
inbox ([value tones and emphasized records](workspaces.md#value-tones)). The
three unseen ones (`Látott` unticked) are bold with the hidden marker `Új`
(`emphasis`). The menu entry counts them in the primary tone with the
accessible name `Változások, 3 új` (`attention.label`). `Hatókör` draws
`Minden bérlő` as a warning label (`column.tones`). `Jóváhagyás` is a computed
select, the status of the linked `Jóváhagyások` item, toned primary, success
and danger, and its header filter offers the labels. Ticking `Látott` drops
the emphasis and the count live. The table `demo_changes` comes from the web
setup. The demo account may list and update; the reader has no access. Check:
`tests/shell/value-tones.spec.cjs`; the branch and `Menü` sums in
`menu-attention.spec.cjs` include it.

Synthetic accounts: `demo@example.test` (admin), `viewer@example.test`
(menu only), `blocked@example.test` (consumer `active=0`),
`twofactor@example.test` (code, English default), `oauth@example.test`
(OAuth only; random unknown password), `reader@example.test` (read-only Tasks
without the description field; file manager browse/read only), `skin@example.test`,
`skins@example.test` and `bladeskin@example.test` (application skins only). Shared synthetic password: `61ade-demo`.
Setup adds missing synthetic accounts to an existing database without changing
existing ones; an account added later takes the next free id.

<a id="oauth-kulcsok"></a>

### OAuth keys

Keys stay in ignored `examples/demo-app/.env`:
`BLADE_DEMO_GOOGLE_CLIENT_ID`/`_SECRET`,
`BLADE_DEMO_FACEBOOK_CLIENT_ID`/`_SECRET`;
`BLADE_DEMO_URL` supplies callback base. See [provider setup](authentication.md#szolgáltatói-beállítás-google-facebook).
No simulated provider or mockup page remains (FB-0047).

<a id="demó-postafiók-mailbox"></a>

### Demo mailbox (`/mailbox/`)

The sign-in window does not link to the mailbox ([FB-0098](feedback.md#fb-0098)).
Open `/mailbox/` directly when testing synthetic e-mail confirmation.

The demo does not send mail. It uses [command delivery](authentication.md#levélküldés)
with [bin/outbox.php](../examples/demo-app/bin/outbox.php): it takes the
arguments of the Infra mail helper and stores recipient, subject and HTML body
as JSON in `tmp/demo/outbox` (last 50). A [visitor sandbox](#visitor-sandboxes) has its own outbox and never uses the helper below.

Real mail is opt-in per host, never from Git: when the Git-ignored
`examples/demo-app/.env` sets `BLADE_DEMO_MAIL_HELPER` (the helper path, e.g.
`/space/share/bin/send-infra-mail.php`) and `BLADE_DEMO_MAIL_FROM` (an allowed
sender, e.g. `noreply@example.test`), mail to addresses outside
`@example.test` goes out through the helper with `--transport=auto`.
`@example.test` (reserved, undeliverable) always stays in the outbox, so the
synthetic accounts and browser tests are unchanged. The catalyst checkout sets
both ([FB-0065](feedback.md#fb-0065)). The mailbox renders HTML inside a
sandboxed frame.

<a id="kivétel-az-1-szabály-alól-dokumentáltan"></a>

### Documented framework-first exception

`/mailbox/` is a test double for an external recipient mail client, not an
admin interface. Extending the framework cannot replace the external party
being simulated. Boundary: demo/tests only, no 61ade admin functionality, never
a consumer operational interface.

<a id="signage-media"></a>

### Signage media

Owner decision of 2026-10-31 ([FB-0112](feedback.md#fb-0112)): the
`Digitális kijelző` demo plays real media instead of synthetic fixtures, and
the media stay out of Git. `BLADE_DEMO_SIGNAGE_MEDIA` in
[signage.php](../examples/demo-app/signage.php) lists them (file name, asset
title, stored MIME type, play time). The files themselves are in the
git-ignored `examples/demo-app/resources/media/` (about 81 MB) on `catalyst`.
File names and asset titles are English demo data (owner request of
2026-10-31, [FB-0114](feedback.md#fb-0114)); setup renames the earlier
Hungarian names of an existing database (`BLADE_DEMO_SIGNAGE_FORMER`: the file
unless the English name is taken, the asset title only while it is the former
one):

| Media | Files | Source |
| --- | --- | --- |
| 10 images (1672 × 941 PNG, 10 s each) | `<title>.png`, e.g. `Craft coffee, slow mornings.png` | Generative images uploaded by the owner |
| 4 videos (MP4) | `3d-logo-intro.mp4`, `black-friday-neon.mp4`, `office-building-at-dusk.mp4`, `sunny-pedestrian-street.mp4` | Stock clips uploaded by the owner from free sources |
| 4 music tracks (MP3, about 3 min each) | `calm-music.mp3`, `exciting-music.mp3`, `cheerful-music.mp3`, `dramatic-music.mp3` | Mood tracks for the demo playlist |

The brand scene `blade-brand.js` is source code and stays in Git
(`resources/files/`). Every `setup-workspace.php` run
(`blade_demo_signage_media()`) stores a missing file in the `Signage` mount
root, keyed by its name, and creates the asset of a file that no asset
references. It never changes or deletes other data. A file missing from the
media directory is reported on stderr and skipped, so the demo still sets up
without it. On an empty asset table, `blade_demo_signage_seed()` also creates
the sample programme: the playlists `Morning playlist`, `Daytime playlist`,
`Evening playlist` and `Weekend playlist`; the brand scene as the default of every
weekday; and weekly events from Monday. On weekdays these are `Morning playlist`
06–10, `Brand animation` 10–12, `Daytime playlist` 12–17,
`Orange fizz` 17–18 and `Evening playlist` 18–22. On weekends they are
`Morning playlist` 06–10, `Weekend playlist` 10–18 and `Evening playlist` 18–22. The music is
in the `Médiatár` only, not in the programme. The visitor
[sandbox seed](#visitor-sandboxes) is a fresh setup, so the media directory
must exist when the web setup runs. `tests/shell/signage.php` and the signage
browser specs need it too.

<a id="visitor-sandboxes"></a>

## Visitor sandboxes

Owner decision of 2026-10-31 ([FB-0110](feedback.md#fb-0110)): every visitor of
https://demo.61ade.com/ (`/`, `/admin/`, `/tenants/`, `/mailbox/`) works on an
own copy of the pristine demo data, so nobody can spoil the demo for the
others. There is no global reset, and nothing is mocked in the browser: the copy
runs the same server code (validation, ACL, hooks, files, API keys).
[sandbox.php](../examples/demo-app/sandbox.php) implements it; each web
entrypoint calls `blade_demo_sandbox_enter()` before its application file, and
`public/.htaccess` turns it on with `SetEnv BLADE_DEMO_SANDBOX 1`.

| Part | Behavior |
| --- | --- |
| Seed | `BLADE_DEMO_INSTANCE=web php8.4 examples/demo-app/setup-workspace.php` also builds `tmp/web/sandbox-seed/`: a fresh setup of its own (no data the shared instance gathered) with a `.seed` stamp. Copies share its file-store blobs (content-addressed, never written in place) through hard links, so media do not multiply. A new seed makes every copy start over on its next request. |
| Copy | A first request gets a signed `blade_demo_sandbox` cookie (HttpOnly, Secure, `SameSite=Lax`, browser session) and comes back at once to the same address; the copy `tmp/web/sandboxes/<id>/` is made only when the cookie returns, so a client without cookies never makes one. Any other request without the cookie answers 401 like an ended session. |
| Lifetime | Purged after one idle hour; the next request starts a fresh copy. Activity is recorded once a minute. |
| Limits | At most 100 copies (the least recently active gives way), 200 MB of own data per copy, shared blobs not counted (a larger one starts over), uploads of 20 MB per file, and no new copy while the volume has less than 2 GB free. |
| Inside a copy | Live lists poll (no WebSocket), mail stays in the copy's own outbox, read in `/mailbox/` (nothing goes out), and the OAuth buttons open the provider overlay without provider keys (the setup feedback instead of a real sign-in). The API works with keys made in the copy; a client sends the browser's `blade_demo_sandbox` cookie with the `Authorization` header. |
| Shared instance | `tmp/web` itself, for development and the browser tests: `developer.key` (written by the web setup) as the `blade_demo_developer` cookie selects it. Open `https://demo.61ade.com/?developer=<key>` once to store the cookie; [tools/playwright-test.cjs](../tools/playwright-test.cjs) adds it to every test context. |

Checks: `php8.4 tests/shell/sandbox.php` (seed, signed ids, separate copies,
idle purge, new seed, quota, limit, withheld settings) and
`npm run test:browser -- tests/shell/sandbox.spec.cjs` (two visitors and the
shared instance do not see each other's task; the cookie redirect and the 401).

<a id="webszerveres-futtatás-apache--php-fpm"></a>

## Web-server execution (Apache + PHP-FPM)

The managed URL serves `public/` behind the web server with an IP access policy.
Compared with the CLI demo instance:

- `public/.htaccess` sets `BLADE_DEMO_INSTANCE web`, selecting `tmp/web/`; CLI uses `tmp/demo/`. The developer and `www-data` therefore do not write the same instance.
- Initial/schema setup: `BLADE_DEMO_INSTANCE=web php8.4 examples/demo-app/setup-workspace.php`. Setup creates 02770 directories and 0660 databases. If group access is insufficient, a platform-approved ACL is needed, e.g. `setfacl -R -m u:www-data:rwX,d:u:www-data:rwX tmp/web`; do not change host policy as an onboarding workaround.
- Apache must forward Authorization to FPM. `CGIPassAuth On` in `.htaccess` supplies this; otherwise Bearer calls appear as UI calls and return 403. Every Apache-hosted consumer needs it or equivalent vhost configuration.
- Under FPM, `PHP_BINARY` is the daemon. The demo selects the CLI interpreter via `BLADE_PHP`, otherwise `PHP_BINDIR/phpX.Y`.
- OAuth callbacks use configured `BLADE_DEMO_URL`, never Host. Key files must be readable only by developer/web-server principals; the documented access arrangement is no other-user permissions plus a `www-data` read ACL. Both AuthHandler links must be readable by the server.

## WebSocket live data

The feature demo (`/`) polls by default. It selects the WebSocket transport
when the Git-ignored `examples/demo-app/.env` sets
`BLADE_DEMO_LIVE_ENDPOINT=wss://demo.61ade.com/live`, which the catalyst
checkout does ([FB-0068](feedback.md#fb-0068)). Set it only while the Infra
unit and the `/live` proxy run: WebSocket does not fall back to polling. The
FPM pool must not force `session.save_path`: the bridge reads the sessions
from the application runtime.
The same unit serves the starter admin and the tenant demo: the feature demo's
`LiveConfig` lists `admin-application.php` and `tenant-application.php`, which
connect to `<endpoint>/admin` and `<endpoint>/tenants`
([FB-0074](feedback.md#fb-0074)).

This checkout cannot be supervised by deploy-jobs, so Infra installs one unit
for the demo with these settings:

| Setting | Value |
| --- | --- |
| User | `www-data` (the PHP-FPM pool identity) |
| Working directory | `/space/share/libs/61ade` |
| Command | `/usr/bin/node /space/share/libs/61ade/packages/php/bin/live-server.mjs` |
| `BLADE_LIVE_PORT` | `8088` (listens on `127.0.0.1` only) |
| `BLADE_LIVE_ORIGIN` | `https://demo.61ade.com` |
| `BLADE_AUTOLOAD_FILE` | `/space/share/libs/61ade/examples/demo-app/vendor/autoload.php` |
| `BLADE_APPLICATION_FILE` | `/space/share/libs/61ade/examples/demo-app/application.php` |
| `BLADE_PHP` | `/usr/bin/php8.4` |
| `BLADE_DEMO_INSTANCE` | `web` (the same `tmp/web` instance as Apache) |
| Writable | `/space/share/libs/61ade/tmp/web` (sessions, live tickets, SQLite); the rest of the checkout read-only |

The proxy forwards `/live` on `demo.61ade.com` to `http://127.0.0.1:8088/live`.
The bridge is one long-running PHP process. It re-runs the application file
for every observation, but classes and `require_once` files (the framework,
`common.php`) stay as first loaded. It therefore reloads itself: when an
included PHP file changes or vanishes, it exits with code 75 between requests,
and the server starts a new bridge and re-sends the unanswered requests, so open
sockets stay open. When the content of `live-server.mjs` changes (a rebuild with
an identical bundle does not count), the server closes its sockets with 1012 and
exits with 1; the unit's `Restart=on-failure` starts the new bundle and the
browsers reconnect with backoff. Changes under `packages/php`, to demo PHP and
to the server bundle therefore need no restart. Only the change that introduced
this self-reload needs one last owner restart ([FB-0075](feedback.md#fb-0075)).

<a id="folyamatos-bővítés-kötelező"></a>

## Continuous extension (mandatory)

Every demonstrable new framework capability enters the full feature demo as
module, field, action or configuration and the table above in the same batch.
A new or changed public toolkit API also gets a use in the demo's project
module ([toolkit consumer](#toolkit-consumer)) and, where it shows the API
better than an invented snippet, an excerpt in the toolkit's
[worked examples](toolkit.md#worked-examples). The starter admin and the
tenant demo stay declarative (no modules); the starter admin changes only
when the mandatory starter set changes.
See [project rules](development.md#mandatory-framework-development-rules).

<a id="ellenőrzés"></a>

## Verification

- `php8.4 tests/shell/contracts.php`: both setups, exact starter views, separate sessions/paths/assets and feature-demo accounts/login modes; the starter admin and the tenant demo declare no modules, stylesheets, logo, sign-in stylesheets, sign-in content or sign-in modules, the feature demo `new Logo(placement: 'both')` (the product logo, no own logo file), `branding/sign-in.css`, `branding/sign-in.js`, notice and mailbox link, the feature demo exactly its `app/demo.js` and `app/demo.css`, each keyed by its built file ([toolkit consumer](#toolkit-consumer)), and the starter admin's `admin.js` by its file.
- `php8.4 tests/shell/signage.php` (needs the [signage media](#signage-media)): the demo media and sample programme (Signage root, stored type, music length, one asset each, an idempotent step restoring only a missing asset), audio upload as an asset, the activation map and the offered record view `demo.asset-viewer` (also for the reader, not without `signage_assets.get`).
- `npm run test:browser -- tests/shell/toolkit-demo.spec.cjs`: the feature demo requests `/app/demo.js?v=<file key>` once (bootstrap `modules`, the network and the file's mtime and size agree) and `admin.js` with its file key, never `?v=32`, links `app/demo.css?v=<file key>` once after `admin.css`, and starts without the module error toast or console report; `/admin/` and `/tenants/` have no bootstrap `modules`, request no script outside `assets/` and link no `app/demo.css`.
- `npm run test:browser -- tests/shell/sign-in-branding.spec.cjs` ([sign-in customization](shell.md#sign-in-branding)): the sign-in window shows the logo with its accessible name once (the top-row copy `aria-hidden`) and the light or dark image by theme, `branding/sign-in.css` is linked once after `admin.css` and applies through `data-blade-page`; the notice, the keyboard-reachable mailbox link and the module's footer line (following the theme) sit inside the window below the form; a failing module is reported on the console and the sign-in still works; the logo is the inlined product logo with every part addressable and unique gradient ids; after sign-in the logo closes the top row, follows a theme switch and a dark-based skin, and the sign-in stylesheet, content and modules are gone; at 390 px the window fits with everything and the top row leaves the logo out; the starter admin and the tenant demo show the product logo in the window and the top row and none of the rest.
- `npm run test:browser -- tests/shell/toolkit-demo-tasks.spec.cjs` ([D4](#toolkit-d4-tasks)): `Prioritás` edited through the table cell's edit button, the update and create panel forms and the card editor (pointer and keyboard), saved through `__edit`/`update`/`create` and re-rendered (also in `Adatok`); a value rewritten in transit is refused by the server with the field error in the editor; `Másolás szövegként` disabled without a record, copying the cursor record and the marks (stubbed clipboard, exact text), a refused clipboard in the error dialog, from `Műveletek` at 390 px; the stars follow Blade/Blade Night/light/dark. Tasks carry a run prefix and are deleted.
- `npm run test:browser -- tests/shell/toolkit-demo-readings.spec.cjs`: the [readings dashboard](#readings-dashboard) opens from the menu, its summary and chart data follow the header filter (compared with the `list` action) and the selected row, the theme switch repaints the chart and summary, the phone layout stacks and rebuilds at the breakpoint, navigating away leaves no chart, summary or listener, and a filter set on the dashboard leaves the `Mérések` page unfiltered; the plain `Mérések` list shows `demo.reading-bar` in table, cards and details and still sorts on the server.
- `npm run test:browser -- tests/shell/toolkit-demo-assets.spec.cjs` (D1; needs the audio assets on the managed demo): audio type and length columns, an audio upload through the asset's file field, activation per MIME type or class in table, cards and tiles (`aria-description` `Megnyitás: Médianéző` for images, video, audio and the animation), the animation's type, glyph, toolbar `Lejátszás` and SandboxFrame stage, Back and `Vissza a listához`, an image record by address, play, pause, `Elejére`, `Előre`/`Vissza 5 mp`, loop at the end and its preference across a reload, the details content, a record change, themes, destruction on leaving, an unknown record, and the 390 px layout rebuilt at 1400 px with the position kept. It deletes the assets and files it creates.
- `npm run test:browser -- tests/shell/toolkit-demo-playlist.spec.cjs` ([D2](#toolkit-d2-playlist)): see its checks there.
- `npm run test:browser -- tests/shell/toolkit-demo-playlist-editor.spec.cjs` ([D5](#d5-playlist-editor)): see its checks there.
- Ignored `.env.test` supplies `BLADE_DEMO_URL` and `BLADE_DEMO_INSTANCE=web`; every browser spec runs against the managed server and none starts a local server ([development](development.md#unified-playwright-configuration)).
- `npm run test:browser -- --project=shell tests/shell/demo.spec.cjs`: login modes/language row, provider overlay/start, mailbox code/English default, account columns, API issue/use/revoke, starter menu and Tasks. Real provider completion remains unverified; FB-0050 records Google's callback mismatch.
- `npm run test:browser -- --project=shell tests/shell/dialogs.spec.cjs`: six combinations on desktop/320×480, keys/focus and invalid-login caller.
- Feature-demo specs migrated from the former localhost fixtures ([FB-0052](feedback.md#fb-0052)): `related-fields`, `grid-edit`, `list-integration`, `preferences` (Tasks), `grid-sort` (Mérések), `i18n` (Hungarian/English) and `authentication` (`twofactor@example.test`, demo mailbox, Users admin switch). They delete the tasks they create and restore changed account state.
- `php8.4 tests/shell/files.php` and `npm run test:browser -- tests/shell/files.spec.cjs`: the file manager ([files](files.md#demo-and-verification)); the spec removes the entries it creates.
- `php8.4 tests/shell/calendar.php` and `npm run test:browser -- tests/shell/calendar.spec.cjs`: the event calendar and signage playlist ([calendar](calendar.md#demo-and-verification)); the spec deletes the events it creates.
- `php8.4 tests/shell/diagram.php` and `npm run test:browser -- tests/shell/diagram.spec.cjs`: the topology builder ([diagrams](diagrams.md#demo-and-verification)); the spec removes the diagrams and element types it creates.
- `npm run test:browser -- tests/shell/workspace.spec.cjs`: Notes on the feature demo observe an external SQLite write through polling, or, when `.env` selects WebSocket, through an update frame on the tab's one `/live` socket (one socket also while switching tenant-demo views and expanding sub-views); the starter admin and the tenant demo receive updates on `/live/admin` and `/live/tenants`, and the feature demo path refuses their tickets. The WebSocket cases skip under polling and vice versa.
- `php8.4 tests/shell/tenancy.php` and `npm run test:browser -- tests/shell/tenancy.spec.cjs`: the tenant demo and the tenancy security matrix ([tenancy](tenancy.md#verification)). The spec switches demo@ back to Alfa.
- Manual verification: open the managed URLs directly from the checkout.


### Optional audio spectrum

The D1 media viewer uses a full-width 2U PageLayout: a left player region
with the transport CommandBar at its top, and resizable, collapsible details
on the right. Narrow screens stack the regions. The player toolbar is below
the stage. Animation frames opt into the shared SandboxFrame autoplay
delegation; their scene runtime still controls when playback starts. It enables `visualizer: "spectrum"` for audio assets through
its public `MediaPlayer` declaration. Open an audio item in Médianéző and press
Play to see the frequency bars; pause resets them. Other media keep their
existing stages. Repeat synchronization for composed players is documented in
[MediaPlayer](toolkit.md#mediaplayer). This is a synthetic example; no consumer
code or data is required.

The original native audio timeline uses orange elapsed time, darker amber
buffered time and black unbuffered time in browsers supporting WebKit media-control CSS. Its controls
and dimensions remain unchanged; no additional timeline is displayed.

### Inbox collection command

**Beérkezett értesítések** demonstrates a collection command beside a bulk
record command. Its two unseen notices and one seen notice use native list
selection, emphasis and attention. **Összes látottnak jelölése** runs once for
the entire inbox, independently of the cursor, marks and current list filters.
It disables at attention zero and becomes available when a new unseen notice
arrives. **Látottnak jelölés** keeps ordinary record/bulk rules. The reader can
view notices but has neither write command. [Collection commands](workspaces.md#collection-commands).

<a id="korlátok"></a>

## Limits

- The unauthenticated demo mailbox is a development tool, not a consumer security pattern.
