---
name: 61ade-ui
description: Design, extend, or review 61ade's shared grid, record-tree, and card/DataView interfaces, including layout, interaction, accessibility, authorization, and validation. Use for framework UI work in 61ade itself; use 61ade-application for consumer application features and 61ade-consumer for integration.
---

# 61ade UI

Use this skill when a feature adds or changes a flat record list, a hierarchical
browser, a responsive record surface, or the shared behavior between those
views. It captures reusable lessons from the 61ade workspace, list, file-tree,
and card work. It is guidance for designing and extending the framework; the
public runtime contract remains in the project's topic guides and takes
precedence when guidance differs. For consumer application features use
[61ade-application](../61ade-application/SKILL.md); for integration use
[61ade-consumer](../61ade-consumer/SKILL.md).
For skin customization and family consistency reviews use
[61ade-skinning](../61ade-skinning/SKILL.md).

## Establish the boundary first

1. Read `AGENTS.md`, `docs/usage.md`, `docs/feedback.md`, the affected topic
   guide, and the current source/tests before choosing a component. Check the
   [accepted-rule ledger](references/accepted-rules.md) when a rule or feedback
   item is relevant.
2. Separate the general capability from the consumer's business definition.
   Extend the shared framework and its adapter first; keep fields, policies,
   actions, data sources, and business rules in the consumer. Do not add a
   parallel admin page or hand-built HTML/CSS list to compensate for a
   framework gap. A consumer's own domain page composes the framework's public
   list components instead of rebuilding them.
3. Use the existing native DHTMLX controls and supported extension points.
   Inspect the installed edition before promising a capability. Suite Standard
   does not make TreeGrid PRO behavior available; an unverified vendor option
   stays an explicit gap until a typed adapter and test prove it.
4. Keep the distinction between a **data tree** and a **layout tree** clear.
   A layout tree arranges panels; a data tree represents parent/child records.
   Do not make a layout declaration carry business hierarchy semantics.

## Choose the surface by the user's task

| Surface | Use it for | Contract to preserve |
| --- | --- | --- |
| Grid | Comparing many flat records, sorting/filtering, row selection, or inline edits | Stable row IDs, server-authorized query, complete-result sort/filter, bounded loading, and shared field metadata |
| Tree | Navigating parent/child structure, mounts, folders, or categories | Authorized roots and child loads, stable parent keys, lazy expansion where needed, cycle-safe moves, and keyboard navigation |
| Card/DataView | Scanning records with variable content, narrow viewports, or a complementary mobile presentation | The same fields, ACL, revisions, validation, actions, and selection semantics as the grid |
| Form/window | Creating, editing, or viewing one record or action input | The same server executor, optimistic revision, validation, ACL, audit, and explicit cancel behavior as every other editor |

Use a singleton form when there is no meaningful collection. Combine grid and
cards when the task is the same and only the presentation changes. Add a tree
only when hierarchy changes what users need to navigate or act on; do not add a
tree as decoration for a flat list.

## Define one metadata and authorization contract

- Give every resource, field, view, panel, action, and data-tree node a stable
  identifier. Labels, headers, messages, icons, and accessible names come from
  localized metadata; they are never hard-coded into a consumer template.
- The shared field definition drives form, grid, card, tree labels, filtering,
  sorting, formatting, validation, and editability. A field omitted from a grid
  may still appear in permitted cards/details; a denied field must not enter the
  response or browser metadata merely because another view can display it.
- Keep presentation capabilities explicit (`editable`, `secondary`, selection,
  row numbers, actions). A capability never overrides row, field, object, or
  channel ACL. UI hiding is not authorization.
- Configuration is typed data. Do not accept executable HTML/JavaScript,
  arbitrary vendor options, SQL, policy code, or callbacks in JSON definitions.
  Register a named adapter/handler when a real extension is needed.
- Apply authorization independently on list, get/details, child expansion,
  search/filter, sort, edit, action, live-watch, and download paths. Recheck
  authorization when a window or expansion loads fresh data.

## Build the layout around work, not decorative frames

- Make the declared DHTMLX layout the direct root. Keep filter, results, and an
  optional panel editor as distinct regions; an overlay editor is the default
  when a panel is not needed. A singleton is a direct readable/editable view.
