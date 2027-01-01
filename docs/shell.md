# 61ade application foundation: login, menu and workspace

Mandatory direction: [61ade = ADE v2](decisions/0002-framework-first.md).
The framework owns general behavior and DHTMLX controls; consumers provide
application definitions and business adapters. The initial capability is
DHTMLX Window/Form login, Menu, Toolbar and Layout with an empty workspace.
There is no separate application frontend, dashboard or placeholder page.
For the later feature/workspace/ACL layer, see [ACL and actions](access-and-actions.md).

An optional [public identity](authentication.md#public-access) offers the same shell
without login, with explicitly granted guest rights. Its Sign in button sits
immediately before the rightmost top-row logo on desktop and beside the controls
hamburger on phones, where the public shell hides the logo while offering Sign in.
A completed login switches to the member's rights, and logout returns to guest access.
The default remains mandatory login.
Public Sign in opens a modal over the existing view; X, Escape or Cancel before
a challenge preserves that view, unsaved input and live connection without a
reload. Public code/password-change windows are closable too, through the
existing server cancellation. A direct sign-in address or a failed/pending
authentication POST keeps the guest-only view
behind the window ([public sign-in behavior](authentication.md#public-access)).

<a id="keretszerződés-és-használat"></a>

## Framework contract and usage

After Composer autoloading, the PHP consumer entrypoint calls only:

```php
Blade\Infrastructure\HttpEntrypoint::run(static fn() => require '../application.php');
```

`application.php` returns `Blade\Shell\ApplicationDefinition`. Required:
`title`, `identities` (IdentityProvider), `menu` (Menu), `runtime` (private
writable directory). Optional: `sessionName`, `cookiePath`, string `version`
(default empty), `assets` (browser path to built assets relative to the page,
default `assets`; e.g. `../assets` for the [starter admin](demos.md) at `/admin/`),
`documentRoot` (the directory served at `/`, default the request's
`DOCUMENT_ROOT`; the shell keys `admin.js`, `admin.css` and every other linked
asset by its file below it, see [cache keys](toolkit.md#cache-keys)).
Other options include `authentication`, `languages`, `accounts`, `oauth`;
see [authentication](authentication.md); `logo`, `signInStylesheets`, `signIn`
and `signInModules` customize the sign-in pages ([sign-in customization](#sign-in-branding)). JSON uses `application.version`, e.g.
`"title":"Minta admin","version":"0.1.0"`. Startup, errors, sessions, CSRF,
login/logout, metadata and UI rendering belong to the framework.

`IdentityProvider` exposes `authenticate(username,password)` and `find(id)`,
returning `Identity(id,displayName,attributes)` on success. Backend attributes
are not serialized. Every authenticated HTTP request calls `find` to recheck
the account and permissions.

`SqlIdentityProvider` accepts explicit table/column mapping, validates identifiers
and reads only declared columns with bound parameters. Password hashes must
never enter attributes. Default verification is `password_verify`; server-side
`passwordVerifier`/`allowed` callbacks adapt existing password formats and
account state. This is business adaptation, not an application login flow.
The provider only reads.

<a id="database-connection"></a>

`Database::fromEnvironment(file,prefix,readOnly)` opens PDO MySQL from
`PREFIX_HOST/PORT/NAME/CHARSET/USER/PASSWORD` and an optional
`PREFIX_COLLATION`. Process env overrides the file.
`readOnly: true` starts read-only transactions. Demo and unit tests use isolated PDO SQLite.
`Database::connect` uses native prepared statements.

**Connection collation prerequisite.** The connection collation must match
the collation of the schema's string columns. 61ade compares stored string
columns with expressions such as `CAST(id AS CHAR)`, which take the
connection collation. If the two differ, for example a
`utf8mb4_general_ci` connection on a `utf8mb4_unicode_ci` schema, MySQL
rejects those queries with error 1267 (*Illegal mix of collations*). This
affects:

- the tenant membership check (`Tenancy::member`/`memberships`), and with
  it every tenant-scoped request;
- account administration;
- lists of resources with `RelatedSet` or `RelatedStorage`;
- tenant-access administration;
- `Accounts::nameSql`/`visibleSql` compared with a column.

The ACL rule lookup and delegated access bind their values and do not
depend on it ([FB-0179](feedback.md#fb-0179)). Set
`collation` (JSON `database.collation`, env `PREFIX_COLLATION`) to the
schema's collation, for example `utf8mb4_unicode_ci`. The value must belong
to `charset` and is applied with `SET NAMES charset COLLATE collation`.
Without it, the connection keeps the collation that the client chose for
`charset`, not the server's or the schema's default. With PHP mysqlnd and
`utf8mb4` on MySQL 8.0, that is `utf8mb4_general_ci`, even when the server
and the schema default to `utf8mb4_unicode_ci`. A host that opens its own
PDO connection sets the same collation itself. `Database::connect` has no
socket option: `host` `localhost` connects through the Unix socket named by
PHP's `pdo_mysql.default_socket`, and the port is then ignored.
Comparisons follow the column collation, so under a case-insensitive
collation, string keys that differ only in case compare equal. Stored
identifiers must not rely on case.

<a id="deklarált-menü"></a>

## Declared menu

```php
use Blade\Navigation\{Menu, MenuItem};
use Blade\Shell\Identity;

$menu = new Menu([
    new MenuItem('library', 'Nyilvántartás', [
        new MenuItem('documents', 'Dokumentumok'),
    ], visible: static fn(Identity $actor) => $actor->attributes['canViewLibrary']),
]);
```

61ade validates unique stable IDs across the tree, evaluates `visible`
server-side and omits empty branches. Browsers receive only `id`, `label`,
`items`, `disabled`; never callbacks, SQL or account attributes.
The consumer hierarchy renders recursively as native DHTMLX Menu.

Historical shell MenuItem leaves are disabled. Implemented modules enter
navigation from Feature Registry view definitions. Placeholder content and
business actions do not belong in this initial shell API; later feature
navigation is described below, and a project command in the row is a
[menu command](#menu-commands). Logout is a working framework menu action.
For a new module, first implement needed feature/action/policy capabilities,
then configure its business integration.

### Submenus within view groups

A grouped view can appear one level deeper in the main menu. Give both views
the usual `group` (for example `Skinek`) and map their view IDs to the same
submenu label in `ApplicationDefinition`:

```php
menuSubgroups: [
    'demo.fantasy-sheets' => 'Classic fantasy',
    'demo.fantasy-texts' => 'Classic fantasy',
],
```

The JSON equivalent is `application.menu_subgroups`. Each key must name a
declared, grouped menu-entry view and each value must be a nonblank string.
The shell translates the label using the application's language catalog.
Each subgroup appears at its first offered view's position, alongside any
direct entries in the same group. Views keep their declaration order inside
the subgroup. An actor offered no children sees no subgroup.

Opening a leaf uses its usual view URL. The location bar includes the subgroup
and the compact desktop row can show the open leaf's siblings when they fit.
Group separators and group icons apply to the top-level group.

<a id="menu-group-separators"></a>

### Separators before view groups

`ApplicationDefinition(menuSeparators: ['Management'])` (JSON
`application.menu_separators`) inserts one native DHTMLX
`{type: "separator"}` immediately before the named group of views. Use the
group's original declaration label; the shell translates it and includes it
only when the actor is offered that group. The list must contain unique,
declared view groups; unknown groups and invalid values fail at startup.

View declaration order still determines menu order. There is no leading
separator when the group is first. The existing separator before logout
stays, and both separators remain inside the compact `Menü`. Current-view
marking is unchanged. With the default empty list, existing menus stay the
same. The feature demo uses the default empty list.

### Right-aligned menu entries

A workspace can place whole view groups and individual ungrouped views at
the right of the full menu row. List the entries in their desired order.

```php
menuTrailing: ['group:Settings', 'view:tokens'],
```

The JSON equivalent is `application.menu_trailing` with the same list of
strings. Use the original group label after `group:` and the registered view
ID after `view:`. Use `select:<id>` for an [application menu selector](#application-menu-selectors). Each entry must identify a distinct top-level menu target.
A grouped view moves with its group. Record pages and hidden views have no
top-level menu entry.

For example, with a Records view and a Switch context menu command, the full
row shows Records, Switch context, a flexible spacer, Settings and Tokens,
then the session separator and logout for a signed-in user. Only entries
offered to the current actor appear. When the row collapses, the navigation
inside `Menü` uses its original declaration order. Omitting the option keeps
the default layout.

### Application menu selectors

An application supplies the choices and current value on each page load. A
project module handles a change. In the full menu, the current label and down
arrow use the same alignment and spacing as the theme selector. For example,
place a period selector
immediately before the Settings group separator with these named arguments
to `ApplicationDefinition`:

```php
menuSelects: [new \Blade\Navigation\MenuSelect(
    id: 'reports.period',
    options: [
        ['id' => 'month', 'label' => 'Monthly'],
        ['id' => 'quarter', 'label' => 'Quarterly'],
    ],
    value: $currentPeriod,
)],
menuTrailing: ['select:reports.period', 'group:Settings'],
menuSeparators: ['Settings'],
```

Register the change handler in a project module. This example calls the application's
`reports.set_period` action.

```js
export default function register(app) {
  app.menuSelects.register("reports.period", {
    async run({value}) {
      await app.server.call("reports", "set_period", {values: {period: value}});
    },
  });
}
```

The handler receives `{app, view, value}`. The value is the option ID and
`view` is the currently open view, if any. The native menu button shows the
current option label and a down arrow. On success, the shell displays the
chosen label. A rejected promise or thrown error keeps the previous choice
and opens the shell error dialog. Picking the current value or clicking again
while a change is pending does not start another switch. The application
handles persistence, authorization and refreshing any affected data.

JSON uses `application.menu_selects` with the same `id`, `options` and `value`
fields. An optional `visible` closure (a named visibility binding in JSON)
controls who receives the selector. Each selector has a unique, project-prefixed
registry name of up to 100 bytes. Its ordered options list must contain at
least one entry and include the current value. Option IDs (up to 100 bytes)
are unique within the selector. Labels (up to 80 bytes) use the translation
catalogue. Both are nonblank UTF-8 strings without ASCII control characters.

Only a selector with a registered handler appears. Without a trailing
placement, selectors follow the view entries in declaration order. In the
compact layout the selector opens inside the main menu.

<a id="menu-group-icons"></a>

### Icons of view groups

`ApplicationDefinition(menuGroupIcons: ['Management' => 'bi bi-briefcase'])`
(JSON `application.menu_group_icons`) gives the menu entry of a view group its
[icon](icons.md#icon-choice). Keys are the groups' original declaration labels;
unknown groups and invalid icon classes fail at startup. The shell translates
the label and sends the icons of the groups offered to the actor only
(bootstrap `menuGroupIcons`). In PHP, `Registry::groupIcon($group, $icon)` sets
the same after the group's first view is declared. `Administration::register()`
gives its group `bi bi-sliders`; the application map can replace it. A group
without an icon shows `bi bi-folder2-open`. Menu order, separators, ACL and the
compact menu are unchanged.

<a id="menu-attention"></a>

### Menu attention: a live count on a view's entry

A list view's menu entry can show how many of its records wait for someone,
for example items awaiting review that background work adds
([FB-0160](feedback.md#fb-0160)). Opt in per view with the filters that
select those records and a tone:

```php
$registry->view('proposals', 'Javaslatok', $columns, ['get', 'update'],
    attention: ['filters' => ['status' => 'pending'], 'tone' => 'warning']);
```

JSON: `"view": {"title": "…", "attention": {"filters": {"status": "pending"}, "tone": "warning"}}`
(also `SqlResource::register(…, attention: …)` and `View::list`).

- **Count:** the number of the view's records matching `filters`, for the
  actor: the view's ordinary, ACL-checked list read (row ACL, the tenant, the
  resource's `where`) with those filters and one row, whose `matched` count is
  shown. Only the number and the tone reach the browser; the filters are the
  declaration, never record data. A field the actor may not query fails that
  read, and the entry stays plain.
- **Declaration rules:** a list view with a menu entry that is not a
  singleton (not `menu: false`, not a record view); 1–8 filters on fields of
  the view's resource that a list may filter: not secret, of type text
  (`LIKE`, as in the list), select, checkbox (`0`/`1`) or number (digits),
  not a media field; a non-empty value of at most 255 characters. `tone` is
  `warning` (default), `danger` or `primary`. `label`, when given, holds
  `{count}` exactly once beside other text, at most 100 characters without
  control characters. Anything else throws
  `InvalidArgumentException` when the view is declared.
- **Display:** with a count above zero, the entry shows the count as a badge
  in the tone (`99+` above 99); its branch and, below the menu's width, the
  collapsed `Menü` button show the sum of the counts they hold in the most
  urgent tone (`danger`, then `warning`, then `primary`), also the compact
  menu's sibling entries. At zero the entry is exactly like every other one.
  A badge stays 18 px high and shares the label/icon's vertical centre;
  adding a count does not change the menu row or button height.
  The tones are theme colours (`warning` uses the warning dialog's accent,
  which Suite does not define), and the number itself is always visible, so
  colour is never the only signal.
- **Accessible name:** the entry's name carries the count: `Javaslatok, 3
  függőben` (`{count} függőben`, translated by 61ade: `3 pending`). A view
  whose records are in another state names it with `label`, a translatable
  message holding `{count}` once, translated through the project catalogues
  like a title: `'label' => '{count} új'` → `Változások, 3 új` (en `3 new`,
  [FB-0212](feedback.md#fb-0212)). A menu command showing that view's count
  uses the same text. The badge itself is hidden from screen readers. A branch and `Menü` keep their names;
  the entries inside them carry the counts.
- **Live:** each such view holds one subscription of one row on the tab's
  [live channel](workspaces.md#live-channel), WebSocket or polling, like a
  list, so a change on the server (another user, background work, the view's
  own saves) reaches open pages within the live interval, and an open menu
  updates in place without closing. A hidden tab pauses it like every list.
  The subscription counts against the channel's limits (64 subscriptions and
  2000 rows per connection) with one row.
- **Security:** an actor who is not offered the view gets neither the entry
  nor the subscription; a refused read (`denied`) shows the plain entry.

Limits: the count is that of the declared filters only (no server callback
and no per-actor filter value such as "assigned to me", which a project
expresses as a `where`, the ACL or a dedicated view); one count per view; no
attention on custom `Menu` items, a record view or a `menu: false` view.

<a id="menu-commands"></a>

### Menu commands: an application command in the menu row

An application can put up to three commands in the menu row that run project
code, for example opening a work window, instead of opening a view
([FB-0199](feedback.md#fb-0199)). The server declares the entry; a project
[module](toolkit.md#registries) registers what it does under the same name:

```php
use Blade\Navigation\MenuCommand;

new ApplicationDefinition(…, menuCommands: [
    new MenuCommand('demo.workbench', 'Munkaasztal', icon: 'bi bi-pencil',
        tooltip: 'Munkaablak: nézetváltáskor is nyitva marad',
        visible: static fn(Identity $actor) => true, attention: 'demo_approvals'),
]);
```

```ts
app.commands.register("demo.workbench", {
  placement: "menu",
  run: ({ app, view }) => openWorkbench(app, view),   // `view`: the page's open view, if any
});
```

JSON: `"application": {"menu_commands": [{"id": "demo.workbench", "label":
"Munkaasztal", "icon": "bi bi-pencil", "tooltip": "…", "emphasized": true,
"visible": "<identity binding>", "attention": "demo_approvals"}]}`, where
`visible` names an identity binding `Closure(Identity): bool` (like
`skins`).

- **Declaration:** `id` is the client command's name with a project prefix
  (`[a-z][a-z0-9_.-]*` with a dot, at most 100 characters), `label` 1–80 and
  `tooltip` 1–200 characters of plain text, translated like other labels;
  `icon` [icon classes](icons.md), required by the
  [icon choice](icons.md#icon-choice) rule (fallback `bi bi-lightning`); `emphasized` (default
  `true`) the primary tone; `visible` is evaluated on the server for every
  page and never sent; `attention` names a view that declares
  [attention](#menu-attention), whose live count the entry shows as well (the
  same subscription, no second count). At most three unique commands;
  anything else throws `InvalidArgumentException` at definition time.
- **Browser:** only `id`, the translated `label` and `tooltip`, `icon`,
  `emphasized` and, when the actor is offered that view, `attention` reach
  the page (`menuCommands`). The entry shows once a module has registered
  `id` with `placement: "menu"`; without one (a failed module) there is no
  dead button. A run gets `{app, view}`, changes neither the address nor the
  open view, and a rejection shows the error dialog. Anything it changes on
  the server is an ordinary action call checked there: hiding the entry is
  not access control.
- In the full menu, commands follow the left-hand navigation entries and
  precede the spacer. In the collapsed menu, each command appears right
  after `Menü`, before the open view's siblings. It never goes
  into `Menü`. The navigation keeps priority: where the full menu fits only
  with the command's icon, the entry shows its icon (and count) only and the
  menu stays full; it collapses into `Menü` only when even that does not
  fit. Collapsed, the label yields first and the open view's siblings
  only when they do not fit beside the icon; a phone has no siblings, so its
  entry loses the label only where even `Menü` and the label do not fit
  (about 320 px with a count). An icon-only entry is at least
  44 px wide; its hidden label still names it and the tooltip (or the label)
  shows on hover. The command entries are inserted in place once a module
  registers them, so a menu opened during start-up stays open.
- **Emphasis:** `emphasized` draws a filled pill in the primary colour
  darkened to 72 % with white, bold text inside the full-height row button,
  so shape and weight mark it besides colour and the text keeps at least
  4.5:1 in every factory theme and skin (Suite's own dark primary with its
  contrast colour stays below 3:1). Hover and press darken it further;
  keyboard focus has the row's outline. `emphasized: false` is an entry like
  the views'. A count badge sits inside the pill with a white ring.
  The icon, label and optional count are centred on the button/pill itself,
  also without a count and in the icon-only form. Their content must not
  acquire an inline baseline's empty space below it.
- **Keyboard and names:** the entry is a `menuitem` in the row's arrow-key
  order (after `Menü` or the last entry); its name is the label, or
  `Munkaasztal, 3 függőben` with a count. 61ade has no general keyboard
  shortcuts, so a command has none.
- **Popups above windows:** the row's own popups (the main menu, the
  `Beállítások` controls) open above windows, so a
  [long-lived window](toolkit.md#long-lived-windows) never hides them; a
  modal window keeps blocking the row as before.

Without `menuCommands` the menu is unchanged. Limits: no submenus, toggle
state or disabled state of a command; the count comes from a declared view's
attention only.

<a id="dhtmlx-megjelenítés-és-csomagolás"></a>

## DHTMLX rendering and packaging

`AdminShell` owns Layout/Toolbar/Menu/Window/Form lifecycle, login validation
and keyboard submission. Errors use the framework's DHTMLX dialogs. Framework
CSS handles full-window sizing and documented Suite theme variables.
Below 768 px workspace width, menu branches and logout move under native
`Menü`; widening restores the top menu. The row is fitted in the menu's own
font from its first render, so where the full menu fits it never shows `Menü`
for a frame after sign-in ([FB-0290](feedback.md#fb-0290)). Consumers write no shell markup; their
own browser code, if any, is an [application module](#application-modules)
that receives the toolkit API ([ADR-0005](decisions/0005-toolkit.md)).

Historical initial verification: PHP 8.4.26, Node 18.19.1, npm 9.2.0,
TypeScript 5.9.3, esbuild 0.25.12, Suite Standard 9.3.12, Playwright 1.58.2.
Current system runner guidance is in [development](development.md).
Lockfiles pin application dependencies, including Bootstrap Icons 1.13.2
([icons](icons.md)). The legacy Suite icon fonts are checked against
SHA-256 in `tools/vendor-assets.json` and cached in `tmp/dhx-icons`. The first
build needs internet; hash mismatch fails the build. Fonts are embedded, with
no browser CDN requests.

```bash
npm ci --cache tmp/npm-cache
npm run typecheck
npm run build
```

Consumers prepare assets using the package's
`61ade-assets <public-assets-directory>` command. The package owns this utility;
consumers need no asset assembler. `assets/admin.js` and `assets/admin.css`
are required beside the PHP entrypoint.

`0.1.0` is a local development identifier, not a published release. This
application definition replaces the rejected initial shell API:
`brand/headline/description/loginHint` and navigation closures were removed.
The earlier UI is not a supported alternative. License and final packaging remain open.

<a id="önálló-keretdemó-és-ellenőrzés"></a>

## Independent framework demo and verification

`examples/demo-app` is its own Composer consumer with synthetic SQLite data.
It supplies the [feature demo and starter admin](demos.md) at `/` and `/admin/`,
without importing application source/configuration/data.

```bash
# Use installed Composer/PHP 8.4+ when available:
(cd examples/demo-app && composer install)
npm run demo:assets
php8.4 tests/shell/contracts.php
npm run test:browser -- --project=shell tests/shell/browser.spec.cjs
```

Open https://demo.61ade.com/ or https://demo.61ade.com/admin/.
Synthetic login: `demo@example.test` / `61ade-demo`; more accounts are in
[demos](demos.md). `BLADE_PHP` may select a PHP 8.4+ wrapper loading PDO SQLite.
Use existing web-instance setup only when required, as documented in demos.

The former localhost launcher `tools/serve-demo.sh` was removed
([FB-0052](feedback.md#fb-0052)); the demos run only on the managed URL. With
user admin enabled, the login label is
`E-mail`. Synthetic login is demo-only.

`contracts.php` checks SQL identity mapping, identifier validation, disabled
accounts, password exclusion, menu permissions, empty branches, duplicate IDs
and disabled modules. Browser tests exercise actual DHTMLX controls, Enter,
invalid credentials, viewer access, logout and phone size. Artifacts use
`tmp/playwright-results`. Historical 2026-10-16 results: PHP contracts/lint,
typecheck/build and all four initial Chromium tests passed.

<a id="biztonsági-és-fejlesztési-határ"></a>

## Security and development boundary

Sessions use strict IDs, HttpOnly and HTTPS Secure cookies with SameSite=Lax
(optionally [`Strict`](authentication.md#cookie-samesite)), ID rotation on
login/logout, CSRF on both POSTs and a 30-minute idle timeout. An optional
[client-address binding](authentication.md#client-address-binding) ends a
signed-in session used from another address.
Five failed logins/IP/60 seconds return 429 through a private file-locked
shared limiter. Password/session data never enter menus/logs. The document
root must be only the consumer public directory.

<a id="ended-session"></a>

### Ended session

For an authenticated page in a login-only application, when the session ends
while it is open (idle timeout, sign-out in
another tab, a removed session), the shell signs the page out on the first
signal ([FB-0086](feedback.md#fb-0086)): any 401 of the JSON channel
(`server.call`/`request`, the uploader, a menu click that loads a view) and the
[live channel's end](workspaces.md#live-channel) (4401 before `ready`,
`__ticket` or `__watch` 401/403). Without open input it reloads the page,
which shows the sign-in page with the address kept, and after sign-in the
same view opens. Over open input (the same `ViewInstance.editing()` ([views](toolkit.md#views))
check that blocks the live channel's reload: a record or bulk form, cell or
card editor, changed singleton form, unsaved diagram, open calendar event
form, open file rename or new-folder form, unsaved text file) it asks first with the
warning modal "A munkamenet lejárt": **Bejelentkezés** reloads, **Mégse**
(the initial focus) keeps the page so the input can be copied out, and the
next 401 asks again. The caller still receives its 401 `ServerFailure` and
shows its own error. A second automatic reload within 60 s (`sessionStorage`
`blade-signed-out`; without storage it always asks) also asks instead of
reloading, so a page that comes back signed in but still gets 401 never
loops. A visible polling tab keeps its session alive
([security model](security-model.md)), so there the signal usually comes
from the WebSocket channel, a hidden tab or another tab's sign-out.
`workspace.spec.cjs` covers the menu click, the open form (Cancel and sign-in)
and the refused live ticket.

For [public access](authentication.md#public-access), an ended guest session
normally reloads into the public UI. If input or the reload-loop guard requires
confirmation, the same modal offers **Újratöltés** with a guest-session message,
not the member's Sign in instruction. Cancel retains the input. No authentication
is requested unless the visitor already opened sign-in intentionally. Generic
public POST errors are reported without switching into sign-in. Guest CSRF and
authorization checks remain in force; no failed action is replayed automatically.

Runtime and cookie path are application settings.

Feature Registry, SQL CRUD, object/field ACL and audit have since been added.
Complete M1/M2/M4, Symfony hosting, multiple organizations and PHP 8.5 remain
open. Future consumer FPM qualification is separate; this project has no
production environment. Menu visibility never replaces backend endpoint policy.

<a id="frame-sources"></a>

### Frame sources

The signed-in shell's CSP has no `frame-src` by default, so frames fall
back to `default-src 'self'`: the shell can show only its own origin (the
toolkit's [`SandboxFrame`](toolkit.md#sandbox-protocol) included). A
consumer that must show another site of its own in a frame, for example a
preview of a site served on a sibling host, declares the origins:

```php
new ApplicationDefinition(..., frameSources: ['https://*.example.com']);
```

or `"frame_sources": ["https://*.example.com"]` under `application` in
JSON. Each entry is an HTTPS origin, `https://host[:port]` or
`https://*.domain[:port]` (a domain of at least two labels, lower case, no
path); entries are unique. The page then sends
`frame-src 'self' <sources>`; everything else in the CSP is unchanged, and
`frame-ancestors 'none'` still forbids framing the shell itself. The framed
site decides on its side with its own `frame-ancestors` (a site that sends
none, or `X-Frame-Options` without a CSP, may still refuse). The frame's
`sandbox` attribute stays the consumer's choice. `ApplicationDefinition`
rejects anything else; `frameSource()` returns the directive's value (''
when none is declared).

<a id="image-and-connect-sources"></a>

### Image and connect sources

For a signed-in [project module](toolkit.md#module-loading) that displays
map tiles and calls a geocoder, declare the two origins separately.

```php
new ApplicationDefinition(
    $title, $identities, $menu, $runtime,
    imageSources: ['https://tiles.example.org'],
    connectSources: ['https://geocode.example.org'],
);
```

The equivalent [JSON configuration](configuration.md) goes under `application`.

```json
{
    "application": {
        "title": "Map",
        "runtime": "runtime",
        "image_sources": ["https://tiles.example.org"],
        "connect_sources": ["https://geocode.example.org"]
    }
}
```

| Option | Effect on the authenticated document's Content-Security-Policy |
| --- | --- |
| `imageSources` | Appends origins to `img-src 'self' data: blob:` for images such as `<img src="https://tiles.example.org/1/0/0.png">`. |
| `connectSources` | Appends origins to `connect-src 'self'` after any live WebSocket origin. For `fetch("https://geocode.example.org/search?q=x")`, the API must also allow the application origin through [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS). |

Each list follows the [frame source](#frame-sources) rules. Use unique
lowercase HTTPS origins with at least two host labels, an optional leading
`*.` and an optional port, such as `https://*.example.org:8443`. A path
(even `/`), query, fragment, duplicate or non-string entry raises
`InvalidArgumentException`. An origin can appear in both lists if the
module needs both uses. The permission covers the whole signed-in page.

Omitted or empty lists leave the header byte for byte unchanged. These
options leave guest and sign-in pages, other directives and the
[`SandboxFrame` policy](toolkit.md#sandbox-protocol) unchanged. Check the
document response after sign-in and verify both requests in the browser.
See the [demo check and its delivery limitation](feedback.md#fb-0306).

<a id="trusted-proxies"></a>

### Trusted proxies

`HttpEntrypoint::run($definition, $trustProxy)` decides whose
`X-BLADE-Client-IP` and `X-BLADE-HTTPS` replace the connection's
`REMOTE_ADDR` and `HTTPS`. The rewrite happens before the application
definition exists, so this is an entrypoint argument, not an
`ApplicationDefinition` or JSON key.

| `$trustProxy` | Trusted connections |
| --- | --- |
| `false` (default) | none: the headers are ignored |
| `true` | exactly `127.0.0.1` and `::1`, the former loopback opt-in, unchanged |
| `['192.0.2.0/24', '2001:db8::/32']` | connections from an address in a listed network |

From a trusted connection, a valid `X-BLADE-Client-IP` becomes `REMOTE_ADDR`
and `HTTPS` becomes `on` exactly when `X-BLADE-HTTPS` is `on`, otherwise
`off`. A missing or invalid address changes nothing. Other connections'
headers are ignored. The earlier named argument `trustLocalProxy: true`
remains an alias of `true`; combining it with a `$trustProxy` value fails.

```php
Blade\Infrastructure\HttpEntrypoint::run(static fn() => require '../application.php', ['192.0.2.10/32']);
```

Networks are `address/prefix` strings: a valid IPv4 address without leading
zeros or any valid IPv6 notation without a zone, a prefix of 1–32 or 1–128
without leading zeros, and all host bits zero (`192.0.2.0/24`, not
`192.0.2.1/24`). A single proxy is `/32` or `/128`. `/0` is refused because
it would let every client choose its address; halves such as `0.0.0.0/1` and
`128.0.0.0/1` are just as unsafe, so list only the proxies' own addresses or
networks. IPv4 networks match IPv4 connections and IPv6 networks
IPv6 ones; an IPv4-mapped connection (`::ffff:192.0.2.10`) needs an entry such
as `::ffff:192.0.2.0/120`. An empty list trusts nothing. Anything else (not a
list, a non-string or invalid entry) fails closed: no header is used, the
application does not start, and the request gets the same 503 page as a
configuration error, with `61ade unavailable: InvalidArgumentException` in the
PHP error log.

The proxy must set both headers from its own connection facts on every request
and never pass on client-sent values. Listing a network that also contains
ordinary clients, or a proxy that forwards client headers, lets those clients
choose their address and scheme. They can then spread password attempts
across invented addresses, which defeats the per-address sign-in limit above
(`PasswordAttempts`). They can also present another client's address to pass
the [client-address binding](authentication.md#client-address-binding), and
turn off the cookies' Secure attribute with `X-BLADE-HTTPS: off`.

<a id="megjelenési-mód"></a>

## Appearance mode

<a id="61ade-character"></a>

The right-hand DHTMLX Toolbar selector offers 61ade's own pair, Blade
(`blade`) and Blade Night (`blade-night`), and the Suite themes `Világos`
(`light`) and `Éjjeli` (`dark`). Without a saved valid choice, Blade is used;
existing valid choices persist, a removed one (such as the former `skyblue`)
falls back to Blade. A signed-in user's choice follows the account
([user preferences](user-preferences-plan.md)) and is applied before the layout
exists; `blade-theme` in localStorage is its mirror for the sign-in page. It is
a presentation preference, not authorization data.

These are two inheritance families: Blade (`blade`/`blade-night`) and Generic
(`light`/`dark`). Generic is a family name, not another `setTheme` or
`Skin.base` identifier. Project appearances must extend one of these families;
see the [skinning contract and consistency assessment](skinning.md).

Blade is the DHTMLX theme `blade`, defined through the documented
[custom-theme API](https://docs.dhtmlx.com/suite/themes/custom_theme/) and
DHTMLX CSS variables (`themes/blade.css`, glossy chrome in
`themes/blade-chrome.css`); Blade Night runs on Suite's `dark`, so every dark
rule applies. `data-blade-theme` on `<html>` names the chosen factory theme
(`blade`, `blade-night`, `light`, `dark`); `data-dhx-theme` is the applied
Suite theme (`blade`, `dark`, `light`). Suite controls remain native; `setTheme`
applies to the document root and all controls. `browser.spec.cjs` checks the
default, actual toolbar color, switching and reload persistence.

In Blade and Blade Night, a collapsed Layout column keeps its original strip
width and carries the glossy header over its full height. The vertical title
stays inside that header below the expand icon; the entire strip remains the
native mouse/keyboard toggle. Expanded and horizontally collapsed headers keep
their Suite geometry ([FB-0134](feedback.md#fb-0134)) at the
[shared header-row height](toolkit.md#page-command-bars).

The menu row (or the location bar joined to it) has one rule and a soft
shadow below it. Every header row right under it (a command row, a tab row,
a panel header or an [inner region header](toolkit.md#pagelayout-inner-header))
stacks above that shadow alike, so only the single rule separates them in
every theme; content without a header row shows the shadow
([FB-0290](feedback.md#fb-0290)).

<a id="workspace-canvas"></a>

Panels float on the workspace canvas (`--blade-canvas`) in every theme. A
view's root arrangement, a list workspace's space Layout or a root
`PageLayout`, paints nothing between its panels, so the gaps show the canvas.
This holds through the framework's full-size frame cells around it: the
[desktop-only](#desktop-only-views) wrapper and the narrow/wide frame of a
`PageLayout` with `narrow` or a maximizable region. A Layout inside a panel,
a `PageLayout` nested in a region included, keeps Suite's surfaces
(`--dhx-background-secondary` between its panels) ([FB-0295](feedback.md#fb-0295)).

Cards and tiles of the list views stay in place under the pointer in every
theme: no transform, size or border-width change. The edge lights up (border
colour, an outer ring and `--blade-lift-shadow`, drawn outside the layout)
and one light sweep crosses the card on an overlay above its content; the
cursor and the focused card keep their own rings. The edge colour is
`--blade-card-hover-edge` (the theme's `--blade-hover-ring` in Blade and
Blade Night); reduced motion turns the sweep off ([FB-0189](feedback.md#fb-0189)).
A child skin of the Blade family recolours this character through the
[public Blade palette](#blade-palette).

The grid's cursor row and the selected row of every tree look the same in a
skin: the selection tint (`--blade-select-tint`), a thin blue frame, a
straight 3 px gradient bar (`--blade-gradient-vertical`) on the left edge and
one light sweep (off under reduced motion); the slanted tile stays the mark of
marked rows ([FB-0193](feedback.md#fb-0193)).

<a id="theme-motion"></a>

**Theme motion** ([FB-0187](feedback.md#fb-0187)): in Blade and Blade Night,
opening and closing a layout region eases to its new size in 200 ms instead
of jumping: [Accordion](toolkit.md#accordion) sections (also a `PageLayout`
`accordion` branch), `collapsable` Layout cells of `PageLayout`, list
workspaces and tree navigation (header click, keys, `collapse`/`expand`, the
list's form panel), [accordion form sections](workspaces.md#form-accordion),
and the folders of every Suite Tree (`RecordTree`, tree navigation, the key
browser, the file manager; a click, the keys, children loaded on opening).
A closing accordion section keeps showing its content while it shrinks; a
collapsing Layout cell shrinks with its header only (Suite leaves a collapsed
cell's content out); a tree folder's children slide out from under its row
and back under it, with their lines and stripes, while the folder's connector
and the rows below follow ([FB-0193](feedback.md#fb-0193)). Several folders changing at once (`expandAll`, revealing
a node's ancestors) change without motion. Only the size moves: state, events, `aria-expanded`
and focus change at once, and a second toggle during the motion continues
from the current size.

- The theme switches it on with `--blade-motion-duration` (`200ms` on
  `[data-blade-theme|="blade"]`); `light`, `dark` and skins on those bases
  have none. A skin on a Blade base may set its own value (`0s` turns it
  off, at most `1000ms`); a skin on `light` or `dark` may set one to opt in.
- `prefers-reduced-motion: reduce` sets it to `0s` and also stops Blade's
  decorative header corners and sheen.
- Trees: `treeMotion` eases only the folder's children list (inline
  `!important` height, rows at the bottom, `data-blade-sliding`); Suite
  removes a closed folder's children at once, so an inert, `aria-hidden` copy
  of them (`.blade-tree-ghost`) slides back under the row and is removed. The
  slide starts in the microtask of Suite's redraw, before that frame is
  painted; children loaded on opening continue the slide to their height
  (`treeChildrenMotion`, used by `TreeAdapter`). A tree's stripes are
  recomputed once the slide has settled and crossfade.
- Implementation: `Motion.ts` (`resizeMotion`, `collapseMotion`) pins the
  moving regions with inline `!important` sizes, measures them after the
  change has painted, eases from the old to the new size and releases the
  pins (Suite's own inline sizes stay). Region content reflows during the
  motion like during a resizer drag; a pinned region clips (`overflow:
  clip`), so a field focused while it grows leaves no scroll offset.
  `finishMotion(element)` ends the motions inside an element at once; a
  fitted window (`fitWindow`, also after validation) calls it before it
  measures its form. A motion starting inside a running one (a folder
  opened in a growing folder) ends the enclosing one first.
- Not animated: tabs, windows, popups, panel-mode form sections (their
  window refits to the new height at once) and expanded grid rows.

<a id="application-skins"></a>

### Application skins (optional)

An application may give selected identities (members or its public account) its own appearance (skin)
instead of the factory themes ([FB-0072](feedback.md#fb-0072)). A skin refines
a factory base theme (`blade`, `blade-night`, `light` or `dark`): the shell applies the base
with `setTheme` and marks the root with `data-blade-skin="<id>"`; the
application's stylesheet overrides documented Suite `--dhx-*` variables on that
selector ([custom-theme API](https://docs.dhtmlx.com/suite/themes/custom_theme/)).
Everything keyed to the base keeps working unchanged: the Suite dark variables,
the framework's dark and Blade rules, and the calendar's dark Scheduler skin.
A skin only states what differs. A project-named skin must extend the Blade
or Generic family, not replace the theme or copy its complete stylesheet.
Controls stay native; 61ade ships no application CSS. Use the
[61ade-skinning workflow](../.agents/skills/61ade-skinning/SKILL.md).

```php
use Blade\Shell\{ApplicationDefinition, Identity, Skin};

$brand = new Skin('brand', 'Márka', 'skins/brand.css', base: 'light'); // Generic light
$night = new Skin('brand-night', 'Márka éjjel', 'skins/night.css', base: 'dark');
return new ApplicationDefinition(
    // ...
    skins: static fn(Identity $actor): array => $actor->attributes['editor'] ? [$brand, $night] : [],
);
```

```css
/* skins/brand.css — only what differs from the base; Blade lists more variables. */
[data-blade-skin="brand"] {
  --dhx-h-primary: 210; --dhx-s-primary: 16%; --dhx-l-primary: 36%;
  --dhx-background-secondary: #e4e7eb;
  --dhx-s-toolbar-background: #e4e7eb;
  --dhx-s-grid-header-background: #cbd2d9;
}
```

- `Skin(id, label, stylesheet, base = 'light')`: `id` is lowercase,
  1–40 characters matching `[a-z][a-z0-9-]*`, and must not be a factory theme (`blade`, `blade-night`,
  `light`, `dark`, `contrast-light`, `contrast-dark`); `label` is localized like other
  texts; `stylesheet` is a `.css` path relative to the page, checked like
  `assets`, with an optional `?v=…` cache key; without one the shell appends the
  stylesheet file's [cache key](toolkit.md#cache-keys). Same-origin paths only, so CSP
  `style-src 'self' 'unsafe-inline'` holds. `base` is `light`, `dark`, `blade` or `blade-night`;
  choose it explicitly for a project variant. A light/dark pair uses the same family.
- Skin stylesheets load after the framework CSS, so a `[data-blade-skin]`
  variable wins over the same base variable at equal specificity. All offered
  stylesheets load together, so scope each variant's differences to its exact
  skin ID. Use documented `--dhx-*` variables and explicitly documented 61ade
  customization properties, such as [motion duration](#theme-motion), the
  [card hover edge](#61ade-character) and, for a skin on `blade` or
  `blade-night`, the [public Blade palette](#blade-palette). Other `--blade-*`
  implementation tokens, the Blade palette under a `light` or `dark` base, and
  selectors on framework or Suite classes are not a supported contract.
  Suite colour/radius overrides do not restyle every character-layer surface;
  see [customization limits](skinning.md#customization-limits).
- The closure runs on the server for the effective identity: an authenticated
  member or the dedicated public account. Login-only applications load no
  skins on sign-in, confirmation or password-change pages. Public applications
  keep the public actor's skin behind every sign-in step; member skins apply
  only after sign-in. Its result goes into the bootstrap `skins` list (id,
  label and base), and the shell links the stylesheets. No closure or an empty
  list: unchanged factory behavior.
- With skins the factory themes are not offered. One skin is applied with
  `setTheme` and the theme selector is hidden; several skins fill the selector
  with only those skins.
- The choice among several skins follows the account (entry `@skin`) with
  `blade-skin` in localStorage as its mirror; an unknown value falls back to the first skin. `blade-theme` is never written
  while skins apply, so a user who loses the skins (for example after a role
  change) gets the previous factory theme back, and the sign-in page keeps it.
- Presentation only: a skin grants or limits nothing. Endpoint policy, ACL and
  menu policy stay the access control.
- New framework rules use `data-dhx-theme` for Suite light/dark behavior and
  `data-blade-theme` for Blade-family character, never a child skin ID, so they
  reach every skin built on that base. The shell owns all theme markers;
  project code reads them and never calls `setTheme` or writes them.

<a id="blade-palette"></a>

#### Public Blade palette

A skin on `blade` or `blade-night` may override the 30 palette properties
below ([FB-0249](feedback.md#fb-0249)). Both palette blocks of
`themes/blade.css` define all of them; 61ade keeps these names stable. Set
them under the skin's exact `[data-blade-skin="<id>"]` selector: skin
stylesheets load after `blade.css` at equal specificity, so the later value
wins. Override only what differs; an unset property keeps the base's value.
They are a Blade-family contract. Generic (`light`/`dark`) rules do not
consume all of them, so a Generic child does not get them as public API.
Other `--blade-*` tokens stay internal.

| Property | What it paints |
| --- | --- |
| `--blade-chrome` | Glossy gradient of the navigation row, location bar, menu bar, toolbars, panel and window headers, grid header and footer cells, tab rows, non-collapsible form-section legends, selects and the calendar header |
| `--blade-highlight` | 1 px inner top highlight on chrome surfaces and the inner edge of menus |
| `--blade-emboss` | Text shadow of chrome titles, grid headers, closed tabs, glossy buttons, the location bar place and the calendar's current view |
| `--blade-hover` | Hover and keyboard-focus gradient of menu and toolbar buttons, glossy buttons and calendar buttons |
| `--blade-hover-ring` | 1 px inset ring with that hover; also the pressed toolbar button's hover ring and the default of `--blade-card-hover-edge` |
| `--blade-button` | Gradient of flat primary and secondary buttons |
| `--blade-button-text` | Text colour of those buttons and of the calendar's current view |
| `--blade-bevel` | Bevel shadow of those buttons |
| `--blade-pressed` | Gradient of a pressed button and the calendar's current view |
| `--blade-pressed-bevel` | Bevel shadow of that pressed state |
| `--blade-input` | Background of input fields (not grid filters or the search bar) |
| `--blade-row-alternate` | Alternate grid rows and Tree stripes |
| `--blade-canvas-top` | Top colour stop of the default `--blade-canvas` and `--blade-tab` |
| `--blade-canvas` | Background of the workspace and the session bar; it shows between the panels of a view's root arrangement ([workspace canvas](#workspace-canvas)) |
| `--blade-panel-border` | Panel borders, the rule under panel headers, the navigation and location rows and the tab row |
| `--blade-panel-shadow` | Shadow of workspace panels |
| `--blade-lift-shadow` | Lift shadow of hovered cards, tiles and grid rows |
| `--blade-card-hover-edge` | Edge colour of a hovered card or tile ([61ade character](#61ade-character)) |
| `--blade-select-tint` | Tint of the grid's cursor row and the selected Tree row |
| `--blade-mark-tint` | Background of marked grid rows, cards and tiles |
| `--blade-corner-color` | The breathing corner brackets of workspace panel headers |
| `--blade-rule` | Reserved: no current framework rule paints with it |
| `--blade-tab` | Reserved: no current framework rule paints with it |
| `--blade-tab-rule` | Reserved: no current framework rule paints with it |
| `--blade-tab-glow` | Reserved: no current framework rule paints with it |
| `--blade-pill` | Gradient of a hovered or focused popup-menu item |
| `--blade-pill-ring` | Inset ring of that item |
| `--blade-pill-glow` | Outer glow of that item |
| `--blade-sheen` | The light sweep that now and then crosses workspace panel headers |
| `--blade-window-shadow` | Shadow and outer ring of windows |

A property defined from another, such as `--blade-canvas` from
`--blade-canvas-top`, follows an override of the source when the skin leaves
the derived one unset. Overriding a reserved property has no visible effect
until a framework rule uses it for the named role. The palette recolours the
chrome only: typography, geometry, motion and the shared cyan/blue accents
(`--blade-gradient`, the selection frame) are not part of it; see
[customization limits](skinning.md#customization-limits).

<a id="panel-header-tokens"></a>

**Panel header and tab row** ([FB-0250](feedback.md#fb-0250)). Two
properties are public in both families, for a skin on any base:

| Property | Default | What it paints |
| --- | --- | --- |
| `--blade-panel-header` | Blade, Blade Night: `var(--blade-chrome)`; light, dark: `var(--dhx-background-primary)` | The header band of a framed Layout cell (`.dhx_layout-cell-header`), a `PageLayout` region's header included |
| `--blade-tab-row` | the same as `--blade-panel-header` | The row behind the tabs of `Tabs` and of a `tabs` region |

Override them under the skin's selector instead of painting Suite classes.
The Blade chrome keeps its highlight on the strip. The open tab and its
adjoining command row use the flat panel colour, `--dhx-background-primary`.
See [first-row headings](toolkit.md#tab-panel-surface). Limits: a frameless
`inner` region header does not use `--blade-panel-header`; in the Generic
family closed tabs keep `--dhx-background-secondary`, so `--blade-tab-row`
recolours only the space behind them, while in Blade it recolours the
whole row.

**Panel gaps.** No separate token paints them: between the panels of a view's
root arrangement, a list workspace or a root `PageLayout`, both families show
the [workspace canvas](#workspace-canvas) ([FB-0295](feedback.md#fb-0295)). A
Blade-family child recolours it with `--blade-canvas` (or its source
`--blade-canvas-top`). Do not repaint `--dhx-background-secondary` for the
gaps: it also paints inputs, lists and empty grids. Gaps between panels
nested inside a panel keep `--dhx-background-secondary`.

```css
/* skins/ember.css: a Blade Night child (base: 'blade-night'). */
[data-blade-skin="ember"] {
  --dhx-h-primary: 18; --dhx-s-primary: 80%; --dhx-l-primary: 56%;
  --blade-chrome: linear-gradient(to bottom, #4a2a1c 0%, #3a2016 46%, #2f1a12 50%, #3a2117 100%);
  --blade-button: linear-gradient(to bottom, #7a3a1e 0%, #66301a 45%, #552814 50%, #6c341c 100%);
  --blade-corner-color: #ff8a3d;
}
```

The feature demo grants the synthetic neutral `demo-slate` skin (light base) to
`skin@example.test`, `demo-slate` plus `demo-ink` (dark base) to
`skins@example.test`, and `demo-ember` (Blade Night base with Blade palette
overrides) to `bladeskin@example.test`; other accounts keep the factory
themes. `skins.spec.cjs` checks these cases including the dark base, the
Blade palette override on the navigation row with the `blade-night`/`dark`
markers kept, the unskinned user, the sign-in page and that `blade-theme`
stays untouched.

Workspace switching detaches/disposes the previous DHTMLX layout, waits for
redraw and attaches the new view. Only the latest rapid switch mounts.
`workspace.spec.cjs` checks repeated switching.

<a id="sign-in-branding"></a>

### Sign-in customization: logo, stylesheets, content and modules (optional)

Owner decision of 2026-10-30: the sign-in pages (sign-in, e-mail
confirmation, password change) must be customizable and extensible
([FB-0087](feedback.md#fb-0087)). Three layers, each optional, none touching
the sign-in form or its flows:

1. **Look, declarative:** a [logo](#sign-in-logo) (by default the 61ade
   [product logo](brand.md)) and `signInStylesheets`, styled through the
   [supported CSS hooks](#sign-in-css-hooks).
2. **Content, declarative:** a [notice and links](#sign-in-content) below the form.
3. **Extension:** [sign-in modules](#sign-in-modules), project ES modules with a
   restricted API and two slots in the window.

The forced password-change window shows its instruction as a plain paragraph
in its own row above the form ([FB-0265](feedback.md#fb-0265)). It uses the
notice typography, wraps at narrow widths and is neither a field nor a tab stop.

```php
use Blade\Shell\{ApplicationDefinition, Logo, SignIn, SignInLink};

return new ApplicationDefinition(
    // ...
    logo: new Logo('branding/logo.svg', darkImage: 'branding/logo-dark.svg', label: 'Példa admin', placement: 'window'),
    signInStylesheets: ['branding/sign-in.css'],
    signIn: new SignIn('Csak munkatársaknak.', [new SignInLink('Impresszum', '/impressum/'), new SignInLink('Súgó', 'https://help.example.test/')]),
    signInModules: ['branding/sign-in.js'],
);
```

```json
{"application": {"title": "…", "runtime": "…",
  "logo": {"image": "branding/logo.svg", "dark_image": "branding/logo-dark.svg", "label": "Példa admin", "placement": "window"},
  "sign_in_stylesheets": ["branding/sign-in.css"],
  "sign_in": {"notice": "Csak munkatársaknak.", "links": [{"label": "Impresszum", "href": "/impressum/"}]},
  "sign_in_modules": ["branding/sign-in.js"]}}
```

<a id="sign-in-logo"></a>

#### Application logo and sign-in stylesheets

- **Default and opt-out ([FB-0088](feedback.md#fb-0088)):** an application
  without `logo` shows the 61ade product logo ([brand](brand.md)) with
  placement `window`: inline SVG bundled in `admin.js` (no file to deploy),
  both variants in the page with gradient ids unique per copy, accessible name
  `blade` (the visible wordmark; "61ade" would be read as a number), every
  part addressable by class (the [trademark screen](brand.md#splash) uses
  them, whatever the application's `logo`). `new Logo(placement:
  'both')` (JSON `"logo": {"placement": "both"}`) keeps the product logo with
  another placement, `new Logo(label: …)` with another accessible text;
  `Logo::none()` (JSON `"logo": false`) shows no logo anywhere. A declared
  `image` replaces it. Do not restyle the product logo per application; an own
  brand is an own `Logo`.
- **`Logo(image = null, darkImage = null, label = null, placement = 'window')`:**
  `image` and `darkImage` are browser paths checked like `stylesheets`
  (relative to the page or root-absolute, same-origin, `[A-Za-z0-9_-]`
  segments, an optional own `?…` key) with the extension `.svg`, `.png` or
  `.webp`; without an own key each gets its file's
  [cache key](toolkit.md#cache-keys). Anything else fails at definition time
  (`Invalid 61ade logo image`); `darkImage` needs `image`. `label` is the
  accessible text, localized like other texts; it defaults to the application
  `title` (`blade` for the product logo), and a blank one is refused. Same-origin images keep the CSP `img-src 'self' data: blob:`.
- **Application shell:** the last cell of the menu row, after the tenant,
  language and theme selectors on desktop and after the controls hamburger on a
  phone. With public access, Sign in precedes the logo on desktop; on phones the
  public shell hides the logo while offering Sign in ([public access](authentication.md#public-access)).
  It is 24 px high and at most 160 px wide. It is not a menu item and the menu never
  yields to it: the menu, `Menü` and its
  [sibling items](#kompakt-ablakfejléc-és-teljes-mobilmenü) fit exactly as
  without a logo, and the logo shows only when its rendered width fits in the
  room they, the selectors and the [guide](workspaces.md#view-guide) button
  leave by the same measurement. Collapsed controls can leave room for the
  logo on a phone too.
  In compact mode the measurement counts only `Menü`, any visible siblings and
  the selectors: logout is inside `Menü` and reserves no extra width. There is
  no phone breakpoint that hides the logo; with one skin and no language
  selector it fits at 320 px ([FB-0092](feedback.md#fb-0092)). Widening brings
  it back. The width is measured again when an image loads and after a theme
  switch.
- **Signed out, `placement`:** `window` (default) centres it above the form in
  the window (48 px high, at most the window width); `top` puts it at the end
  of the top row as in the shell (no menu there, so it only yields to the
  selectors); `both` shows both. `window` is the default because the window is
  the page's one focus (the modal dims the row behind it) and a window logo
  never competes with the selectors for room on a phone. Anything else fails
  (`Invalid 61ade logo placement`).
- **Themes:** the product logo always switches; with `darkImage`, the light image shows under Blade, light and
  light-based [skins](#application-skins), the dark image under Blade Night, dark and
  dark-based skins (the applied base, `data-dhx-theme="dark"`). A theme switch
  repaints at once through CSS. Without `darkImage` the light image shows in
  every theme.
- **Accessibility:** each copy is one element; the images inside have an empty
  `alt`, so the hidden theme variant is never announced. The named copy has
  `role="img"` and the label as its accessible name; with `both`, the window's
  copy is named and the top row's has `aria-hidden="true"`, so every page
  announces the logo once.
- **Sign-in stylesheets:** `signInStylesheets` (`.css`, same path rules and
  keys) are linked only on the sign-in, e-mail confirmation and
  password-change pages, after `admin.css` (login-only pages load no skins). The
  signed-in shell links `stylesheets` instead and never the sign-in ones; the
  login-only sign-in pages never link `stylesheets` or import `modules`.
  With public access, those assets remain active for the guest background while
  the sign-in window additionally loads its own assets.
- **Bootstrap:** `logo` = `{image?, dark?, label, placement}` (keyed URLs; no
  `image`: the product logo) on every page, absent only with `Logo::none()`;
  `signIn` and `signInModules` (below) while sign-in is requested, absent
  when not declared.

<a id="sign-in-content"></a>

#### Notice and links

`SignIn(notice = null, links = [])` (JSON `application.sign_in`
`{notice, links: [{label, href}]}`) adds a box below the form of all three
windows: the notice as plain text (line breaks kept), then the links as a
labelled list (`nav` named `Hivatkozások`) of ordinary `<a>` elements in the
Suite primary colour, reachable with Tab and opened with Enter, with a
visible focus ring in every theme. The box is its own row below the form's
actions (Suite Standard has no Form `container`); the window grows to hold it,
so the box ends at the window's bottom edge with its own 16 px padding.

- `notice` and each link `label` are catalogue keys translated on the server
  (`Translator::text`) and escaped in the browser; no HTML. A blank notice or
  label, a notice over 500 characters, a label over 80 characters or more
  than six links fails at definition time.
- `href` is a same-origin path (page-relative such as `help/` or
  `../privacy.html`, with `../` only as a prefix, or root-absolute such as
  `/impressum/`, with an optional query and fragment) or an `https://` URL.
  Other schemes (`http:`, `javascript:`, `mailto:`, `data:`), `//host`, `.` or
  `..` segments inside the path, spaces and quotes fail. Links open in the
  same tab.
- The box is not shown on signed-in pages; the shell's own pages stay as they
  are.

#### Header close destination

`SignIn(closeHref: '/public/')` (JSON
`application.sign_in.close_href`) gives the first-step password window and
OAuth-only provider chooser their native header X. Activating it navigates
in the same tab to that trusted application destination; it does not leave
an empty shell behind. Password windows also use this destination for their
native Escape/close action. The OAuth-only backdrop and Escape remain
blocked, so cancellation is explicit through the X. The close icon's
accessible name uses the existing localized **Bezárás** text.

The value follows `SignInLink`'s destination validation: a same-origin path
or an `https://` URL. Omitted/null preserves the existing behavior, including
required sign-in and public-access cancellation that retains the public
view. Confirmation and forced-password-change stages keep their existing
cancellation flows; the destination grants no identity, rights or server
session changes. Closing does not emit an authentication/audit event.

The feature demo declares `/public/` as its close destination. A document
outside the shell can use `/` instead. This is independent of the optional
notice, links and sign-in modules; a close destination alone adds no text
or additional row to the sign-in window.

<a id="sign-in-modules"></a>

#### Sign-in modules (extension point)

`signInModules` (JSON `application.sign_in_modules`) are project ES modules
(`.js`/`.mjs`, the path rules and [cache keys](toolkit.md#cache-keys) of
`modules`) loaded only while one of the three sign-in windows is mounted;
signed-in pages never load them. Login-only pages load no `modules`; a public
sign-in keeps its guest `Application` and modules behind the modal. After the window is
mounted the shell imports them in parallel and calls each default export in
declaration order with a frozen `SignInApplication` (types in
`src/api/sign-in.ts`, part of `admin.d.ts`):

| Member | Meaning |
| --- | --- |
| `apiVersion` | `1`, as `Application.apiVersion`. |
| `page` | `sign-in`, `confirmation` or `password-change` (the `data-blade-page` value). |
| `i18n.t(key, params)`, `i18n.locale()` | The page's catalog (framework and project texts); plain text. |
| `theme.current()`, `theme.onChange(listener, {signal})` | The applied factory theme; the listener runs after each switch until `signal` aborts or the sign-in window closes. |
| `dhx` | The DHTMLX Suite namespace the shell uses. |
| `slots.header`, `slots.footer` | Empty elements in the window above and below the form (`[data-blade-slot]`); the window refits when their content changes size. |

```js
// public/branding/sign-in.js: the feature demo's module.
/** @type {import("@61ade/admin").SignInModule} */
export default (app) => {
  const line = document.createElement("p");
  line.className = "demo-sign-in-footer";
  const paint = (theme) => { line.textContent = app.i18n.t("Demó bejelentkezési modul · téma: {theme}", { theme }); };
  paint(app.theme.current());
  app.theme.onChange(paint);
  app.slots.footer.append(line);
};
```

- **Not in the API:** no `server`, no identity, no registries, no
  preferences, never the CSRF token or form values. Each page kind is its own
  page load (the forms post and redirect), so slots start empty on every page
  and a module runs again on each one.
- **Failure isolation:** a failed import, a missing default export, a throw, a
  rejection or more than 5 s (per import and per call) is reported on the
  console (`61ade: sign-in module … failed`) and skipped. The window and form
  are mounted before any module runs, so the sign-in always works; there is no
  toast before sign-in. A module cannot be stopped once it runs (an endless
  loop still blocks the page), as with `modules`.
- **Trust model:** sign-in modules are trusted project code, like `modules`,
  and they run in the admin origin on a page that holds the password field.
  The restricted API is a contract, not isolation: same-origin code can reach
  the DOM. Never load untrusted or agent-written code here. Untrusted code runs
  only in [`SandboxFrame`](toolkit.md#sandbox-protocol), and not on the sign-in
  pages. CSP `script-src 'self'` keeps the modules same-origin.

<a id="sign-in-css-hooks"></a>

#### Supported CSS hooks

Both kinds of project stylesheet (`stylesheets` and `signInStylesheets`) may
rely on these hooks only:

| Hook | Meaning |
| --- | --- |
| `data-blade-page` on `<html>` | Page kind, set by the server before any script runs: `sign-in`, `confirmation` (e-mail code), `password-change` (forced temporary password replacement), `shell` (member or public application). |
| `data-blade-theme` on `<html>` | Factory lineage (`blade`, `blade-night`, `light`, `dark`), including the base of an active skin; read it, never set it. |
| `data-dhx-theme` on `<html>` | Applied Suite theme (`blade`, `light`, `dark`; Blade Night applies `dark`), set by the shell; read it, never set it. |
| `data-blade-skin` on `<html>` | Active [skin](#application-skins) id for a member or public actor, including the public background of sign-in steps. |
| `.blade-logo`, `.blade-logo__image` | A logo copy and its images. |
| `--blade-logo-height` (24px), `--blade-logo-max-width` (160px) | Size of the top-row logo; the row measures the rendered logo. |
| `--blade-sign-in-logo-height` (48px) | Height of the logo in the sign-in windows. |
| `.blade-sign-in-info` | The box of the notice and links. |
| `[data-blade-slot="header"]`, `[data-blade-slot="footer"]` | The sign-in modules' slots; style what a module puts in them by its own classes. |
| Suite `--dhx-*` variables | The [custom-theme API](https://docs.dhtmlx.com/suite/themes/custom_theme/), as for skins. |

Everything else (framework classes such as `.blade-navigation-row` or
`.blade-auth-window`, Suite `.dhx_*` classes, the DOM structure) is not a
supported contract and may change in any release. A rule on
`[data-blade-page="…"]` sits on the same element as the theme variables, so
being linked later it wins over every theme's value; scope a value that must
differ per theme with `[data-dhx-theme="dark"]` as well.

```css
/* branding/sign-in.css (the feature demo's): only supported hooks and the module's own class. */
[data-blade-page="sign-in"], [data-blade-page="confirmation"], [data-blade-page="password-change"] {
  --blade-sign-in-logo-height: 40px;
  --dhx-h-primary: 160; /* hue only: lightness and saturation stay the theme's */
}
.demo-sign-in-footer { margin: 0; text-align: center; font-size: 12px; color: var(--dhx-font-color-secondary); }
```

The feature demo uses every layer: the product logo with `placement: 'both'`,
this stylesheet, a notice and the module above
([demos](demos.md#teljes-feature-demó-)); the starter admin and the tenant
demo declare none of them and show the product logo by default. `toolkit.php` renders every page
kind (kind, links, keys, bootstrap keys per page, rejected paths, hrefs,
texts and placements), `configuration.php` the JSON keys and `contracts.php`
the demos' declarations; `sign-in-branding.spec.cjs` covers the windows,
placement, notice, the absence of a mailbox link, the module's slot and a failing
module, themes, a dark-based skin, the top row, phone width and the starter
admin.

<a id="egységes-alsó-információs-sáv"></a>

## Unified lower information bar

The top row contains the menu/theme selector and the optional
[application logo](#sign-in-logo) at its end, without a separate application
header. One 32 px DHTMLX Toolbar closes the page. Its intrinsic height fits the
cell to avoid clipped text. Left: authenticated `displayName`, or
`Nincs bejelentkezve` before login. Right: configured application title and
optional version. The framework does not infer application version from its
package. No per-workspace connection/status bar; live updates continue.
Action errors use DHTMLX dialogs, while external changes during editing produce
one DHTMLX Message.

`browser.spec.cjs` verifies placement; `workspace.spec.cjs` checks no extra
status bar and continuing polling. Decision: FB-0011.

<a id="url-és-helyi-felületbeállítások"></a>

## URLs and local UI preferences

A menu-opened view uses a URL such as `/admin/#view=items`
([toolkit routing](toolkit.md#routing), [FB-0081](feedback.md#fb-0081)). The
fragment is `view=<view id>[&record=<record id>][&filter.<field>=<value>]`,
URL-encoded; a view id defaults to its resource. On reload, login and
Back/Forward, the shell resolves it through the current permission-filtered
`views`. Unknown, empty or unoffered ids, a record view without `record` and a
view whose kind is not registered give an empty workspace. Filter presets apply
once and leave the address (`history.replaceState`). An address without
presets that names the open page (view and record) keeps it mounted.
Page-owned `select.<key>` values and addressable Tree paths stay in the
fragment through history traversal and filter preset consumption.
[Mounted page selections](toolkit.md#page-selections). Navigation never writes data.

- **Only `#view=`:** any other fragment, such as the removed
  `#feature=<resource>`, names no view and gives the empty workspace; it is
  left in the address.
- **Menu ids** are `view:<id>` (`sibling:view:<id>` for the collapsed-menu
  siblings). A [record view](toolkit.md#record-views) has no menu entry.
- **Record views:** `#view=<id>&record=<id>` opens a view that declares
  `record` for one record. Before the current view is replaced, the shell reads
  the row through the record resource's `get` action (ACL, field ACL and tenant
  scope on the server); a refusal shows the shared error dialog and keeps the
  current view. `open: "page"` (default) is a page with an address and a history
  entry; `open: "window"` opens a framework document window
  (`blade-feature-window`, full screen below 768 px) over the page without an
  address change. A page navigation closes such windows.

No consumer JavaScript or extra configuration is required. Bootstrap `userId`
is the authenticated identity. A signed-in user's settings follow the account
([user preferences](user-preferences-plan.md)); window geometry and the entries
of a guest or an application without a workspace stay in the browser. Versioned
`blade-ui:1:` localStorage keys, a read fallback for those cases, separate pathname, user ID and view id (`[path, user, <view id>]`; a sub-view
preview adds `@<field>`). A view whose id equals its resource keeps the keys of
earlier releases, so there is no key migration; a renamed view starts with
defaults. A module's `app.preferences.scope("<project>.<name>")` store is one
entry `[path, user, "scope:<project>.<name>"]`, which cannot collide with a
view. Stored for lists: column widths, successfully
loaded sorting, manually chosen grid/card mode, declared panel sizes, filter
collapse and the filter values of a menu page (header and panel filters,
including one set by an [`activate: 'page'`](workspaces.md#activation)
navigation, which replaces the saved ones; [FB-0079](feedback.md#fb-0079)).
Automatic editor open/close is not persistent. Forced mobile cards do not
overwrite manual choice. Form/record values, the search text, the filters of
sub-view previews and windows, marks and the cursor record (transient by
design), and secrets are excluded. A [`ListView`](toolkit.md#listview) in a
project page keys these by the id of the definition it is given.

Restoration follows current definitions: removed columns/sort fields are ignored,
size limits apply, and a saved filter value is applied only if the actor's
current filter definitions accept it (the server's rules: a known select
option, `0`/`1`, digits for a number, at most 255 characters); otherwise it is
dropped, so the list still loads. A saved filter shows in the header and the
panel; `Alaphelyzet` removes it, also from storage. Broken/disabled storage falls back safely. A user clears
their settings with `Beállításaim visszaállítása` in the theme selector; logout
preserves them and different users have distinct documents and keys.

<a id="desktop-only-views"></a>

### Desktop-only views

A view may declare that it is not offered on narrow screens: PHP
`$registry->view(..., desktopOnly: true)` or `FileManagerDefinition(...,
desktopOnly: true)`, JSON view `"desktop_only": true` (default `false`); the
view metadata carries `desktopOnly`. Below 768 px (the framework breakpoint of
toolbars, grids and workspaces) the shell shows a centred notice in the shared
[dialog](dialogs.md) style, with the view title and `Csak desktop környezetben
elérhető funkció.`, instead of the view. The view stays mounted but hidden, so
widening the window restores it with its state. The option is presentation
only: actions, API calls and ACL are unchanged, and no device detection is
used (a narrow desktop window gets the notice too). The view host applies it
to every kind, a project kind included, by wrapping what the kind attaches.

The existing unit scripts are `node tests/shell/ui-preferences.mjs` and
`node tests/shell/toolkit-kernel.mjs` (address parsing, registry names, the
event bus). Its last recorded limitation is
a stale layout double lacking `getRootNode()` (FB-0050). The managed
`preferences.spec.cjs` checks view URLs through login/reload/history, that a
`#feature=` address opens no view after a sign-in, persisted column width,
sort, view and panel width, and broken storage on the feature demo's Tasks
view, and the account store: a fresh browser, device classes, fill-only
migration, no theme flash, reset and a retried save. `tests/shell/preferences.php`
checks the `__preferences` boundary, merge and limits.
Feedback: FB-0021.

<a id="application-modules"></a>

## Application modules, kinds and the view host

The shell side of the toolkit ([toolkit reference](toolkit.md),
[FB-0081](feedback.md#fb-0081)); a project's own browser code lives here as
modules, never as shell markup or a template override. After sign-in the shell creates one `Application` (`src/app/Application.ts`)
over the existing modules: `server` (the one JSON transport, `src/api/Server.ts`,
`X-BLADE-CSRF` from the bootstrap `csrf`; every framework component uses it),
`ui`, `uploads`, `i18n`, `theme`, `preferences`, `live` (the tab's one
`LiveChannel`), `events`, `identity` (`src/api/services.ts`) and the
registries `kinds`, `presentations`, `fieldTypes`, `commands`
(`src/app/registries.ts`). Built-in names have no dot, project names need one;
a duplicate throws unless `{replace: true}`.

- **Built-in kinds** `list`, `files`, `diagram`, `calendar` are registered in
  `src/app/builtins.ts` before any module; the shell opens every view only
  through `app.kinds.get(view.kind)`. The bootstrap `views` carry the shared
  keys at the top and the kind's payload in `options`; a built-in kind hands
  `options` to its component unchanged.
- **Modules:** the bootstrap `modules` list (page-relative paths of
  `application.modules`; one without its own `?` cache key gets the
  [file-derived key](toolkit.md#cache-keys), `?v=<version>` only as fallback)
  is imported in parallel; the default exports run one by one in declaration
  order with `app`, then the shell routes. A failed import, a missing default
  export, a throw, a rejection or more than 5 s (per import and per
  initialization) is reported by a danger toast (`Egy alkalmazásmodul nem
  indult el: {module}`), the `module:error` event and the console, and skipped;
  the shell always starts. Without modules the shell routes at once, as before.
  The menu works while the modules load: a view of a built-in kind opened from
  it meanwhile, with any dialog it holds, is kept by that first route, which
  remounts nothing when the address names the open page
  ([FB-0275](feedback.md#fb-0275)). An open list then takes over the commands
  and column displays the modules registered
  ([registries](toolkit.md#registries)), and a view window opened meanwhile
  stays open. A press on a view whose kind is not
  registered yet waits for the first route, a page under the workspace's
  [loading indicator](toolkit.md#loading-and-empty-states), and opens with its
  address and one history entry. The last press decides. If no module registers
  the kind, the press is dropped and the open page stays as it is
  ([FB-0309](feedback.md#fb-0309)).
  Login-only sign-in pages create no `Application`; they run only the
  [sign-in modules](#sign-in-modules) with their restricted `SignInApplication`.
  A public sign-in keeps its guest `Application`, views and modules behind the
  modal; authentication does not grant them member rights before completion.
- **Stylesheets:** `application.stylesheets` are `<link>`ed on application
  pages (signed in or explicitly public) after `admin.css` and the skins, keyed like the modules
  ([module loading](toolkit.md#module-loading)); with
  [skins](#application-skins) they are the supported way to add project CSS.
  Login-only sign-in pages link `signInStylesheets` instead; a public sign-in
  loads these in addition to its background styles and removes them on Cancel
  ([sign-in branding](#sign-in-branding)); both kinds rely only on the
  [supported hooks](#sign-in-css-hooks).
- **View host:** each opening gets a `ViewHost` (`signal`, `open`, `record`,
  `filters`, `attach`, `setTitle`, `close`). The signal aborts when the view
  closes (navigation, window close, sign-out, page unload) before the
  instance's `destroy()` runs exactly once; `view:opened` and `view:closed`
  follow. `attach` takes a Suite widget, a component or a plain element (kept
  in a `.blade-view-slot`). A kind that throws shows the shared error dialog
  and leaves an empty workspace (or closes its window). While a record page's
  row is resolved before its host exists, the workspace shows the
  [loading indicator](toolkit.md#loading-and-empty-states). The live channel
  asks the open instances' `editing()` before a protocol reload. A page that
  implements [`setRecord`](toolkit.md#views) keeps its host, layout and
  lifetime when navigating to another record of the same view.
- **Theme:** `app.theme` reports the applied base theme and skin and calls
  `onChange` listeners after each switch.

<a id="kompakt-hitelesítési-ablakok-és-menüikonok"></a>

## Compact authentication windows and menu icons

Login and e-mail confirmation use native Window/Form. Rendered button bottoms
determine height with 24 px lower space, capped by viewport. Resize/validation
remeasures without activating the window over an error modal. Authentication
actions start on the left; Cancel or Back to sign-in sits at the right. Buttons
keep their content width and wrap with 8 px gaps when space is short. E-mail
confirmation keeps Verify and Resend together before Back; secondary actions
are real buttons.

Menu icons exist at every level: static items default to folder, features have
configurable view icons, groups use open folder, compact menu/logout have their
own icons. Breakpoints include icon width. See [list headings/counts](workspaces.md#listafejléc-és-rekordszám).

<a id="elkülönülő-főmenügombok"></a>

## Main-menu tabs

The navigation row uses the shared header height of 44 px by default. Set
`--blade-navigation-height` to a whole pixel value on `:root` for a
navigation-only override. See [shared header rows](toolkit.md#page-command-bars).

The entire navigation row has one presentation in every factory theme
and application skin: native DHTMLX Menu items and Toolbar controls (tenant,
guide, language and theme) are flat, full-height elements with 12 px horizontal
padding and an 8 px icon-to-label gap. The controls have a content-sized Layout
cell, with 8 px on either side of each separator; they no longer reserve
fixed 180/120/130/145 px slots. Menu fitting measures labels with the native
menu font and uses the rendered selector widths. Long selector labels truncate
at a 240 px button width; their native popup keeps the complete choices.
Below 768 px (or when the control group cannot fit), the complete right-hand
group moves into one icon-only `Beállítások` hamburger menu: tenant, guide,
language and theme remain native menu entries with the same actions. Widening
restores the controls and their current state. Toolbar submenus cascade to the
right when their measured width fits. Otherwise they replace the ancestor
popups at the toolbar toggle, with a native `Vissza` item and ArrowLeft to
return. The same rule applies to deeper levels and desktop right-edge controls.
Escape closes the popup and returns focus to its opener. This also applies
before sign-in.

Native popup submenus, including the tenant selector, share their row inset,
row gap, corner radius and theme hover and focus treatment with toolkit popup menus.
See [FB-0262](feedback.md#fb-0262) and [popup menus](toolkit.md#popup-menu).

Idle controls have no background, gradient, rounding or shadow. Hover tints
all enabled elements with 8 % of `--dhx-color-primary`; an open popup uses
14 %. Keyboard focus has an inset outline. Blade/Blade Night retain the row's
chrome surface, with the same flat controls and state treatment as light/dark
and application skins. Other toolbars keep their normal widget appearance.

Only the section of the open view has a persistent marker: its top-level item
(or, in the compact desktop menu, the sibling of the open view) gets the
`blade-menu-current` class, showing a 3 px accent underline and a
primary-coloured icon. A record page inherits the first offered non-record
view with a menu entry (not a [`menu: false`](toolkit.md#menu-less-views) list) whose `resource` equals its `record` resource. If the record view declares
`group`, only source views in that group qualify; without a matching source,
the declared group itself carries the marker. Several matching source views
use their declaration order. Without an offered source or group there is no
marker. For example, `demo.playlist-editor` (`record: signage_playlists`)
inherits `Lejátszási listák` and its `Digitális kijelző` group, including on a
direct link, reload and Back/Forward. The same source supplies the compact
desktop siblings; a group-only match supplies its children without selecting
one. A record view with a declared [`parent`](#location-bar-parent) takes the
source of its topmost parent record actually resolved instead, and its own
until one is: `demo.task-note` (a note under its task) marks `Feature demó`
through `demo.task-page` and `Feladatok` once its task has arrived. A record
opened in a window keeps the underlying page's menu context. The [location bar](#location-bar) shows the same source.
Selectors have only transient hover, focus and open
states. The marker is separate from the native popup's `active` state.
Submenus retain native compact list layout. Separators are faint 1 px rules
following the theme border colour. No consumer configuration; rebuild/prepare
assets. Main navigation stays in its separate `Menü`; no selector competes with it
for phone-row space.
Verified by the managed-demo shell/skin checks and focused desktop/phone
geometry and state comparisons. FB-0100 replaced the FB-0025 bordered buttons;
FB-0122 unifies the full row and removes the separate Blade folder-tab treatment.

<a id="location-bar"></a>

## Location bar

Every page view states where the user is in one shell-owned line directly
below the menu row, across the full width, before the workspace
([FB-0217](feedback.md#fb-0217)). The empty workspace has no bar.

```text
[icon] Feature demó › Feladatok › Synthetic task 01 › Munka
```

- **Default content, no consumer code:** the menu path of the open view
  (its group, then its entry), the same source that carries the
  [current-section marker](#elkülönülő-főmenügombok). A record page shows
  its source view's path, then the record's title: the value of the record
  view's declared `recordTitle` field (PHP `View(recordTitle: 'title')`,
  JSON `views.<id>.record_title`, a readable, non-secret, non-scope-only
  field of the `record` resource, checked at definition time), or the view's
  title when none is declared, the actor may not read it or it is empty.
  Without a source view, the declared group or, without one, the record
  view's own icon starts the path. This also holds after a direct link,
  reload and Back/Forward.
- <a id="location-bar-top-level"></a>**A top-level entry alone has no bar**
  ([FB-0237](feedback.md#fb-0237)): when the automatic path would be only the
  open view's own top-level menu entry (no group, no record, no parent and no
  `setLocation` levels), the bar is not shown while the full menu row is
  shown, because the row's [current-section marker](#elkülönülő-főmenügombok)
  already names that place directly above it. The line is gone, the
  workspace starts right below the menu row, and the document title stays
  `‹entry› · ‹application title›`. When the menu row is collapsed into
  `Menü` (a phone, or a desktop row too narrow for the full menu), the row
  has no marker for a top-level entry, so the bar shows the entry again; the
  workspace moves by the 32 px line when the width crosses that point. The
  bar returns as soon as the page has a level of its own (`setLocation`
  levels, a record page). A grouped entry keeps `‹group› › ‹entry›`, and an
  [own path](#location-bar-own-path), also an empty one, keeps its line. With
  the [Back button](#location-bar-back) the line stays, holding the button
  without a level.
- <a id="location-bar-off"></a>**Switched off for a view**
  ([FB-0237](feedback.md#fb-0237)): a view declaring PHP
  `View(locationBar: false)` (any kind, also
  `Registry::updateView($registry->viewById('x')->with(locationBar: false))`),
  JSON `views.<id>.location_bar: false` or `resources.<name>.view.location_bar:
  false` shows no bar on its page at any width, whatever its menu path, record
  or `setLocation` levels (the calls are accepted and change nothing visible).
  The bootstrap carries `locationBar: false`; the document title still follows
  the levels the bar would show. For a page that presents its own place,
  such as a dashboard or a full-screen editor. Example: D3
  `Mérési irányítópult`.
- <a id="location-bar-back"></a>**Back button** ([FB-0238](feedback.md#fb-0238)):
  off by default. PHP `ApplicationDefinition(locationBack: true)` (JSON
  `application.location_back: true`, bootstrap `locationBack: true`) switches
  it on for every page; a view decides for its own page with PHP
  `View(locationBack: true|false)` (also `->with(locationBack: …)`), JSON
  `views.<id>.location_back` or `resources.<name>.view.location_back`
  (bootstrap `ViewDefinition.locationBack`, only when declared). The bar then
  starts with an icon-only `bi bi-arrow-left` button named `Vissza` (en
  `Back`, de `Zurück`) with the links' hover tint and focus outline, a
  1 px divider (`--dhx-border-color`, 16 px high) and the levels after it.
  By default the button is the browser's Back (`history.back()`) inside the application:
  the shell keeps each history entry's in-app depth in `history.state`
  (`bladeDepth`; 0 for the tab's first 61ade entry, a landing from another
  site or a typed address; one more for a menu click, a bar link, a
  `#view=` link, an [`activate: 'page'`](workspaces.md#activation)
  navigation or `ViewHost.close()`), which survives a reload and
  Back/Forward. History Back is available above depth 0.
  <a id="location-bar-back-target"></a>A page can define what Back does:

  1. `host.setLocation(segments, {back: () => …})` runs the page's current
     action, such as switching to its first tab. A call without `back`
     removes that action. Calls from a window or a closed view leave the
     active page's action as it is.
  2. Within a page, a history entry created by a [page selection](toolkit.md#page-selections), a [Tree selection](toolkit.md#tree)
     or a [record switch](toolkit.md#views) goes back to the preceding selection.
  3. PHP `View(locationBackTarget: 'demo_tasks')` (also
     `->with(locationBackTarget: …)`) or JSON `location_back_target` in
     `views.<id>` or `resources.<name>.view` opens the named view as a page
     through normal shell navigation. The target has its own address, is a
     different registered view and needs no record ID. The bootstrap field
     is `ViewDefinition.locationBackTarget`.
  4. If neither action nor an offered target with a registered browser kind
     is available, Back uses the in-app history. At depth 0 the history
     fallback is disabled. An address-tracked [Tree](toolkit.md#tree) adds its
     selections to this same browser history.

  A configured action or available target works on a direct landing, too.
  The button still follows the application and view switches above. The
  phone's parent link (`bi bi-chevron-left`, below) still goes up one level.
  With the button, a
  [top-level entry alone](#location-bar-top-level) keeps the line with the
  button and no level while the full menu row marks it, and an
  [empty own path](#location-bar-empty) shows the button alone and keeps the
  `<nav>` announced; the divider shows only before levels. `locationBar:
  false` removes the button with the bar. Example: the feature demo switches
  it on for the application. `Mérések` declares `location_back: false`.
  `Feladatlap` returns from another tab to its first tab, then to `Feladatok`.
- <a id="location-bar-icons"></a>**Level icons** ([FB-0238](feedback.md#fb-0238)):
  off by default: the levels are text only, also the icons of `setLocation`
  segments and of the `…` menu entries. PHP
  `ApplicationDefinition(locationIcons: true)` (JSON
  `application.location_icons: true`, bootstrap `locationIcons: true`)
  switches them on for every page; a view decides for its own page with PHP
  `View(locationIcons: true|false)`, JSON `views.<id>.location_icons` or
  `resources.<name>.view.location_icons` (`ViewDefinition.locationIcons`).
  Switched on, the first level carries the open section's icon and a segment
  its own `icon`, as described below. The Back button's arrow and the phone's
  parent chevron are controls, not level icons, and stay. Example: `Mérések`
  declares `location_icons: true`.
- <a id="location-bar-parent"></a>**A record page under a parent record:**
  a record view reached through a parent record (a note from its task, an
  episode from its season) declares that parent: PHP
  `View(parent: ['field' => 'task_id', 'view' => 'demo.task-page'])`, JSON
  `views.<id>.parent: {"field": "task_id", "view": "demo.task-page"}`,
  `ViewDefinition.parent` in the bootstrap. `field` is a non-secret
  `select`, `number` or `text` field of the `record` resource that holds the
  parent's id, like a [sub-view](workspaces.md#sub-views)'s field. `view` is
  a record view, and its `record` resource is the parent's; a `select` whose
  options are a `Lookup` (JSON `options_lookup`, PHP `$lookup->options(...)`)
  must be one of that resource. Anything else, or `parent` on a view without
  `record`, throws `InvalidArgumentException` at definition time. The bar
  then reads: the menu path of the topmost parent record resolved (as above
  for that parent's record view), each resolved parent record's title (its
  view's `recordTitle` value, else that view's title) as a link to its record
  page, then this record's level, for example
  `Feature demó › Feladatok › Synthetic task 01 › ‹the note›`
  ([FB-0224](feedback.md#fb-0224)). The chain is resolved from the record's
  row: the parent id is the row's `field` value, and the parent row comes
  from its resource's `get` (the ordinary ACL-checked call). It continues
  while that parent's view declares a `parent` of its own, at most 4 levels,
  and never visits a record twice. A self-reference, such as a folder under
  its parent folder, is allowed. The path therefore holds after a direct
  link, reload and Back/Forward. The parent levels appear once their records
  have arrived; the page does not wait for them, and until then the bar is
  the record view's own path, as without `parent`. Several things end the
  chain there, without a dialog, leaving that parent and every level above
  it, its menu path included, out of the path: a parent view not offered to
  the actor, an empty or unreadable id, or a failing `get` (no right on that
  record, or the record is gone). The menu path, the menu marker and the
  compact desktop siblings come from the topmost parent record resolved, or
  from the record view itself while none is (before the parents arrive, or
  when the first parent fails): a note whose task is gone reads only
  `‹the note›`, with the note view's icon and no marker. `setLocation`
  replaces only this record's level; the parent levels stay. Without
  `parent`, nothing changes.
- **Content from the view:** `host.setLocation(segments)`
  ([toolkit](toolkit.md#views)) replaces everything after the menu path
  and a declared parent's levels (for a record page, also the record title) with up to 16 segments
  `{label, icon?, target?: {view, record?}}` or `{label, icon?, onSelect}`.
  A `target` is a link to that view (with `record`, that record of a record
  view), drawn only when the actor is offered it; otherwise the segment is
  plain text. `onSelect` is a button for a place inside the page, such as a
  parent level of its own tree or list. The view calls it again whenever its
  selection changes; only the bar is redrawn, the workspace and its
  components keep their state. Labels are plain text (1–200 characters),
  `icon` [icon classes](icons.md); anything else throws `TypeError`.
  `setLocation([])` leaves the menu path and any parent records only. A call after the view closed,
  or from a view in a window, changes nothing.
- <a id="location-bar-own-path"></a>**A path of the page's own**
  ([FB-0226](feedback.md#fb-0226)): `host.setLocation(segments, {from: "root"})`
  makes `segments` the whole bar instead: no menu path, no declared parent
  records, no record title, only the page's levels, with the same segment
  rules. Where [level icons](#location-bar-icons) are on, the first segment
  takes the view's icon unless it brings one. The
  automatic path stays the default; the menu marker keeps following the menu
  source. <a id="location-bar-empty"></a>An empty array leaves the bar
  **empty** ([FB-0236](feedback.md#fb-0236)): a page that owns its path and has
  no place yet (nothing selected, or the first selection still loading) calls
  `setLocation([], {from: "root"})` instead of repeating the menu entry the menu
  row already marks. The 32 px line and its chrome stay, so the workspace
  does not move when levels arrive or go; it shows no segment, the `<nav>` is
  hidden from assistive technology (`aria-hidden`) while empty, and the
  document title is the application title. The page's next call draws its
  segments; `setLocation([])` without `from: "root"` returns to the automatic
  path (the menu path and the parent records, without the record's title).
  A `target` may also carry `filters` (field → text value, at most 20) to
  link to a list view filtered like `filter.<field>=<value>` in the address
  (ignored for a record view). Example (D12 `Médiaböngésző`):

  ```ts
  host.setLocation([
    { label: list.title, target: { view: list.id } },
    { label: channelLabel, target: { view: list.id, filters: { channel } } },
    { label: String(row.title) },
  ], { from: "root" });
  ```
- **Look:** a 32 px line in the menu row's chrome surface
  (`--dhx-s-toolbar-background`, the Blade chrome gradient in Blade and
  Blade Night), joined to the menu row: Suite's 1 px rule below the row is
  hidden above the bar, and the bar takes the row's lower edge (its hairline
  and soft shadow). No card, radius or gap; the same in every factory theme
  and application skin, which change it through the same variables as the
  menu row. Segments are separated by `›`. With [level icons](#location-bar-icons)
  on, the first segment carries the open section's icon (the group's or the
  view's menu icon); the last is the
  current place, bold and not a link; the earlier ones with a target or
  `onSelect` are links or buttons with the menu row's hover tint and focus
  outline; a group (which has no page) is plain text.
- **Overflow:** the first and the current segment stay whole; the middle
  segments collapse, from the second onward, into one `…` button
  (`További szintek`) that opens a 61ade [popup menu](toolkit.md#popup-menu)
  with them in order (a segment without a target is a disabled entry).
  Below a 768 px bar the bar shows the `…` menu with the earlier segments,
  the parent segment as a back link (`bi bi-chevron-left`) and the current
  one; the current label (and on a phone the parent's) ends with an ellipsis
  where even that does not fit. Nothing scrolls horizontally.
- **Windows:** a view opened in a window keeps its window header
  (`setTitle`); the bar shows the page underneath, unchanged.
- **Accessibility:** `<nav>` named `Hely` (en `Location`, de `Position`)
  with an ordered list; the separators are not spoken; the current segment
  has `aria-current="page"` (an [empty own path](#location-bar-empty) has no
  level and hides the `<nav>` from assistive technology, so no empty landmark
  is announced); the links and buttons follow the menu row in
  the tab order; a collapsed segment is reachable through the `…` menu
  (`További szintek`, en `More levels`, de `Weitere Ebenen`), which keeps the
  popup menu's keyboard behaviour.
- **Browser title:** while a page is open, the document title is
  `‹current segment› · ‹application title›`; the empty workspace and an
  [empty own path](#location-bar-empty) show the application title.

Limits: one bar per page (a window has none); the switches are per
application and view, not per record or actor; history Back follows the
browser history of this tab only (no Forward button, no list of earlier
places), and an entry project code adds with `history.pushState` gets its
depth only when the shell next routes to it; the menu path comes from the
menu, so a custom `Menu` item has none; a parent is one reference field
(a record with several parents names one of them) and is resolved when the
page opens (a parent's changed title shows after the next opening); the record title is one field (a
composed title is a `setLocation` call of the view); segments carry no
count, badge or menu of their own.

<a id="kompakt-ablakfejléc-és-teljes-mobilmenü"></a>

## Compact window header and complete mobile menu

Native Window headers use the shared height of 44 px by default, with a 16 px
title and a 32 px close button. An individual `app.ui.window` can set
`headerHeight`. See [shared header rows](toolkit.md#page-command-bars).
Framework padding is 4 px vertical/12 px horizontal instead of factory
28 px top/20 px bottom. Content sizing measures the actual header. Its 1 px
bottom line uses `--dhx-border-color` inside the header height (FB-0031).
The secondary background is light gray in light theme and lighter dark in dark
theme; Blade and Blade Night keep their glossy chrome gradient.

Compact navigation puts all branches, logout and the native separator under
`Menü`. Desktop width restores the full top menu, with logout aligned to its right edge
before the selector controls using a native Menu spacer. ACL and logout POST
behavior stay consistent; no consumer configuration. FB-0028.

When the top menu does not fit a desktop-width (≥ 768 px) row and collapses into
`Menü`, the open feature's siblings follow it after a faint separator: the
items of the same menu branch (e.g. the other views of its `group`), with the
open one marked as the [current section](#elkülönülő-főmenügombok). They are the same entries as
inside `Menü`, so ACL filtering is unchanged. Top-level features have no
context, phone width shows only `Menü`, and the siblings are omitted when they
would not fit by the same width estimate. Navigation updates them.
`browser.spec.cjs` checks it on the signage group; shared test steps prefer a
visible sibling button (`openMenu` in `feature-demo.cjs`) and open a group from
the row or from `Menü` (`openGroup`). FB-0062.

The fit is decided once and does not change when live data arrives
([FB-0229](feedback.md#fb-0229)): an entry that can hold a
[count](#menu-attention), meaning a view declaring `attention`, a branch or
`Menü` holding one, or a menu-row command naming one, reserves its badge's
room from the first render, whether its count is 0 or not. Counts arriving
after sign-in therefore never collapse the row, or bring it back, under the
pointer; only a resize, a navigation or the selectors' own width change the
layout.

<a id="opcionális-nyelvválasztó"></a>

## Optional language selector

`i18n.selector` adds a native language selector before the theme selector,
inside `Beállítások` on mobile. When a view has a [guide](workspaces.md#view-guide), the
`Útmutató` button sits left of it (in the same controls menu below 768 px). A Toolbar attached to native in-window Layout provides
language switching inside login/confirmation modals. Localization remains active
without a selector; see [i18n](i18n.md) for configuration and persistence.
