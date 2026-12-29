<?php
declare(strict_types=1);
namespace Blade\Feature;

/**
 * One view of an application (docs/toolkit.md#views), added with `Registry::addView`; the built-in builders
 * `Registry::view/fileManager/diagram/calendar` (and `SqlResource::register`) create Views of the built-in kinds.
 *
 * $id: unique per application, `[a-z][a-z0-9_.-]*`; the built-in builders default it to the resource.
 * $kind: `list`, `files`, `diagram`, `calendar`, or a project kind containing a dot (`demo.playlist-preview`), which
 *   a project module registers in the browser (`app.kinds`).
 * $resource: ACL resource whose $actions the view uses; null for a view without actions.
 * $record: resource of the record a record view opens for; the client resolves the row through its `get` action (ACL,
 *   field ACL, tenant). Offered only with that `get` offered to the actor; only project kinds accept it (P2).
 * $actions: action names of $resource; their existence is checked when the view is added to a Registry.
 * $options: the kind's declaration. Built-in kind providers read their own keys (which may be server-side objects
 *   such as ViewLayout or Field) and emit browser metadata only; the generic provider of a project kind sends the
 *   options verbatim after a JSON-safety and size check, so they must never hold backend-only data.
 * $open: `page` (workspace, menu entry, address) or `window` (a framework document window, no history entry).
 * $guide: what the user sees and can do in the view (plain text, localized; blank lines separate paragraphs, at most
 *   4000 characters). The shell automatically shows it in a closable window once per user and browser profile.
 *   The `Útmutató` control shows it again on request. ApplicationDefinition `guides` sets it by view id.
 * $menu: false offers the view (bootstrap, `app.viewDefinition`, a scoped `ListView` in a project page) without a menu
 *   entry; the address `#view=<id>` and `app.navigate` refuse it like an unknown view. Only a list view that is not a
 *   singleton and has no guide (it never opens as a page) may leave the menu; a record view has no entry anyway.
 * $attention: `['filters' => [field => value, …], 'tone' => 'warning'|'danger'|'primary']` (tone default `warning`):
 *   the view's menu entry shows how many records of its list match these filters for the actor (the ordinary,
 *   ACL-checked list read, kept current by the live channel) as a badge in that tone; zero shows the plain entry.
 *   Only a list view with a menu entry that is not a singleton; 1–8 filters of the resource's filterable fields
 *   (Registry checks them). Optional `'label' => '{count} új'` (FB-0212): the counted state in the entry's accessible
 *   name, a translatable message holding `{count}` once (default the framework's `{count} függőben`).
 * $available: `Closure(Context): bool`, evaluated on the server for each bootstrap after the tenant check (the Context
 *   carries the actor, the active tenant and the database) and never serialized; false leaves the view out of the
 *   bootstrap as if it were not declared: no menu entry (an emptied group disappears), no `#view=` address,
 *   `app.navigate` or `app.viewDefinition`, no attention count, no sub-view, `page` or tree that needs it, and an
 *   embedded sub-view of it goes with it. For runtime state of the tenant or actor such as a service a tenant switched
 *   off (docs/workspaces.md#view-availability). Presentation only: the view's actions stay governed by ACL and the
 *   resource's own guards. Null: always available.
 * $recordTitle: a record view only: the field of the $record resource whose value in the resolved row names the record
 *   in the shell's location bar (docs/shell.md#location-bar); Registry checks that it is a readable, non-secret field.
 *   Null, a field the actor may not read or an empty value: the view's title.
 * $parent: a record view only: `['field' => f, 'view' => v]`, the record's parent (docs/shell.md#location-bar). f is a
 *   non-secret select, number or text field of the $record resource that holds the parent's id, v a record view, whose
 *   record resource is the parent's; a select whose options are a Lookup must be one of that resource. Registry checks
 *   both. The location bar resolves the parent records from the row through `get` (recursively when v declares a
 *   parent), shows them before this record and starts at the menu path of the topmost one resolved, which also carries
 *   the menu marker (none resolved: this view's own). Null: no parent.
 * $locationBar: false: the view's page shows no location bar (docs/shell.md#location-bar-off), whatever its path or
 *   `setLocation` levels; any kind, also through `Registry::updateView($view->with(locationBar: false))`.
 * $locationBack: true or false shows or leaves out the location bar's Back button on this view's page
 *   (docs/shell.md#location-bar-back); null follows `ApplicationDefinition::$locationBack`.
 * $locationIcons: true or false shows or leaves out the icons of the location bar's levels on this view's page
 *   (docs/shell.md#location-bar-icons); null follows `ApplicationDefinition::$locationIcons`.
 */
