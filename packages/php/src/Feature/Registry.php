<?php
declare(strict_types=1);
namespace Blade\Feature;
final class Registry
{
    private array $actions = [];
    /** @var array<string, View> by view id, in declaration order */
    private array $views = [];
    /** @var array<string, string> embedded child view id => parent view id (no menu entry of its own) */
    private array $embedded = [];
    /** @var array<string, ViewKindProvider> */
    private array $kinds;
    private ViewKindProvider $generic;
    private array $fields = [];
    private array $media = [];
    private array $usages = [];
    private array $tenantScoped = [];
    /** @var array<string, array<string, array>> count fields per resource (SqlResource `counts`, FB-0173) */
    private array $counts = [];
    /** @var array<string, DelegationScope> delegated access per resource (SqlResource `delegation`, FB-0180) */
    private array $delegations = [];
    /** @var array<string, string> menu icon per declared view group label (docs/shell.md#menu-group-icons) */
    private array $groupIcons = [];
    public function __construct()
    {
        $meta=new ViewMetadata($this);
        $this->kinds=['list'=>new ListViewKind($this,$meta),'files'=>new FileViewKind($this,$meta),'diagram'=>new DiagramViewKind($this,$meta),'calendar'=>new CalendarViewKind($this,$meta)];
        $this->generic=new GenericViewKind($meta);
    }
    public function registerFields(string $resource, array $fields): void { Field::checkSections($fields, true); $this->fields[$resource] = array_column($fields, null, 'name'); }
    public function fields(string $resource): array { return $this->fields[$resource] ?? []; }
    /** Count fields of $resource (name => {resource, match, filters?, on?}); checked against the counted resource by checkViews(). */
    public function counts(string $resource, array $counts): void { $this->counts[$resource] = $counts; }
    public function countFields(string $resource): array { return $this->counts[$resource] ?? []; }
    /** Binds the delegated access of $resource (SqlResource::register); one per resource. */
    public function delegate(string $resource, DelegationScope $scope): void
    {
        if (isset($this->delegations[$resource])) throw new \InvalidArgumentException('Duplicate delegation: '.$resource);
        $this->delegations[$resource] = $scope;
    }
    /** The DelegationScope of $resource, or null when it declares no delegated access. */
    public function delegation(string $resource): ?DelegationScope { return $this->delegations[$resource] ?? null; }
    public function add(Action $action): void
    {
        $key=$action->resource.'.'.$action->name;
        if(isset($this->actions[$key])) throw new \InvalidArgumentException('Duplicate action');
        Field::checkSections($action->fields);
        $this->actions[$key]=$action;
    }
    public function get(string $resource, string $action): Action { return $this->actions[$resource.'.'.$action] ?? throw new Failure('Ismeretlen művelet.',404); }
    public function all(): array { return array_values($this->actions); }
    /** Stored `file` fields of every action naming $resource.$action as their `upload` (FB-0167); one per field name. */
    public function storedFileFields(string $resource, string $action): array
    {
        $out=[];
        foreach($this->actions as $candidate)foreach($candidate->fields as $field)if($field->stored()&&$field->fileAction('upload')===[$resource,$action])$out[$candidate->resource.'.'.$field->name]=$field;
        return array_values($out);
    }
    /**
     * Marks $resource as tenant-scoped. Only adapters that apply the tenant to every read and write call this
     * (SqlResource with a tenant column); the executor and views then refuse the resource without an active tenant.
     * $shared: the tenant column value of shared rows (FB-0175), read by every tenant and written only without a tenant
     * by an actor holding one of the $sharedRoles keys (realm()).
     */
    public function scopeToTenant(string $resource, ?string $shared = null, array $sharedRoles = [], bool $singleton = false): void { $this->tenantScoped[$resource] = ['shared' => $shared, 'roles' => $sharedRoles, 'singleton' => $singleton]; }
    public function tenantScoped(string $resource): bool { return isset($this->tenantScoped[$resource]); }
    /** Whether $resource is one record per tenant (FB-0258): its ACL object is the active tenant's key. */
    public function tenantSingleton(string $resource): bool { return $this->tenantScoped[$resource]['singleton'] ?? false; }
    /**
     * Tenant realm of $ctx on $resource: null for a resource without tenant scope, otherwise `read` (the tenant column
     * values $ctx reads), `write` (the value it creates and changes rows in) and `shared` (the declared shared value or
     * null). With an active tenant: its rows and the shared rows (FB-0175) are read, its own rows written. Without one, an
     * actor holding a declared shared role reads and writes the shared rows only. Anyone else fails closed (403).
     */
    public function realm(Context $ctx, string $resource): ?array
    {
        $scope=$this->tenantScoped[$resource]??null;
        if($scope===null)return null;
        $shared=$scope['shared'];
        if($ctx->tenant!==null){
            if($ctx->tenant===$shared)throw new \LogicException("The shared tenant value of $resource is a tenant id.");
            return ['read'=>$shared===null?[$ctx->tenant]:[$ctx->tenant,$shared],'write'=>$ctx->tenant,'shared'=>$shared];
        }
        if($shared!==null&&$ctx->acl->holds($ctx->actor->id,$scope['roles']))return ['read'=>[$shared],'write'=>$shared,'shared'=>$shared];
        throw new Failure('Nincs aktív tenant.',403);
    }
    /** Whether $ctx may use $resource at all as far as tenancy goes (realm() without the failure). */
    public function tenantReady(Context $ctx, string $resource): bool
    {
        try{$this->realm($ctx,$resource);return true;}catch(Failure){return false;}
    }
    /** Media lookup for `column.media` fields naming $resource; one source per resource. */
    public function media(string $resource, MediaSource $source): void
    {
        if(!preg_match('/^[a-z][a-z0-9_.-]*$/D',$resource)||isset($this->media[$resource]))throw new \InvalidArgumentException('Invalid or duplicate media source.');
        $this->media[$resource]=$source;
    }
    public function mediaSource(string $resource): ?MediaSource { return $this->media[$resource] ?? null; }
    /** References to objects of $resource (several providers per resource); its delete actions preview and clear them. */
    public function usage(string $resource, UsageProvider $provider): void
    {
        if(!preg_match('/^[a-z][a-z0-9_.-]*$/D',$resource)||in_array($provider,$this->usages[$resource]??[],true))throw new \InvalidArgumentException('Invalid or duplicate usage provider.');
        $this->usages[$resource][]=$provider;
    }
    /** @return list<UsageProvider> */
    public function usageProviders(string $resource): array { return $this->usages[$resource] ?? []; }
    /**
     * Adds $view (docs/toolkit.md#views). Checks the actions of its resource, the record resource's `get` (record views:
     * project kinds only) and the kind provider's validation. A second declaration of the same id throws: give the
     * other view its own `id`, or change the declared one with updateView().
     */
    public function addView(View $view): View
    {
        $this->check($view);
        if(isset($this->views[$view->id]))throw new \InvalidArgumentException('Duplicate view id: '.$view->id);
        $this->views[$view->id]=$view;
        return $view;
    }
    /**
     * Changes the declared view of the same id to $view, for example `updateView($registry->viewById('x')->with(icon:
     * 'bi bi-key'))` after SqlResource::register(). The id must exist, kind and resource stay, and the result is
     * validated like a declaration. The menu position, the sub-view attached with subview(), the tree attached with
     * tree() and the embedded state stay (`subview` and `tree` options of $view are ignored).
     */
    public function updateView(View $view): View
    {
        $current=$this->views[$view->id]??throw new \InvalidArgumentException('Unknown view: '.$view->id);
        if($view->kind!==$current->kind||$view->resource!==$current->resource)throw new \InvalidArgumentException('A view update keeps the kind and resource: '.$view->id);
        $options=$view->options;unset($options['subview'],$options['tree']);
        $this->check($view=$view->with(options:$options));
        if(isset($current->options['tree']))$view=$view->with(options:[...$view->options,'tree'=>$current->options['tree']]);
        $subview=$current->options['subview']??null;
        if($subview!==null){
            if($options['singleton']??false)throw new \InvalidArgumentException('Sub-views need two list views.');
            $view=$view->with(options:[...$view->options,'subview'=>$subview]);
            $this->pageActivation($view,$subview['child']===$view->id||isset($this->embedded[$subview['child']]));
        }
        return $this->views[$view->id]=$view;
    }
    private function check(View $view): void
    {
        $provider=$this->provider($view->kind);
        foreach($view->actions as $action){
            $a=$this->get((string)$view->resource,$action);
            if($a->enabledWhen==='attention'&&($view->kind!=='list'||$view->attention===null))throw new \InvalidArgumentException('An attention-enabled command needs a list with attention: '.$view->id);
        }
        if($view->record!==null&&(in_array($view->kind,View::BUILTIN_KINDS,true)||!isset($this->actions[$view->record.'.get'])))throw new \InvalidArgumentException('A record view needs a project kind and the get action of its record resource: '.$view->id);
        if($view->recordTitle!==null&&(!($field=$this->fields($view->record)[$view->recordTitle]??null)||$field->secret||$field->scopeOnly||$field->type==='password'))throw new \InvalidArgumentException('Unknown record title field of '.$view->id.': '.$view->recordTitle);
        // `parent` (View): a non-secret select, number or text field of the record resource, like a sub-view's field; its
        // view is checked by checkViews().
        if($view->parent!==null&&(!($field=$this->fields($view->record)[$view->parent['field']]??null)||!in_array($field->type,['select','number','text'],true)||$field->secret))throw new \InvalidArgumentException('Invalid parent field of '.$view->id.': '.$view->parent['field']);
        $provider->validate($this,$view);
        if($view->attention!==null)$this->attention($view);
    }
    /** Attention filters name filterable fields of the view's resource (not secret, textarea, multiselect or media) with a valid value. */
    private function attention(View $view): void
    {
        $fields=$this->fields((string)$view->resource);
        foreach($view->attention['filters'] as $name=>$value){
            $field=$fields[$name]??null;
            if(!self::filterable($field,$value)||isset($this->counts[(string)$view->resource][$name]))throw new \InvalidArgumentException('Invalid view attention filter: '.$view->id.'.'.$name);
        }
    }
    /** A fixed exact filter value of a filterable field (not secret, scope-only, stored, media, a time range; text, select, checkbox or number). */
    public static function filterable(?Field $field,mixed $value): bool
    {
        return $field&&is_string($value)&&!$field->secret&&!$field->scopeOnly&&!$field->timeRange&&!$field->stored()&&in_array($field->type,['text','select','checkbox','number'],true)&&$field->media()===null
            &&!($field->type==='checkbox'&&!in_array($value,['0','1'],true))&&!($field->type==='number'&&!ctype_digit($value));
    }
    /** `activate: 'page'` needs a child view with its own page: another resource's view kept in the menu (also checkViews()). */
    private function pageActivation(View $parent,bool $withoutPage): void
    {
        if($withoutPage&&in_array('page',ListViewKind::targets($parent->options['activate']??null),true))throw new \InvalidArgumentException('A page activation needs a sub-view with embed: false.');
    }
    /** Server side of the project kind $kind (dotted); a kind without one uses GenericViewKind. Register it before its views. */
    public function kind(string $kind, ViewKindProvider $provider): void
    {
        if(!preg_match(View::ID,$kind)||!str_contains($kind,'.')||isset($this->kinds[$kind]))throw new \InvalidArgumentException('Invalid or duplicate view kind: '.$kind);
        foreach($this->views as $view)if($view->kind===$kind)throw new \InvalidArgumentException('Register the view kind before its views: '.$kind);
        $this->kinds[$kind]=$provider;
    }
    public function provider(string $kind): ViewKindProvider
    {
        return $this->kinds[$kind] ?? (str_contains($kind,'.')&&preg_match(View::ID,$kind)?$this->generic:throw new \InvalidArgumentException('Unknown view kind: '.$kind));
    }
    /** @return list<View> in menu order */
    public function views(): array { return array_values($this->views); }
    public function viewById(string $id): ?View { return $this->views[$id] ?? null; }
    /** Sets or replaces the menu icon (`bi bi-<name>`) of the declared view group $group (docs/shell.md#menu-group-icons). */
    public function groupIcon(string $group, string $icon): void
    {
        if(!in_array($group,array_column($this->views,'group'),true))throw new \InvalidArgumentException('A group icon needs a declared view group: '.$group);
        if(!preg_match('/^[a-zA-Z0-9_-]+(?: [a-zA-Z0-9_-]+)*$/D',$icon))throw new \InvalidArgumentException('Invalid group icon: '.$group);
        $this->groupIcons[$group]=$icon;
    }
    /** @return array<string, string> declared group label => icon */
    public function groupIcons(): array { return $this->groupIcons; }
    /** $id is another view's embedded sub-view: no menu entry and no top-level bootstrap entry of its own. */
    public function embedded(string $id): bool { return isset($this->embedded[$id]); }
    /**
     * Checks references between views once all are declared (JsonApplication, ApplicationDefinition and every
     * `Workspace::views()` call it): each `view:<id>` activation target names a record view of the list's resource, a
     * `page` activation's sub-view child still has its own page (a child changed to `menu: false` later is refused), and
     * a record view's `parent` view is a record view (of the Lookup's resource when the parent field's options are one).
     * A fixed Back target has its own address and needs no record ID.
     */
    public function checkViews(): void
    {
        // Count fields (FB-0173): the counted resource has an SQL list source; `match` names its queryable fields (scope-only
        // allowed), `filters` exact values of its filterable fields; none of them is a count field itself.
        foreach($this->counts as $resource=>$counts)foreach($counts as $name=>$count){
            $fields=$this->fields($count['resource']);$theirs=$this->counts[$count['resource']]??[];
            $bad=!(($this->actions[$count['resource'].'.list']??null)?->listSource instanceof ListSource);
            foreach($count['match'] as $match){$field=$fields[$match]??null;if(!$field||$field->secret||$field->stored()||in_array($field->type,['textarea','multiselect','password','file'],true)||isset($theirs[$match]))$bad=true;}
            foreach($count['filters']??[] as $filter=>$value)if(!self::filterable($fields[$filter]??null,$value)||isset($theirs[$filter]))$bad=true;
            if($bad)throw new \InvalidArgumentException('Invalid count field: '.$resource.'.'.$name);
        }
        foreach($this->views as $view){
            if($view->locationBackTarget!==null){
                $target=$this->views[$view->locationBackTarget]??null;
                if(!$target||!$target->menu||$target->record!==null||$this->embedded($target->id))throw new \InvalidArgumentException('Invalid Back target of '.$view->id.': '.$view->locationBackTarget);
            }
            if($view->parent===null)continue;
            $parent=$this->views[$view->parent['view']]??null;
            $lookup=($this->fields((string)$view->record)[$view->parent['field']]??null)?->references();
            if($parent?->record===null||($lookup!==null&&$lookup!==$parent->record))throw new \InvalidArgumentException('Unknown parent view of '.$view->id.': '.$view->parent['view']);
        }
        foreach($this->views as $view){
            if($view->kind!=='list')continue;
            $child=$view->options['subview']['child']??null;
            if($child!==null&&$child!==$view->id&&!($this->views[$child]->menu??true))$this->pageActivation($view,true);
            foreach(ListViewKind::targets($view->options['activate']??null) as $target){
                if(!str_starts_with($target,'view:'))continue;
                $record=$this->views[substr($target,5)]??null;
                if(!$record||$record->record!==$view->resource)throw new \InvalidArgumentException('Unknown record view target '.$target.' of '.$view->id);
            }
        }
    }
    /**
     * Checks the actions that stored file fields name (FB-0167) once every action is registered (ApplicationDefinition
     * and every `Workspace::views()` call it; a JSON module may name an action that PHP registers after the build): the
     * upload action has an UploadPolicy with a tempRoot and no fields, the `get` action is a GET action.
     */
    public function checkFileFields(): void
    {
        foreach($this->actions as $action)foreach($action->fields as $field){
            if(!$field->stored())continue;
            [$resource,$name]=$field->fileAction('upload');
            $upload=$this->actions[$resource.'.'.$name]??null;
            if(!$upload||!$upload->upload instanceof UploadPolicy||$upload->upload->tempRoot===''||$upload->fields)throw new \InvalidArgumentException('The upload action of a stored file field needs an UploadPolicy with a tempRoot and no fields: '.$resource.'.'.$name);
            $get=$field->fileAction('get');
            if($get!==null&&!($this->actions[$get[0].'.'.$get[1]]->get??false))throw new \InvalidArgumentException('The get action of a stored file field must be a GET action: '.implode('.',$get));
        }
    }
    /** Appends registered actions to the existing view $view (id), keeping every other view option and its sub-view. */
    public function appendViewActions(string $view, array $actions): void
    {
        $current=$this->views[$view]??throw new \InvalidArgumentException('Unknown view.');
        foreach($actions as $action){
            $a=$this->get((string)$current->resource,$action);
            if($a->enabledWhen==='attention'&&($current->kind!=='list'||$current->attention===null))throw new \InvalidArgumentException('An attention-enabled command needs a list with attention: '.$current->id);
        }
        $this->views[$view]=$current->with(actions:array_values(array_unique([...$current->actions,...$actions])));
    }
    /**
     * Adds the list view of $resource (kind `list`, id $id, default the resource; built by View::list()) and returns it.
     * $rowHeight (32–160 px, default 40), $tileMinWidth (120–480 px) and $tiles are list presentation only; absent keys keep the client defaults.
     * $tileRatio: the width/height of every tile's media slot, `W/H` of two integers 1–9999 between 1/4 and 4/1 (such as
     * `16/9` or `2/3`); absent: 4:3, 1:1 for an image.
     * $modes: the presentations the user may choose, distinct `table`, `cards`, `tiles` (tiles only when the view offers
     * them: $tiles or a media/static image column), the first one the start; one hides the `Nézet` menu. Absent: all.
     * $cardColumns: at most this many card columns (1–6; 1 is one card per row across the list). Not for a singleton.
     * $activate: what double-click and Enter on a record run, as the toolbar command of that name does: `details`,
     * `subview` (the full child list of that record, also at a count of 0), `page` (the child view's own page, kept by
     * `subview(…, embed: false)`, with its sub-view field filtered to the record; a window where the page is not
     * available), `view:<id>` (a record view whose `record` is $resource) or a record action of $actions (not
     * `create`, `get`, an upload or a collection action); or a per-row map `['field' => f, 'map' => [value => target,
     * '*' => default target]]` keyed by the string value of the non-secret field f. Absent: the update form, otherwise
     * the details. An activation the record or actor is not offered (ACL, `_actions`, no resolved sub-view, record view
     * not offered) opens the details.
     * $commands: project client commands (`app.commands` names, dotted, at most 20) on the list toolbar.
     * $guide: the view's guide text (View).
     * $menu: false offers the view without a menu entry or address of its own, for scoped `ListView`s in project pages (View).
     * $sort: `['field' => f, 'direction' => 'asc'|'desc']`, the first sort before the user picks one (default `id`
     * descending): `id` or a sortable field of the resource (not secret, a password, textarea or multiselect); not
     * with a manual order or a singleton.
     * $attention: a live count of the records matching `filters` on the view's menu entry, in a `tone` (View).
     * $available: Closure(Context): bool, whether the view is offered in this bootstrap (View).
     * $cellTooltips: body-cell value tooltips (default true); a column's boolean `tooltip` overrides it.
     */
    public function view(string $resource, string $title, array $columns, array $actions, bool $singleton = false, ?string $group = null, ?ViewLayout $layout = null, bool $rowNumbers = true, bool $selection = false, ?string $icon = null, bool $desktopOnly = false, bool $rowSelection = false, ?int $rowHeight = null, ?int $tileMinWidth = null, bool $tiles = false, string|array|null $activate = null, ?string $id = null, array $commands = [], ?string $guide = null, ?array $drop = null, bool $menu = true, ?array $sort = null, ?array $attention = null, ?array $modes = null, ?int $cardColumns = null, ?\Closure $available = null, ?array $emphasis = null, bool $cellTooltips = true, ?string $tileRatio = null): View
    {
        return $this->addView(View::list($resource,$title,$columns,$actions,$singleton,$group,$layout,$rowNumbers,$selection,$icon,$desktopOnly,$rowSelection,$rowHeight,$tileMinWidth,$tiles,$activate,$id,$commands,$guide,$drop,$menu,$sort,$attention,$modes,$cardColumns,$available,$emphasis,$cellTooltips,$tileRatio));
    }
    /**
     * Sub-view: every record of the $view list expands (grid sub-row or card) to the $child list filtered to
     * the records whose $field holds its id, as a compact preview (the full $child view opens in a window). $view and
     * $child are view ids (default: the resource). A $child of another resource is embedded by default (no menu entry
     * of its own; $embed false keeps it); a $child of the same resource is a hierarchy of $view itself (the child view's
     * own options are not used): its list shows the records without a parent ($field
     * empty, so $field is a select whose options include ''), each expands to its children, and the parent's toolbar
     * acts on a selected child. Reads and writes are ordinary, ACL-checked calls of $child; the filter is a scope of
     * the view, not an authorization. A preview fits its records up to 5–10 rows (by the viewport height), then
     * scrolls. $select false: the child's rows (preview and full window) never become the cursor record: no highlight
     * or keyboard cursor, no toolbar delegation, double-click and Enter open nothing and record actions leave the
     * child's toolbar; declared editable switch cells still save (for a list where only a flag is set, such as tenant
     * access). Declare both views first.
     */
    public function subview(string $view, string $child, string $field, bool $embed = true, bool $select = true): void
    {
        $parent=$this->views[$view]??null;$sub=$this->views[$child]??null;
        if(!$parent||!$sub||$parent->kind!=='list'||$sub->kind!=='list'||($parent->options['singleton']??false)||($sub->options['singleton']??false))throw new \InvalidArgumentException('Sub-views need two list views.');
        $same=$sub->resource===$parent->resource;
        $known=$this->fields((string)$sub->resource)[$field]??null;
        if(!$known||!in_array($known->type,['select','number','text'],true)||$known->secret||($same&&$known->type!=='select'))throw new \InvalidArgumentException('Invalid sub-view.');
        $this->pageActivation($parent,$same||$embed||!$sub->menu);
        $this->views[$view]=$parent->with(options:[...$parent->options,'subview'=>['child'=>$same?$view:$child,'field'=>$field,...($select?[]:['select'=>false])]]);
        if(!$same&&$embed)$this->embedded[$child]=$view;
    }
    /**
     * Tree navigation: the $view list gets a tree of the $tree list's records beside it, and shows only the records
     * whose $field holds the selected node's id (a scope of the view, not an authorization; a new record gets that
     * node). $tree is a list view of another resource with a hierarchy sub-view on itself (`subview($tree, $tree,
     * parent)`): its roots are the records with an empty parent field and a node's children load when it is expanded,
     * by the ordinary, ACL-checked `list` of that resource. $label (a readable text or select field of $tree) names a
     * node. The tree panel's toolbar runs the $tree view's actions on the selected node (a new one under it). $tree is
     * embedded: it has no menu entry of its own. Declare both views and the hierarchy first. $striped (alternating rows)
     * and $lines (connecting lines with +/- boxes) set the tree's look (docs/toolkit.md#tree-presentation).
     */
    /**
     * Node icons (docs/toolkit.md#tree-icons): `$iconField` names an icon column (`column.presentation: icon`) of the node
     * view whose value is each node's icon; `$icon` (`bi bi-<name>`) is every other node's, in place of the folder glyph.
     */
    public function tree(string $view, string $tree, string $field, string $label, bool $striped=true, bool $lines=true, ?string $icon=null, ?string $iconField=null): void
    {
        $list=$this->views[$view]??null;$nodes=$this->views[$tree]??null;
        $invalid=new \InvalidArgumentException('Invalid tree navigation.');
        if(!$list||!$nodes||$list->kind!=='list'||$nodes->kind!=='list'||($list->options['singleton']??false)||$list->resource===$nodes->resource||isset($list->options['tree']))throw $invalid;
        $hierarchy=$nodes->options['subview']??null;
        if(!$hierarchy||$hierarchy['child']!==$tree)throw $invalid;
        $known=$this->fields((string)$list->resource)[$field]??null;$name=$this->fields((string)$nodes->resource)[$label]??null;
        if(!$known||!in_array($known->type,['select','number','text'],true)||$known->secret||!$name||!in_array($name->type,['text','select'],true)||$name->secret)throw $invalid;
        if($icon!==null&&!preg_match('/^(?:dxi dxi-|bi bi-)[a-z0-9-]+$/D',$icon))throw $invalid;
        $glyph=$iconField!==null?$this->fields((string)$nodes->resource)[$iconField]??null:null;
        if($iconField!==null&&(!$glyph||($glyph->column['presentation']??null)!=='icon'||!in_array($iconField,array_column($nodes->options['columns']??[],'id'),true)))throw $invalid;
        $this->views[$view]=$list->with(options:[...$list->options,'tree'=>['view'=>$tree,'field'=>$field,'label'=>$label,...($striped?[]:['striped'=>false]),...($lines?[]:['lines'=>false]),
            ...($icon!==null?['icon'=>$icon]:[]),...($iconField!==null?['iconField'=>$iconField]:[])]]);
        $this->embedded[$tree]=$view;
    }
    /** File manager view (kind `files`): `$files` is browser configuration only (mounts, limits); handlers stay server-side. */
    public function fileManager(string $resource, string $title, array $actions, array $files, ?string $group = null, ?string $icon = null, bool $desktopOnly = false, ?string $id = null, ?string $guide = null): View
    {
        return $this->addView(new View($id??$resource,'files',$title,$resource,actions:$actions,options:$files,group:$group,icon:$icon,desktopOnly:$desktopOnly,guide:$guide));
    }
    /** Diagram view (kind `diagram`): `$diagram` is browser configuration only (palette, link types, limits). */
    public function diagram(string $resource, string $title, array $actions, array $diagram, ?string $group = null, ?string $icon = null, bool $desktopOnly = false, ?string $id = null, ?string $guide = null): View
    {
        return $this->addView(new View($id??$resource,'diagram',$title,$resource,actions:$actions,options:$diagram,group:$group,icon:$icon,desktopOnly:$desktopOnly,guide:$guide));
    }
    /** Calendar view (kind `calendar`): `$fields` are the extra event fields, `$calendar` browser configuration only (views, hours, limits). */
    public function calendar(string $resource, string $title, array $actions, array $fields, array $calendar, ?string $group = null, ?string $icon = null, bool $desktopOnly = false, ?string $id = null, ?string $guide = null): View
    {
        return $this->addView(new View($id??$resource,'calendar',$title,$resource,actions:$actions,options:[...$calendar,'fields'=>$fields],group:$group,icon:$icon,desktopOnly:$desktopOnly,guide:$guide));
    }
    /** The registered sub-view of the view $view (`child` resource, `field`, optional `select`) or null. */
    public function subviewOf(string $view): ?array
    {
        $subview=$this->views[$view]->options['subview'] ?? null;
        return $subview?[...$subview,'child'=>(string)$this->views[$subview['child']]->resource]:null;
    }
    /**
     * List reads and watches name a resource, not a view. Only attach a count when its list views with a
     * sub-view agree on the child view and link field. The child view determines any hierarchy root filter.
     * @return array{child: View, field: string}|null
     */
    public function subviewForResource(string $resource): ?array
    {
        $result=null;
        foreach($this->views as $view){
            if($view->kind!=='list'||$view->resource!==$resource||!isset($view->options['subview']))continue;
            $sub=$view->options['subview'];
            $candidate=['child'=>$this->views[$sub['child']],'field'=>$sub['field']];
            if($result!==null&&$result!==$candidate)return null;
            $result=$candidate;
        }
        return $result;
    }
}
