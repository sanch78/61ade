# DHTMLX component and capability matrix

Historical upstream review: 2026-10-16; 61ade source/test status: 2026-10-23.
Suite Standard 9.3.12 is installed and shell/workspace adapters are in use.
PRO capabilities are not in the installed package.

This is an availability/edition/license/implementation inventory, not a coverage
target. Projects use the implemented capabilities through the public
[toolkit components](toolkit.md#components) (`ListView`, `RecordForm`,
`RecordDetails`, `Tree`, `CommandBar`, `PageLayout`, `Tabs`, `Accordion`, `FileManager`, `FilePicker`, `Calendar`,
`DiagramEditor`, `MediaPlayer`, `TextDiff`, `SandboxFrame`) and any other Standard widget
through `app.dhx`, the shell's one Suite instance. [R3/R12](product-direction.md#1-elfogadott-termékkövetelmények) grow
capabilities from real needs; unimplemented rows are candidates, not commitments.

| Capability | Source | Edition boundary | 61ade status | Work when needed |
| --- | --- | --- | --- | --- |
| Grid/inline edit | Suite Standard | Some advanced options PRO | Workspace implemented, [usage](workspaces.md), grid-edit | Query/types/actions/policies |
| Dynamic grid source | Framework Standard Grid adapter | Native LazyDataProxy integration PRO-only | Cursor window implemented | Bounded queries/scrolling |
| Forms/validation | Suite Standard | Controls version-dependent; the Form `container` item is PRO-only; `togglegroup` has no `aria-pressed` and Slider no ARIA role or value ([pitfalls](toolkit.md#pitfalls)) | Metadata forms, client/server [validation](validation.md); project field types ([registries](toolkit.md#registries)) | Errors/relations/types |
| Layout/window | Suite Standard | — | Shell/workspace/resizers/popups implemented | Complex multipanel flows |
| Menu/toolbar | Suite Standard | A menu item's `value` is plain text (markup only through `html`); the Suite `count` badge has no warning colour and joins the accessible name | Main/list menus, theme/language selectors; the toolbar's two-state items for list [toggle commands](toolkit.md#registries); live [menu attention](shell.md#menu-attention) badges through the item's `html` | Navigation/capabilities |
| DataView | Suite Standard | Detailed inventory version-dependent; no virtualization in Standard | Cards and media tiles implemented ([workspaces](workspaces.md#media-tiles)); offered modes and capped card columns ([FB-0169](feedback.md#fb-0169)) | Templates/selection |
| Tabs | Suite Standard `Tabbar` | Tabbar content renders only the active cell and fails to re-show a widget that repainted while hidden; no tab roles in 9.3.12 ([pitfalls](toolkit.md#pitfalls)) | [`Tabs`](toolkit.md#tabs): the Tabbar as header only over always-rendered panels, guard, remembered tab, ARIA tab roles, folder tabs in the panel header; `PageLayout` `tabs` branch | Closable/reorderable tabs, icons |
| Accordion | Suite Standard Layout cells and headers | A `collapsable` cell leaves its content out of the render while collapsed; the header's ARIA label is English (`click to expand`) and Space does not toggle; `isAccordion` only adds a class | [`Accordion`](toolkit.md#accordion): sections under Suite cell headers, always rendered, closed ones hidden with CSS; one or several open (`multiple`), remembered open sections, button/region roles, Enter/Space and arrow keys; `PageLayout` `accordion` branch | Horizontal sections, resizing between sections, header icons |
| Text difference | Own (no Suite widget) | — | [`TextDiff`](toolkit.md#textdiff): line edit with word highlights, unified or side by side, folded unchanged stretches, `+N −M`, change navigation, over the framework `CommandBar` | Merge/revert, three-way comparison |
| Popup/sidebar/ribbon/List | Suite Standard | Inventory on demand | No verified independent adapter | Shell/lifecycle |
| Tree | Suite Standard | Advanced options need checking; 9.3.12 renders no tree roles, levels or states and its key navigation has no Home/End or activation | `TreeAdapter` over a flat parent list, used by the [file manager](files.md); the record tree [`Tree`](toolkit.md#tree) (children loaded on expansion, WAI-ARIA tree roles and keys of its own, remembered expansion and selection, an initial depth and bounded expand/collapse all with an optional control), also the panel of the lists' [tree navigation](workspaces.md#tree-navigation); view.layout.tree remains a layout tree; the record tree takes list rows as a [drop target](toolkit.md#tree-drop) | Dragging nodes and reordering, live tree updates, search |
| TreeGrid | Suite PRO | PRO-only | None | Licensed adapter/capability |
| Chart | Suite Standard | PRO types/options separate | No framework adapter; projects use `app.dhx.Chart` (feature demo [readings dashboard](demos.md#readings-dashboard): bar chart in a Layout cell, theme colours on `app.theme.onChange`) | Scoped aggregates/drill-down |
| Date/time/color picker/combo | Suite Standard | Not event calendar | Not independently qualified as a capability | Types/locale/timezone |
| Event calendar | Scheduler Standard GPL (`dhtmlx-scheduler` 7.2.15) | Basic views/recurrence available; one instance per page | Framework [calendar](calendar.md): day/week/month, framework event form (Suite Form) with recurrence, exceptions, windowed `events`, server-side `occurrences` | Live updates, time zones, per-event ACL |
| Timeline/Units/resources | Scheduler PRO | PRO-only | None | Resource policies/conflicts |
| Multiple schedulers/page | Paid Scheduler | License tier matters | None | Shell/capability checks |
| Basic Gantt | Gantt 10+ Community MIT | Core tasks/dependencies/milestones | None | Hierarchy/actions/conflicts |
| Autoscheduling/critical path/resources | Gantt PRO | PRO-only | None | Separate license decision |
| Files/media | Own service + UI | Vault is a separate commercial widget: not licensed, not used; Suite 9.3.12 GPL only exports a headless `Uploader` | Virtual [file manager](files.md): content-addressed disk store, media metadata (image, video and audio), background WebP thumbnails, streamed Range viewer GETs, the toolkit [`MediaPlayer`](toolkit.md#mediaplayer) (image, video, audio, native playback controls, passive frame for `source: null`), per-mount ACL, paged server-sorted listing with tiles, archive/delete policy, rename, streamed file and ZIP download, multipart upload, TXT editor; framework [uploader](uploader.md) on Window/Layout/Grid (chunked, resumable, folders, paste) | Per-entry ACL, object-store adapter, general jobs, ZIP64/compression |
| Diagram | DHTMLX Diagram is a separate product, not installed | Not in Suite Standard | Framework [diagram editor](diagrams.md): Suite shell/List/Form/Window around an own SVG canvas | Ports/routing/export; licensed Diagram adapter if acquired |
| Sandboxed project code | Own component, no vendor code | — | Toolkit [`SandboxFrame`](toolkit.md#sandbox-protocol): opaque-origin `<iframe sandbox="allow-scripts">` with `sandbox.html` (inline bootstrap allowed by hash), meta CSP without network or same-origin scripts, `postMessage` protocol, size/time limits; verified in Chromium (`toolkit-sandbox.spec.cjs`) | Browser coverage beyond Chromium, P7 review |
| Rich text/pivot/kanban | Separate product/adapter | Not automatic Standard Suite features | None | Need/license assessment |
| Export/import | Backend + vendor adapter | Format/service-dependent | No export; bulk exists | Scopes/field filtering/jobs/downloads |

Every implemented capability needs localization/themes/kitchen-sink examples
([R4/R11](product-direction.md#1-elfogadott-termékkövetelmények)); outstanding
examples remain gaps in product direction.

<a id="bővítés-módja"></a>

## Extension method

Add components/vendor options for concrete consumer needs, following
[demand-driven work](development-plan.md#igényvezérelt-fejlesztési-módszer).
[FB-0037](feedback.md#fb-0037--ext-js-referencia-visszavonása-dhtmlx-alap-igényvezérelt-képességkör)
supersedes exhaustive coverage of every public vendor capability.

Common capabilities need typed framework configuration; rare options need
validated adapter extensions. Custom client code is a project module that
registers its names ([toolkit](toolkit.md#registries)).
Each vendor method does not require a separate REST endpoint. Public contracts
must not depend on private/protected/internal APIs.

PRO-only requests remain open dependencies until a licensed adapter or separately
approved alternative exists. Considering licensing is not purchasing or acquiring packages.

<a id="licencek-és-lejárat"></a>

## Licenses and version boundaries

The original reviewed baseline records Suite Standard GPLv2, Scheduler Standard
GPL, Gantt v10+ Community MIT. Older Gantt GPL versions do not automatically
become MIT. GPL is not a revenue-threshold community license; distribution
conditions apply and do not make business data public.

61ade's own license remains undecided. Evaluate combined frontend/vendor
distribution, backend separation and consumer source obligations against actual
packaging. Do not assume all PHP is GPL or REST separation resolves every issue.

Never commit PRO source/keys to a public repository. npm availability does not
prove every documented feature is included. Gantt types may describe PRO-only
APIs; inspect runtime and edition matrix together.

<a id="ellenőrzött-upstream-források"></a>

## Previously reviewed upstream references

- [Suite product/Standard GPL](https://dhtmlx.com/docs/products/dhtmlxSuite/)
- [Suite 9 documentation](https://docs.dhtmlx.com/suite/)
- [TreeGrid PRO-only](https://docs.dhtmlx.com/suite/grid/treegrid_mode/)
- [Scheduler installation](https://docs.dhtmlx.com/scheduler/guides/installation/)
- [Scheduler editions](https://docs.dhtmlx.com/scheduler/guides/editions-comparison/)
- [Gantt editions](https://docs.dhtmlx.com/gantt/guides/editions-comparison/)
- [Gantt MIT release](https://dhtmlx.com/blog/meet-dhtmlx-gantt-community-edition-mit-license/)
- [Gantt source/types](https://github.com/DHTMLX/gantt)