final readonly class View
{
    public const ID = '/^[a-z][a-z0-9_.-]*$/D';
    public const BUILTIN_KINDS = ['list', 'files', 'diagram', 'calendar'];

    /** @param list<string> $actions */
    public function __construct(
        public string $id,
        public string $kind,
        public string $title,
        public ?string $resource = null,
        public ?string $record = null,
        public array $actions = [],
        public array $options = [],
        public ?string $group = null,
        public ?string $icon = null,
        public bool $desktopOnly = false,
        public string $open = 'page',
        public ?string $guide = null,
        public bool $menu = true,
        public ?array $attention = null,
        public ?\Closure $available = null,
        public ?string $recordTitle = null,
        public ?array $parent = null,
        // Legacy argument (FB-0224), accepted and ignored.
        public ?string $location = null,
        public bool $locationBar = true,
        public ?bool $locationBack = null,
        public ?bool $locationIcons = null,
        /** A different view with its own address and no required record ID. Null uses browser history. */
        public ?string $locationBackTarget = null,
    ) {
        if (!preg_match(self::ID, $id)) throw new \InvalidArgumentException('Invalid view id.');
        if ($locationBackTarget !== null && ($locationBackTarget === $id || !preg_match(self::ID, $locationBackTarget))) throw new \InvalidArgumentException('Invalid Back target of '.$id.': '.$locationBackTarget);
        if (!preg_match(self::ID, $kind) || (!in_array($kind, self::BUILTIN_KINDS, true) && !str_contains($kind, '.'))) throw new \InvalidArgumentException('Invalid view kind: '.$id);
        if (trim($title) === '' || ($group !== null && trim($group) === '')) throw new \InvalidArgumentException('Invalid view title: '.$id);
        foreach ([$resource, $record] as $name) if ($name !== null && !preg_match(self::ID, $name)) throw new \InvalidArgumentException('Invalid view resource: '.$id);
        if (!array_is_list($actions) || count(array_unique($actions)) !== count($actions) || ($actions && $resource === null)) throw new \InvalidArgumentException('Invalid view actions: '.$id);
        foreach ($actions as $action) if (!is_string($action) || !preg_match(self::ID, $action)) throw new \InvalidArgumentException('Invalid view actions: '.$id);
        if ($icon !== null && !preg_match('/^[a-zA-Z0-9_-]+(?: [a-zA-Z0-9_-]+)*$/D', $icon)) throw new \InvalidArgumentException('Invalid view icon: '.$id);
        if (!in_array($open, ['page', 'window'], true)) throw new \InvalidArgumentException('Invalid view open mode: '.$id);
        if (!$menu && ($kind !== 'list' || $record !== null || ($options['singleton'] ?? false) || $guide !== null)) throw new \InvalidArgumentException('Only a list view that is not a singleton and has no guide can leave the menu: '.$id);
        if ($attention !== null) self::checkAttention($id, $kind, $record, $options, $menu, $attention);
        if ($recordTitle !== null && ($record === null || !preg_match('/^[a-z_][a-z0-9_]*$/D', $recordTitle))) throw new \InvalidArgumentException('Only a record view can name its record title field: '.$id);
        if ($parent !== null && ($record === null || count($parent) !== 2 || !is_string($parent['field'] ?? null) || !preg_match('/^[a-z_][a-z0-9_]*$/D', $parent['field'])
            || !is_string($parent['view'] ?? null) || !preg_match(self::ID, $parent['view']))) throw new \InvalidArgumentException('Only a record view can declare a parent {field, view}: '.$id);
        if ($guide !== null && (trim($guide) === '' || mb_strlen($guide) > 4000 || str_contains($guide, "\0") || preg_match('//u', $guide) !== 1)) throw new \InvalidArgumentException('Invalid view guide: '.$id);
    }

    public const TONES = ['warning', 'danger', 'primary'];

    private static function checkAttention(string $id, string $kind, ?string $record, array $options, bool $menu, array $attention): void
    {
        $invalid = new \InvalidArgumentException('Invalid view attention: '.$id);
        if ($kind !== 'list' || $record !== null || !$menu || ($options['singleton'] ?? false)) throw new \InvalidArgumentException('Only a list view with a menu entry that is not a singleton can show attention: '.$id);
        if (array_diff(array_keys($attention), ['filters', 'tone', 'label']) || !in_array($attention['tone'] ?? 'warning', self::TONES, true)) throw $invalid;
        // `label` (FB-0212): the counted state in the accessible name, a translatable message holding `{count}` once.
        $label = $attention['label'] ?? null;
        if ($label !== null && (!is_string($label) || substr_count($label, '{count}') !== 1 || trim(str_replace('{count}', '', $label)) === '' || mb_strlen($label) > 100 || preg_match('/[\x00-\x1f\x7f]/', $label) || preg_match('//u', $label) !== 1)) throw $invalid;
        $filters = $attention['filters'] ?? null;
        if (!is_array($filters) || !$filters || count($filters) > 8 || array_is_list($filters)) throw $invalid;
        foreach ($filters as $field => $value) {
            if (!is_string($field) || !preg_match('/^[a-z_][a-z0-9_]*$/D', $field) || !is_string($value) || $value === '' || strlen($value) > 255 || str_contains($value, "\0")) throw $invalid;
        }
    }

    /**
     * The list view of $resource (kind `list`, id $id, default the resource) as Registry::view() declares it; see there
     * for the options. Not registered: for Registry::addView() or Registry::updateView().
     */
    public static function list(string $resource, string $title, array $columns, array $actions, bool $singleton = false, ?string $group = null, ?ViewLayout $layout = null, bool $rowNumbers = true, bool $selection = false, ?string $icon = null, bool $desktopOnly = false, bool $rowSelection = false, ?int $rowHeight = null, ?int $tileMinWidth = null, bool $tiles = false, string|array|null $activate = null, ?string $id = null, array $commands = [], ?string $guide = null, ?array $drop = null, bool $menu = true, ?array $sort = null, ?array $attention = null, ?array $modes = null, ?int $cardColumns = null, ?\Closure $available = null, ?array $emphasis = null, bool $cellTooltips = true, ?string $tileRatio = null): self
    {
        $options = ['columns' => $columns, 'singleton' => $singleton, 'layout' => $layout ?? new ViewLayout(), 'rowNumbers' => $rowNumbers, 'selection' => $selection, 'rowSelection' => $rowSelection,
            ...array_filter(['cellTooltips' => $cellTooltips ? null : false, 'rowHeight' => $rowHeight, 'tileMinWidth' => $tileMinWidth, 'tileRatio' => $tileRatio, 'tiles' => $tiles ?: null, 'modes' => $modes, 'cardColumns' => $cardColumns, 'activate' => $activate, 'commands' => $commands ?: null, 'drop' => $drop, 'sort' => $sort, 'emphasis' => $emphasis], static fn($v) => $v !== null)];
        return new self($id ?? $resource, 'list', $title, $resource, actions: $actions, options: $options, group: $group, icon: $icon, desktopOnly: $desktopOnly, guide: $guide, menu: $menu, attention: $attention, available: $available);
    }

    /** A copy with the given constructor arguments replaced, e.g. `$view->with(icon: 'bi bi-key')`. */
    public function with(mixed ...$changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }
}