- Avoid extra one-cell frames and nested borders. The outer results panel owns
  the frame; internal toolbar/data layouts use no competing frame. Preserve the
  established gap and native resizer behavior instead of moving widgets in CSS.
- Define ordinary toolbar insets in the common widget style, shared by list
  command bars and direct layout attachments. Do not rely on a list-only
  wrapper for basic spacing. The toolbar also owns its bottom separator,
  independent of the content below; avoid duplicating it in the host or next
  widget. Navigation and window headers may have their own role-specific
  geometry. If a toolbar fills an entire framed layout cell, the cell owns
  the outer edge; add no toolbar separator against that frame. Keep the
  separator when the toolbar shares a panel with content. Similarly, the
  final closed accordion header needs no lower rule against its panel frame;
  keep separators between sections and between an open header and content.
- Give the toolbar its own height and scroll boundary. Scrolling rows/cards must
  not cover commands. Keep view selection, sorting, column visibility, actions,
  filtering, and details discoverable through the native toolbar/menu; do not
  add duplicate commands for the same operation.
- A choice list that opens from a button (a history grouped by date, an
  account or model picker, a sort menu beside a title) is a popup menu:
  headings for groups, the current choice checked (read again at every
  opening), secondary text as `detail`. On a command bar's button it is the
  `CommandBar` `popup` item; `app.ui.menu` is only for a button outside a
  bar. Never hand-build a `role="menu"` popup or a Suite toolbar of your own
  to carry one; a list's own record commands stay in its toolbar or a
  `CommandBar` `menu` ([FB-0202](../../../docs/feedback.md#fb-0202),
  [FB-0248](../../../docs/feedback.md#fb-0248)).
- Put actions on the left of a form or dialog and Cancel on the right, last in keyboard order. Keep at least 8 px between buttons and wrap them on narrow surfaces.
- Use native controls, theme tokens, and framework sizing. Test light, dark, and
  the default theme; do not recreate a vendor skin or introduce a consumer
  shell layer to obtain a visual tweak.
- Every menu entry, view group and toolbar command has an icon unless the
  owner's task waives it. Choose it for the entry's own meaning (its object or
  verb, searched with synonyms): distinct within the menu and among sibling
  commands, the same for the same concept, never a framework fallback or a
  folder/grid/table glyph by habit
  ([icon choice](../../../docs/icons.md#icon-choice),
  [FB-0216](../../../docs/feedback.md#fb-0216)).
- Choose icons from the bundled [catalog](../../../docs/icons.md) through
  the existing icon properties. Keep translated labels and accessible names;
  do not draw replacement glyphs or add an icon package for a catalogued icon.
  Keep native icon-slot and control geometry when replacing a glyph. Align
  count badges, labels and icons on the same vertical centre.
  Measure that centre against the button and its painted surface as well:
  equally aligned children can still sit too high together when an inline
  baseline adds empty space below their group.
- When project code composes a list into its own page, build one layout and
  mount the framework list component into a cell; do not nest a second frame
  around it. Content that changes (a notice, then a list; another scope) is
  replaced in the same cell: destroy the old component and mount the new one
  there right away ([FB-0161](../../../docs/feedback.md#fb-0161)). A
  rebuilt page Layout is attached before the old one is released, and
  release components before the layout that holds them.
- A page that scopes one list view on several fields shares one
  `preferencesKey` across them, pins its mode toggle (`pinned: true`), presets
  the field a computed scope implies with `createDefaults`, and declares a
  helper field used only for scoping `scopeOnly: true` (no column, details,
  filter or sort offers it; `column.details: false` only hides a value from
  the details)
  ([FB-0162](../../../docs/feedback.md#fb-0162)–[FB-0166](../../../docs/feedback.md#fb-0166)).
- A composed list's saved presentation state (mode, sort, columns, filters)
  belongs to the view identity it is given. Reuse the menu page's identity
  only when sharing its state is intended; otherwise give the composed list
  its own identity.
- Below the supported narrow-width breakpoint, move the complete command bar
  into the native actions menu while preserving original IDs, disabled/hidden
  state, events, and ACL. Force cards when the grid cannot be read; keep the
  desktop preference intact and make the forced selector informational.

### Command bars in pages and tabs

- A composed page or tab with its own commands uses `app.components.CommandBar`
  in the first row of a `type: "none"` Layout attached directly to its host
  cell (`Tabs.attach` or `PageLayout.attach` for a tab). The command row fills
  the width and meets the tab header without an outer inset or gap. Give
  the selected tab and the first row beneath it one flat panel surface,
  including when that row is a heading. Keep the strip divider under the
  inactive tabs and spare space. Keep the toolbar's button inset and lower
  divider, and place the tab's keyboard focus ring inside the open edge.
- Give the command row its own Layout row with `height: app.ui.headerRowHeight`
  (44 px by default, also the tab header height). A bar mounted into a plain
  element takes the shared height by itself. When measuring the rendered bar,
  include the native toolbar's divider. Put the content in the remaining row.
  Any content padding, framed panel
  layout or scrolling belongs below the bar. Do not wrap the whole pair in
  a padded element or another `space`/one-region `PageLayout` just to host
  the commands, and do not move the bar into place with CSS.
- A panel or a tab's content divided into regions without frames or
  headers uses the `PageLayout` inner layout (`inner` on the region, or a
  tree of only `{ inner }` below the bar), not a nested `app.dhx.Layout`: its
  regions are ordinary page regions with kept sizes, the double-click
  restore and lines with a hit area
  ([inner layout](../../../docs/toolkit.md#pagelayout-inner)). A subtle
  tint fades into the end of the header band before a vertical line. An inner
  region that needs a title or an entry count declares `header` and `count`
  (a frameless title row with a count badge, kept current with
  `PageLayout.header`); do not draw a heading row inside the region
  ([inner region header](../../../docs/toolkit.md#pagelayout-inner-header)).
- A `ListView` already owns its record commands; keep them there instead of
  copying them into a page bar. This rule applies when the composed page or
  tab needs commands of its own. Public recipe:
  [page and tab command rows](../../../docs/toolkit.md#page-command-bars);
  owner decision: [FB-0213](../../../docs/feedback.md#fb-0213).
- A panel, tab or window header (a conversation's name, its history, a new
  item, more actions) is one `CommandBar` with `narrow: "icons"`: the
  `title` first (a state as its `badge`), a `spacer`, then the commands on
  the right with the *more actions* `menu` last; a list of earlier items is
  a `popup`. Bootstrap Icons only. Never assemble a header from
  `app.dhx.Toolbar`, a `title` item's HTML or a project heading element.
  The labels are the project's own words
  ([panel header](../../../docs/toolkit.md#commandbar-title),
  [FB-0248](../../../docs/feedback.md#fb-0248)).
- Every bar carries a `label` or a title: it is the toolbar's accessible
  name, so a page's bars can be told apart (`getByRole("toolbar", {name})`
  in specs; [FB-0251](../../../docs/feedback.md#fb-0251)).

### Phone arrangement

- A page whose regions sit side by side declares the phone arrangement as
  the `PageLayout` `narrow` tree (the same leaf regions as tabs or rows).
  Never run a 767 px `matchMedia` and rebuild the page; the framework moves
  the content and keeps its state, and each arrangement keeps its sizes.
  Rebind `tabsOf` on `variant`. Other width-dependent code reads
  `app.viewport.narrow` and `viewport:change`
  ([narrow tree](../../../docs/toolkit.md#pagelayout-narrow),
  [FB-0250](../../../docs/feedback.md#fb-0250)).

## Grid rules

- Hide the row toggle and card or tile button for a complete child count of
  zero. Keep unknown and partial counts distinct. Check both list and watch
  responses with a view id different from the resource name
  ([FB-0304](../../../docs/feedback.md#fb-0304)).
- Use the native Grid and its public data, scroll, selection, and column APIs.
  Do not patch vendor internals or render a second table beside it.
- Show an enabled value tooltip only when the rendered cell text is clipped
  at its current size. Respect table and column settings. Keep header and
  control hints independent. [Grid cell tooltips](../../../docs/workspaces.md#grid-cell-tooltips).
  A table taken out of the page needs no tooltip cleanup of its own: the
  page-wide guard drops a due or open tooltip of its cells
  ([FB-0308](../../../docs/feedback.md#fb-0308)).
- Query the complete authorized/filtered result on the server. Sort one field
  at a time with a unique-key tie-breaker; reject unknown, secret, denied, or
  partially readable sort/filter fields. Use cursor windows and virtualization
  with explicit limits; never fake a full table with placeholders, client-only
  sorting, or an unbounded download.
- Update a native header cell in place when its indicator or checkbox changes.
  Preserve its identity and the empty cells that align mixed one- and two-row
  headers. Check quick clicks while a server sort or cursor request is pending.
  [FB-0286](../../../docs/feedback.md#fb-0286).
- Rows that are not an SQL table (an API, files, a computed report) are a
  provider list (`ProviderResource`, [provider lists](../../../docs/workspaces.md#provider-lists)),
  never a hand-built grid with its own filters, counts or details window. The
  same validation, cursor rules and ACL apply. View-level facts that are not
  rows (generation time, source, warnings) go to the list's `notice`, never a
  page-made banner ([FB-0252](../../../docs/feedback.md#fb-0252)).
- When the adapter supports integrated header filters, expose typed controls for
  filterable fields that are visible in the grid. An empty control removes that
  field from the request; changing it reloads the server window and counts.
  Keep the declared filter panel for filterable fields that are not visible in
  the grid. The server's typed query and ACL remain authoritative.
  Do not offer a text filter for a static image presentation merely because its
  stored value is a file name; derive the offered controls from its presentation.
- A free-text (toolbar) search is an exception, never a default. Offer one only
  when the layout has no detailed search (filter panel or search form) and the
  visible columns' typed header filters cannot find the records users look for,
  such as text spread over several fields or a field that is not a column. A
  search over visible filterable columns duplicates their header filters; an
  unspecific "search in every field" box is never acceptable
  ([search justification](../../../docs/workspaces.md#search-justification),
  [FB-0215](../../../docs/feedback.md#fb-0215)).
- Keep "no filter" distinct from "filter for the empty value" in every filter
  control, request and saved state: an option declared with the empty value
  (such as "no parent") is a condition, while an initial or reset control
  shows no selected condition. Never display an option's label unless that
  condition is actually requested.
- A page's own controls beside a list (a filter button, quick filters) drive
  the list's own conditions through its filter API (`openFilters`, `filters`,
  `setFilter`, the `filter` event), never a parallel filter form or a second
  query. A quick filter changes one condition and keeps the others, and the
  page's controls follow the list's conditions, so a Reset in the dialog
  releases them. A relative time filter ("today") is a half-open UTC interval
  on a declared time-range field, computed by the page from the browser's
  local calendar; its labels stay the page's
  ([FB-0296](../../../docs/feedback.md#fb-0296)).
- Keep row identity, active/editor row, and marked rows separate. Marks survive
  grid/card switching and same-row live updates, while rows leaving the bounded
  window may drop individual marks. A header checkbox selects the complete
  authorized query. Keep unchecked exceptions across paging and expose the
  mixed state to keyboard and assistive technology users. Clear this selection
  when the filters or scope change. Keep marks and the cursor row out of saved
  preferences. Optional ordinal numbers show position in the complete authorized
  result. [Header selection](../../../docs/feedback.md#fb-0284).
- A page with a shareable list cursor records deliberate selections and
  restores through the scoped list's authorized query. Give a logical tab
  group the same selection key across responsive arrangements.
  [Page selections](../../../docs/toolkit.md#page-selections), [FB-0280](../../../docs/feedback.md#fb-0280).
- A panel following an active record uses the framework's context event and
  query across main lists, expanded previews and child windows. Preserve each
  list's cursor separately from keyboard focus; do not reproduce toolbar
  delegation in the consumer ([FB-0125](../../../docs/feedback.md#fb-0125)).
- Keep each action in the toolbar once, with a native icon and its declared
  command caption (the framework default when omitted). Carry the same caption
  into the collapsed menu, form title and accessible name. A bulk-capable action
  applies to marks; do not add a second “selected rows” command. A field-free
  action runs directly; a form is for input.
- Put record actions, built-in or project commands, in the same toolbar, acting
  on the cursor record and disabled without one; offer no record context menu.
  Collection commands explicitly declared for the whole collection run once without
  a record ID and stay independent of marks. A declared live count condition
  controls their availability. Keep them on that same toolbar and overflow menu.
  [Collection commands](../../../docs/feedback.md#fb-0285).
  Right click, the menu key and Shift+F10 keep the browser's behaviour. One
  place works on touch and keyboard alike (owner decision, toolkit G3).
- A custom column presentation is a pure renderer of one value: it escapes
  every record value, gives a value shown only as a picture, bar or colour a
  text alternative (visible text or an accessible name), and renders the same
  meaning in the table cell, the card and the details.
- Show a record's state in the declared way, never with a project renderer for
  it: a riskier select value is a toned label with its text kept
  (`column.tones`), unseen records are bold with a hidden marker (view
  `emphasis`), and the menu count names its state (`attention.label`). Use one
  shared tone set across components rather than adding another
  ([FB-0212](../../../docs/feedback.md#fb-0212)).
- Treat `secondary` columns as optional grid presentation only. Toggle them with
  the native show/hide API and persist each user's choice; cards/details still
  show every permitted readable field.
- Reapply sort and editing accessibility attributes after every data render,
  including slow or replaced responses. Keep `aria-sort`, editor descriptions,
  checkbox names, and keyboard focus on the final DOM, not only the first paint.

## Tree rules

- Match navigation to the address the application shares. A category inside
  a page can use Tree history. A tree that switches the page's `record`
  uses the record view's `setRecord` to update the selection and panels in
  place. [FB-0279](../../../docs/feedback.md#fb-0279).

- Model hierarchy with stable `id` and `parent_id` (or the framework's typed
  equivalent) and define which roots the actor may see. Load children through an
  authorized, bounded request; do not send an entire private tree to make
  expansion look instant.
- Expansion, search, selection, details, and actions all recheck ACL. A hidden
  parent must not leak child names or counts. Preserve the expanded/selected
  node by stable ID across refreshes and reject stale child responses.
- A move is a business command: check source and target scope, write rights,
  target existence, and cycles transactionally on the server. Restore the old
  position with a clear error when the server rejects it. Do not infer move
  permission from a draggable cursor.
- Use the Standard Tree adapter where it is supported. Record trees and list
  tree navigation load children on expansion; the file manager's tree loads
  a bounded mount at once. Do not infer one surface's capabilities from another.
  Dragging nodes, large-tree virtualization, and TreeGrid behavior need their own
  capability contract, edition check, synthetic example, and tests before
  being promised ([Tree](../../../docs/toolkit.md#tree),
  [file manager](../../../docs/files.md)).
- A record tree can be a drop target for list rows (`drop`). It reports the
  node and the dragged records, and the page saves the move through its own
  authorized action. Neither component changes its data. Highlight only
  nodes that accept the drop, open a collapsed node after a short hover,
  scroll near the edges, and pair the drag with a keyboard route for the
  same move ([tree drop](../../../docs/toolkit.md#tree-drop),
  [FB-0298](../../../docs/feedback.md#fb-0298)).
- Give tree nodes the same keyboard/focus, localization, theme, loading,
  empty, error, and selection treatment as grids and cards. Do not use a tree
  merely to avoid designing a proper filter or list query.
- A hierarchy that drives other panels is one reusable record tree with tree
  semantics (one tab stop, `treeitem` levels and states, arrows/Home/End move
  the focus, Space selects, Enter selects and activates). Keep the focus
  separate from the selection, so moving through the tree does not reload the
  panels it drives; report the selection (also the initial and restored one)
  and the activation as events, and let the host compose the panels instead of
  growing a fixed tree-plus-list layout ([FB-0158](../../../docs/feedback.md#fb-0158)).
- Bulk expansion (an initial depth, expand/collapse all) stays lazy and
  bounded: it loads level by level through the same authorized child request,
  a few at a time, under explicit depth, per-node and total-node caps, stops
  at a cap leaving the rest collapsed and reports it, and is cancelled by a
  refresh or teardown. An automatic expansion is not the user's: a stored
  expansion is written only after the user changed it, so "nothing stored"
  and "everything collapsed" stay distinguishable, and the stored list keeps
  upper levels first when it is capped ([FB-0168](../../../docs/feedback.md#fb-0168)).
- On a Tree return or reload, paint the kept visible branches, selection and
  scroll position together when a bounded snapshot matches the current access
  context. Recheck those branches through the authorized list and preserve
  newer user actions when applying the result. Discard snapshots when the
  shell learns access has changed.
  [FB-0234](../../../docs/feedback.md#fb-0234), [FB-0244](../../../docs/feedback.md#fb-0244).
- A breadcrumb into a Tree uses its ordinary stable identity and gives it
  the root-to-target IDs. Keep loaded branches available across a collapse,
  within the snapshot budget. Bring the target row into its panel with the
  smallest scroll. Keep the old frame interactive while a missing level
  loads, and reuse that reply when rechecking the visible tree. A direct
  entry keeps the ordinary default depth or the user's saved expansion.
  [FB-0246](../../../docs/feedback.md#fb-0246), [FB-0247](../../../docs/feedback.md#fb-0247).
- Whole-tree controls (expand/collapse all) are view controls: one icon-only
  toggle whose icon and name follow the state (open everything while anything
  is collapsed, close everything once all is open or a cap stopped the
  opening), on the right of the same command row a list uses (its height, separator and
  shadow over the scrolling content, its collapse rules), never a separate
  unstyled row. The tree content is the only scroller below the bar
  ([FB-0191](../../../docs/feedback.md#fb-0191)).
- Tree rows read like grid rows: the grid's row height and one ellipsized
  line, stripes in displayed order with the grid's alternate token (never
  `:nth-child` on nested markup; restripe after every expansion), and the
  connector lines and +/- boxes drawn by CSS on the native toggle, so clicks,
  keys and ARIA stay native. The selected row is the grid's cursor row of the
  skin. A folder's motion moves only its children (sliding under its row, a
  copy when the vendor removes them at once), never clips the row or its
  connector, and starts before the vendor's redraw is painted. Stripes and lines are on by default and each can
  be switched off per tree ([FB-0193](../../../docs/feedback.md#fb-0193)).
- A list-wide mode is a two-state command of the list's own toolbar whose state
  belongs to the view identity, not to the scope it is mounted with, so a host
  that swaps the scope keeps it ([FB-0159](../../../docs/feedback.md#fb-0159)).

## Card and detail rules

- A media or static image slot shows the native spinner only while real image
  bytes load and decode; a missing or pending thumbnail keeps its type icon
  static. End busy on success or failure, including cached renders and lazy
  rows detached and reattached by the widget. Hide the fallback icon beneath
  a decoded transparent image, preserve the slot's accessible name and respect
  reduced motion ([media loading](../../../docs/workspaces.md#media-columns-tiles-row-height-and-search)).

- Render cards with the native DataView. Choose a readable minimum width and
  let the framework determine columns from the available panel; the 61ade
  workspace default targets roughly 340 px columns and one column on mobile.
  Records of long text (notes, comments, messages) declare cards only and one
  column (`modes: ["cards"]`, `cardColumns: 1`; the `ListView` option wins
  over the view's) instead of a project layout; with one offered mode there
  is no view switch and a kept other choice is ignored, not overwritten
  ([FB-0169](../../../docs/feedback.md#fb-0169)).
  Every card in a row has equal border-box width, wraps long unbroken text, and
  remains readable in all themes.
- Pictures of one shape (video covers, book covers, product photos) get their
  tile shape from the list's `tileRatio` (`16/9`, `2/3`; the `ListView`
  option wins over the view's), never from project CSS on the tile slot.
  Every slot kind takes it, so a row stays aligned, and the picture keeps its
  `cover`/`contain` fit ([tile ratio](../../../docs/workspaces.md#tile-ratio),
  [FB-0307](../../../docs/feedback.md#fb-0307)).
- Hovering a card or tile never moves or resizes it or its content (no
  transform, size or border-width change): signal it with the edge colour, an
  outer shadow or an overlay ([FB-0189](../../../docs/feedback.md#fb-0189)).
- Child-list buttons overlay existing media without increasing item height:
  upper right on cards, full width along the bottom on tiles. Cards without
  media retain the footer button ([FB-0144](../../../docs/feedback.md#fb-0144)).
  The button and the record's activation go to the same place: with a `page`
  activation the button opens the child page, not a window; navigating away
  to a page keeps the parent list's position for Back
  ([FB-0219](../../../docs/feedback.md#fb-0219)).
- Cards/details use the same authorized fields as the record contract. Details
  fetch a fresh ACL-checked record; secrets, technical revision/ACL metadata,
  and denied fields stay absent. Fields omitted from the grid may be included
  when they are readable in the record response.
- Details beside an edit form of the same record are tabs of one panel
  (`Tabs` or a `PageLayout` `tabs` branch), never a hand-built tab row; leaving
  unsaved input asks first, and a discarded form is recreated with the stored
  values on the next opening ([FB-0145](../../../docs/feedback.md#fb-0145)).
  When both should be visible at once in a tall column, use sections of one
  panel (`Accordion` or a `PageLayout` `accordion` branch with `multiple`),
  never hand-built collapsible markup ([FB-0148](../../../docs/feedback.md#fb-0148)).
- Card editing is not a second save system. Editable text/select/textarea opens
  the native editor and uses the same revision, validation, cross-field checks,
  ACL, transaction, and audit path as grid/form editing. Read-only values stay
  text; checkbox changes may be direct only when the field and row are writable.
  Closing discards drafts and another edit cannot overtake an active save.
- Preserve the visible record, not a grid pixel offset, when switching between
  grid and cards with different row heights. Same-view live updates retain the
  user's scroll position and open drafts. A double-click opens details/editing
  without stealing display-text selection from inputs or editable content.

## Interaction, accessibility, and feedback

- Use native keyboard/focus behavior and explicit accessible names for every
  row mark, editor, sort state, tree node, view switch, and action. Test after
  asynchronous redraw, live refresh, mode switches, and responsive toolbar
  replacement, not only on an initial fast response.
- Size every form or details window with the shared `fitWindow` (content-fitted,
  capped at the application's `windowMaxHeight` (800 px by default) and the
  viewport unless the window passes `maxHeight`, remeasured after validation;
  a framework default taken from one screen is an application setting,
  [FB-0225](../../../docs/feedback.md#fb-0225)). A taller form scrolls between the fixed window
  header and its action row, which sticks to the window's lower edge; never
  let the buttons scroll away or build a second button bar for them. Never
  give a control a fixed pixel height in a window that can be larger than its
  content: a Form textarea takes the extra height when the window is capped or
  enlarged, so no empty band remains below the actions (FB-0058,
  [FB-0177](../../../docs/feedback.md#fb-0177)).
- Group a long form with declared field sections, never with hand-made
  headings or fieldsets: framed panels, collapsible (the accordion look) for
  optional groups, fixed (`sectionCollapsible: false`) for fields that must
  always show; prefer putting every field of a sectioned form in a section.
  The same sections group the cards and details: framed groups side by side
  by the available width, a long text outside the sections below them across
  the width ([FB-0177](../../../docs/feedback.md#fb-0177)) or where its
  declared `column.placement` puts it: at its place as a row, or as a group
  of its own titled by its label ([FB-0225](../../../docs/feedback.md#fb-0225)). Groups in one row
  have equal outer heights with content at the top, using CSS stretch rather
  than height observers. Expose column sizing and ratios through the shared
  presentation's CSS properties, with stacking based on the record's own
  width ([FB-0186](../../../docs/feedback.md#fb-0186)). In the details a
  media field alone in a section shows the heading and the media without a
  repeated label row; a record page that shows a record's data beside its
  image declares the image's details width on that field and keeps a long
  text below the groups, the details scrolling as a whole
  ([FB-0218](../../../docs/feedback.md#fb-0218)). A page that puts a
  record's parts into regions of their own divides the panel with `inner`
  and gives each `RecordDetails` its `fields`; it gets no framework
  presentation of its own ([FB-0223](../../../docs/feedback.md#fb-0223)).
  When opening a section must not resize the window, the action declares
  accordion sections
  (`formSections: 'accordion'`): the `Accordion` component's header and fixed
  geometry inside the one form, never one form per `Accordion` section
  ([FB-0178](../../../docs/feedback.md#fb-0178)). A long text or a file that
  forms a section alone declares `sectionFill`: the header is its visible
  name and the open section is the input, never a repeated label inside the
  section ([FB-0181](../../../docs/feedback.md#fb-0181)).
- Keep small panel controls named and pinned in the native command bar
  (`iconOnly`, `pinned`). For whole-tree expansion use the single stateful
  toggle described under Tree rules; [FB-0191](../../../docs/feedback.md#fb-0191)
  supersedes the two-button choice in [FB-0177](../../../docs/feedback.md#fb-0177).
- Open a file or document (text editor, image viewer, video player) in a
  document window: one Layout fills the Window, a native Toolbar row holds its
  commands (at least Save for an editable document, with Ctrl+S) and state, and
  the content cell takes every size the window gets, including native full
  size. Closing the window is the cancel and asks about unsaved changes
  (FB-0058).
- Keep Cancel beside Save (or the operation label) for every editable form and
  discard unsubmitted values on Cancel/close. Do not make a user confirm merely
  to press a second button that starts the same field-free action. Confirm only
  declared meaningful risk; report successful actions and secret reveals with a
  non-blocking toast.
- Keep loading, empty, denied, validation, conflict, and server-error states
  explicit. No list, region, tab, or section is a bare blank area: a list
  shows a delayed loading indicator and tells "no records" from "no match for
  the filters or search", and a region without content shows a placeholder
  (its waiting hint, or busy while content is known to be coming); a region
  whose content is about to change is marked with `busy(id, on)`. Nothing
  there is a blank surface with a centred picture above the text; data still
  on its way is loading, never an empty message. All of it comes from
  the framework's one status element; a page builds no overlay or hint
  element of its own ([FB-0185](../../../docs/feedback.md#fb-0185)). This
  binds the framework's own components too: a tree, diagram, job view or any
  new surface puts its loading, empty and failure states in `CellStatus` over
  its Layout cell, never in its own text node, `<p>`, notice markup, data
  attribute with CSS `content`, or spinner
  ([FB-0288](../../../docs/feedback.md#fb-0288)). Do not
  replace an authorization or validation failure with an empty grid, tree or
  card; a failed load says that the items are not available.
- Localize all visible text and accessible descriptions; theme colors and focus
  indicators through the existing token system. Never use a glyph, color, or
  hover affordance as the only meaning.

### Framework pieces before own widgets

- These framework pieces replace a project's own widget
  ([FB-0250](../../../docs/feedback.md#fb-0250)):
  - files attached to something being written: `Attachments`, not chips over `upload:*` events or a submenu;
  - one blocking operation: `app.ui.progress`, not a window without its close button, `progressShow()` or an own `beforeunload`;
    one the user may stop: its `stop` command, not an own modal window with `Steps` and a stop `CommandBar`
    ([FB-0305](../../../docs/feedback.md#fb-0305));
  - phases: `Steps`, not a `dhx.List`;
  - a value that must stay current: `app.live.watch` on a record resource, not a timer;
  - a copy button: `app.ui.copy`;
  - a composer: `app.ui.submitKeys`;
  - a non-modal window: stays below the menu row by itself.
- Skins recolour panel headers and tab rows with `--blade-panel-header` and
  `--blade-tab-row`, never by painting Suite classes.

## Implementation and verification loop

Follow the project chain: concrete need → framework gap → smallest reusable
adapter/extension → independent synthetic demo → focused PHP/type/browser
checks → usage/feedback update → consumer integration. Inspect the affected
test group before editing and preserve existing changes.

At minimum, verify the behavior that changed across:

- authorized/denied rows, fields, roots, child loads, actions, and live events;
- server sort/filter, cursor bounds, stale responses, duplicate-free scrolling,
  and grid/card/tree state restoration;
- keyboard/focus and accessible attributes after slow async data;
- desktop, narrow/mobile, all supported themes, long text, empty/error states,
  and the native toolbar/menu geometry;
- inline/card/form edits, revision conflicts, validation, cancel, confirmation,
  marks, details, and partial bulk outcomes where applicable.

Use the managed project URL and the declared browser wrapper. Do not start an
ad-hoc server or claim a visual check from a build alone. Keep task-only
fixtures, screenshots, traces, and scratch tests in the declared temporary
area and remove them after verification unless explicitly retained.

## Teach the skill from accepted evidence

When user testing or a review yields a reusable rule, add the smallest
generalized statement to this skill or its [accepted-rule ledger](references/accepted-rules.md),
with the feedback/decision link and the scope or limitation. Do not promote a
consumer preference, one-off pixel fix, or unverified proposal to a universal
rule. If a rule changes, update the old statement and remove its superseded
copy from agent prompts/markup; keep the public runtime behavior and evidence
in the relevant topic guide. Record unresolved interpretation as an open
question instead of teaching it as fact.

The skill is the agent-facing home for reusable design decisions. The
[workspace guide](../../../docs/workspaces.md), [usage guide](../../../docs/usage.md),
and [feedback log](../../../docs/feedback.md) remain the evidence and public
integration references; do not copy their entire API or test history here.
