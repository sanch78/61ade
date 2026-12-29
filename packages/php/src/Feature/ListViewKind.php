<?php
declare(strict_types=1);
namespace Blade\Feature;

use Blade\I18n\Translator;

/**
 * Built-in kind `list` (`Registry::view`, `SqlResource::register`). Options: `columns`, `singleton`, `layout`
 * (ViewLayout), `rowNumbers`, `cellTooltips`, `selection`, `rowSelection`, optional `rowHeight`, `tileMinWidth`, `tileRatio`, `tiles`, `modes`, `cardColumns`, `activate`,
 * `commands` (project client commands of `app.commands`, docs/toolkit.md#registries), `sort` (the first sort), `emphasis` (emphasized rows);
 * `subview` is set only by `Registry::subview()`, `tree` only by `Registry::tree()`. Bootstrap options add `detailFields`, `filters`, `sortable`, `search` and `order` (manual order); `drop` (records dragged in from another list) is declared.
 */
final class ListViewKind implements ViewKindProvider
{
    private const OPTIONS = ['columns', 'singleton', 'layout', 'rowNumbers', 'cellTooltips', 'selection', 'rowSelection', 'rowHeight', 'tileMinWidth', 'tileRatio', 'tiles', 'modes', 'cardColumns', 'activate', 'commands', 'drop', 'sort', 'emphasis'];
    /** Most client commands one list declares. */
    private const COMMANDS = 20;
    private const TARGETS = ['details', 'subview', 'page'];
    /** Column option spellings configuration accepts beside the browser's camelCase ones (`ColumnMetadata`). */
    private const WIRE = ['image_base' => 'imageBase', 'alt_of' => 'altOf', 'media_of' => 'mediaOf', 'card_lines' => 'cardLines', 'details_width' => 'detailsWidth'];

    public function __construct(private Registry $registry, private ViewMetadata $meta) {}

    /** Every target named by an activation (a string or an `{field, map}` map). */
    public static function targets(string|array|null $activate): array
    {
        return is_array($activate) ? array_values(is_array($activate['map'] ?? null) ? $activate['map'] : []) : ($activate === null ? [] : [$activate]);
    }

    public function validate(Registry $registry, View $view): void
    {
        $o=$view->options;
        if(isset($o['subview']))throw new \InvalidArgumentException('Attach sub-views with Registry::subview(): '.$view->id);
        if(isset($o['tree']))throw new \InvalidArgumentException('Attach tree navigation with Registry::tree(): '.$view->id);
        if($view->resource===null||array_diff(array_keys($o),self::OPTIONS)||!is_array($o['columns']??null)||!array_is_list($o['columns'])||!($o['layout']??null) instanceof ViewLayout)throw new \InvalidArgumentException('Invalid list view: '.$view->id);
        foreach(['singleton','rowNumbers','selection','rowSelection'] as $flag)if(!is_bool($o[$flag]??false))throw new \InvalidArgumentException('Invalid list view: '.$view->id);
        if(array_key_exists('cellTooltips',$o)&&!is_bool($o['cellTooltips']))throw new \InvalidArgumentException('Invalid list view: '.$view->id);
        if(($o['tiles']??true)!==true)throw new \InvalidArgumentException('Invalid view presentation.');
        $rowHeight=$o['rowHeight']??null;$tileMinWidth=$o['tileMinWidth']??null;
        if(($rowHeight!==null&&(!is_int($rowHeight)||$rowHeight<32||$rowHeight>160))||($tileMinWidth!==null&&(!is_int($tileMinWidth)||$tileMinWidth<120||$tileMinWidth>480)))throw new \InvalidArgumentException('Invalid view presentation.');
        if(array_key_exists('tileRatio',$o)&&!self::ratio($o['tileRatio']))throw new \InvalidArgumentException('Invalid view presentation.');
        $this->activation($registry,$view,$o['activate']??null);
        // Names only: the browser module registers the command; an unregistered one is skipped there with a warning.
        $commands=$o['commands']??[];
        if(!is_array($commands)||!array_is_list($commands)||count($commands)>self::COMMANDS||count(array_unique($commands,SORT_REGULAR))!==count($commands)||array_filter($commands,static fn($name)=>!Field::projectName($name)))throw new \InvalidArgumentException('Invalid view commands: '.$view->id);
        $this->columns($registry,$view->resource,$o['columns']);
        $this->modes($registry,$view);
        $this->drop($registry,$view,$o['drop']??null);
        $this->sort($registry,$view,$o['sort']??null);
        $this->emphasis($registry,$view,$o['emphasis']??null);
    }
    /** A tile ratio `W/H` (`tileRatio`): two integers 1–9999, between 1/4 and 4/1; the browser's `tileRatio()` rule. */
    public static function ratio(mixed $value): bool
    {
        return is_string($value)&&preg_match('~^([1-9][0-9]{0,3})/([1-9][0-9]{0,3})$~D',$value,$m)===1&&(int)$m[1]*4>=(int)$m[2]&&(int)$m[2]*4>=(int)$m[1];
    }
    /**
     * `emphasis: {field, value, label?}` (FB-0212): the rows and cards whose `field` holds `value` (the empty string too,
     * such as an unset `seen_at`) are emphasized (bold, like unread mail). `field` takes a fixed exact value like an attention filter (text, select, checkbox or number;
     * not secret, scope-only, stored or media); `label` (plain, translatable, at most 100 characters) is the visually
     * hidden marker a screen reader hears on each emphasized row and card. Without `label` the field must be a column
     * of the view, so its own visible text carries the meaning. Not for a singleton.
     */
    private function emphasis(Registry $registry, View $view, mixed $emphasis): void
    {
        if($emphasis===null)return;
        $field=is_array($emphasis)&&is_string($emphasis['field']??null)?($registry->fields($view->resource)[$emphasis['field']]??null):null;
        $label=is_array($emphasis)?($emphasis['label']??null):null;
        if(!is_array($emphasis)||array_diff(array_keys($emphasis),['field','value','label'])||!Registry::filterable($field,$emphasis['value']??null)||strlen($emphasis['value'])>255||str_contains($emphasis['value'],"\0")||($view->options['singleton']??false)
            ||($label!==null&&(!is_string($label)||trim($label)===''||mb_strlen($label)>100||preg_match('/[\x00-\x1f\x7f]/',$label)||preg_match('//u',$label)!==1))
            ||($label===null&&!in_array($field->name,array_column($view->options['columns'],'id'),true)))throw new \InvalidArgumentException('Invalid list emphasis: '.$view->id);
    }
    /**
     * `modes`: distinct `table`, `cards` and `tiles` (tiles only when the view offers them: `tiles`, or a column with a
     * media source or a static image presentation with its `imageBase`, as the browser decides), at least one; `cardColumns`: at most this many card columns, 1–6. Neither for a singleton.
     */
    private function modes(Registry $registry, View $view): void
    {
        $o=$view->options;$modes=$o['modes']??null;$columns=$o['cardColumns']??null;
        if($modes===null&&$columns===null)return;
        $fields=$registry->fields($view->resource);
        // The browser's rule (`isMedia`, `isImage`) over the column as `metadata()` sends it: a media source, or a
        // static image with its base (a field's image presentation always has one; a view column may lack it).
        $tiles=($o['tiles']??false)||array_filter($o['columns'],static function($column) use ($fields){
            $field=$fields[$column['id']]??null;$sent=[...($field?->column??[]),...($field?->media()!==null?['media'=>$field->media()]:[]),...$column];
            return is_string($sent['media']??null)&&$sent['media']!==''||($sent['presentation']??null)==='image'&&is_string($sent['imageBase']??$sent['image_base']??null);
        });
        if(($o['singleton']??false)||($columns!==null&&(!is_int($columns)||$columns<1||$columns>6))
            ||($modes!==null&&(!is_array($modes)||!$modes||!array_is_list($modes)||array_filter($modes,static fn($mode)=>!in_array($mode,$tiles?['table','cards','tiles']:['table','cards'],true))||count(array_unique($modes))!==count($modes))))
            throw new \InvalidArgumentException('Invalid view presentation.');
    }
    /**
     * `sort: {field, direction}`: the list's first sort until the user picks one (the browser keeps that choice).
     * `field` is `id` or a registered field the list can sort by (not secret, a password, textarea or multiselect);
     * a singleton or a list with a manual order (its position sorts it) refuses it.
     */
    private function sort(Registry $registry, View $view, mixed $sort): void
    {
        if($sort===null)return;
        $field=is_array($sort)&&is_string($sort['field']??null)?$sort['field']:null;
        $known=$field===null?null:($field==='id'?true:($registry->fields($view->resource)[$field]??null));
        try{$list=$registry->get($view->resource,'list');}catch(Failure){$list=null;}
        if(!is_array($sort)||array_diff(array_keys($sort),['field','direction'])||!in_array($sort['direction']??null,['asc','desc'],true)||!$known
            ||($known instanceof Field&&($known->secret||$known->scopeOnly||$known->stored()||in_array($known->type,['password','textarea','multiselect'],true)))
            ||($view->options['singleton']??false)||$list?->listSource?->order)throw new \InvalidArgumentException('Invalid list sort: '.$view->id);
    }
    /**
     * `drop: {from, field}`: records dragged from a list of the resource `from` become new records of this one through
     * its `create` (one per record, `field` = the dragged record's id). `field` is a registered, non-secret select,
     * text or number field of the resource; the view must declare `create`. The server validates each create as usual.
     */
    private function drop(Registry $registry, View $view, mixed $drop): void
    {
        if($drop===null)return;
        $field=is_array($drop)&&is_string($drop['field']??null)?($registry->fields($view->resource)[$drop['field']]??null):null;
        if(!is_array($drop)||array_diff(array_keys($drop),['from','field'])||!is_string($drop['from']??null)||!preg_match('/^[a-z][a-z0-9_.-]*$/D',$drop['from'])
            ||!$field||$field->secret||!in_array($field->type,['select','text','number'],true)||!in_array('create',$view->actions,true)||($view->options['singleton']??false))throw new \InvalidArgumentException('Invalid list drop: '.$view->id);
    }
    /**
     * A target is `details`, `subview`, `page`, `view:<id>` (a record view of this resource, checked by
     * `Registry::checkViews()` once every view is declared) or a record action of the view (not `create`, `get`, an
     * upload or a collection action). A map adds `field`: a registered, non-secret field of the resource.
     */
    private function activation(Registry $registry, View $view, mixed $activate): void
    {
        if($activate===null)return;
        $invalid=new \InvalidArgumentException('Invalid view activation.');
        if(($view->options['singleton']??false)||!(is_string($activate)||is_array($activate)))throw $invalid;
        if(is_array($activate)){
            if(count($activate)!==2||!is_string($activate['field']??null)||!is_array($activate['map']??null)||!$activate['map'])throw $invalid;
            $field=$registry->fields($view->resource)[$activate['field']]??null;
            if(!$field||$field->secret||$field->type==='password')throw $invalid;
            foreach($activate['map'] as $value=>$target)if((string)$value===''||!is_string($target))throw $invalid;
        }
        foreach(self::targets($activate) as $target){
            if(in_array($target,self::TARGETS,true))continue;
            if(str_starts_with($target,'view:')){if(!preg_match(View::ID,substr($target,5)))throw $invalid;continue;}
            if(!in_array($target,$view->actions,true)||in_array($target,['create','get'],true))throw $invalid;
            $known=$registry->get($view->resource,$target);
            if($known->collection||$known->upload!==null)throw $invalid;
        }
    }
    /**
     * Derived media columns: a column without a field may declare `media_of` (a media field of the resource) and
     * `part` (type, resolution or duration); the client renders it from the row's `_media`; never sorted or filtered.
     */
    private function columns(Registry $registry, string $resource, array $columns): void
    {
        $fields=$registry->fields($resource);
        foreach($columns as $column){
            if(!is_array($column)||!is_string($column['id']??null))throw new \InvalidArgumentException('Invalid view column.');
            if(array_key_exists('tooltip',$column)&&!is_bool($column['tooltip']))throw new \InvalidArgumentException('Invalid view column tooltip.');
            if(($fields[$column['id']]??null)?->scopeOnly)throw new \InvalidArgumentException('A scope-only field is no column: '.$column['id']);
            // A stored file field (FB-0167) is a form field: its value is the project's opaque file id.
            if(($fields[$column['id']]??null)?->stored())throw new \InvalidArgumentException('A stored file field is no column: '.$column['id']);
            if(!isset($column['media_of'])&&!isset($column['part']))continue;
            $source=is_string($column['media_of']??null)?($fields[$column['media_of']]??null):null;
            if(isset($fields[$column['id']])||!$source||$source->media()===null||!in_array($column['part']??null,['type','resolution','duration'],true))throw new \InvalidArgumentException('Invalid derived media column.');
        }
    }

    /** A column as the browser gets it: one camelCase spelling of every option (JSON `image_base` is `imageBase`). */
    private static function wire(array $column): array
    {
        $out=[];
        // Value tones stay a JSON object, also for option keys 0, 1, ….
        foreach($column as $key=>$value)$out[self::WIRE[$key]??$key]=$key==='tones'?(object)$value:$value;
        return $out;
    }

    public function metadata(Context $ctx, View $view): ?array
    {
        $o=$view->options;$singleton=$o['singleton']??false;$actor=$ctx->actor;
        $actions=[];
        foreach($view->actions as $name){
            $a=$this->registry->get($view->resource,$name);
            // The object the executor will check: a tenant singleton's key (no owner), else the actor's own record.
            $perTenant=$this->registry->tenantSingleton($view->resource);
            if($singleton && !$ctx->acl->allows($actor->id,$a->resource,$name,'ui',$perTenant?$ctx->tenant:$actor->id,$perTenant?null:$actor->id))continue;
            if(!$this->meta->offered($ctx,$a->resource,$name))continue;
            $actions[]=['name'=>$name,'icon'=>$a->icon,'bulk'=>$a->bulk,'confirm'=>$a->confirm?array_filter(['message'=>Translator::text($a->confirm['message']),'title'=>isset($a->confirm['title'])?Translator::text($a->confirm['title']):null,'severity'=>$a->confirm['severity']??'neutral','confirmLabel'=>isset($a->confirm['confirm_label'])?Translator::text($a->confirm['confirm_label']):null,'cancelLabel'=>isset($a->confirm['cancel_label'])?Translator::text($a->confirm['cancel_label']):null],static fn($v)=>$v!==null):null,'label'=>$a->commandLabel??match($name){'create'=>'Hozzáadás','update'=>'Módosítás',default=>$a->label},'submitLabel'=>in_array($name,['create','update'],true)?'Mentés':$a->label,'write'=>$a->write,'fields'=>$this->meta->fields($ctx,$a),...$this->meta->extras($a)];
        }
        if(!$actions)return null;
        $fields=$this->registry->fields($view->resource);
        $columns=array_map(static function($column) use ($fields,$ctx){
            $field=$fields[$column['id']]??null;
            if(!$field)return self::wire($column);
            return self::wire([...array_diff_key($field->column,['details'=>true]),...($field->media()!==null?['media'=>$field->media()]:[]),...($field->editor!==null?['editor'=>$field->editor]:[]),...$field->sectionMetadata(),...$field->rowMetadata(),...$column,'type'=>$field->type,'options'=>$field->metadata($ctx)['options']]);
        },$o['columns']);
        $detailFields=array_values(array_map(static fn($field)=>self::wire(['id'=>$field->name,'header'=>$field->label,'type'=>$field->type,'options'=>$field->metadata($ctx)['options'],...($field->media()!==null?['media'=>$field->media()]:[]),...($field->editor!==null?['editor'=>$field->editor]:[]),...array_intersect_key($field->column,['presentation'=>true,'imageBase'=>true,'image_base'=>true,'altOf'=>true,'alt_of'=>true,'cardLines'=>true,'card_lines'=>true,'detailsWidth'=>true,'details_width'=>true,'tones'=>true,'placement'=>true]),...$field->sectionMetadata()]),array_filter($fields,static fn($field)=>!$field->secret&&!$field->scopeOnly&&!$field->stored()&&$field->type!=='password'&&($field->column['details']??true))));
        $list=$this->registry->get($view->resource,$singleton?'get':'list');
        // Static images expose no useful text filter; keep filename queries available to programmatic callers.
        $presentations=array_column($columns,'presentation','id');
        $filters=array_values(array_filter($list->listSource?->filterDefinitions($ctx)??[],static fn($filter)=>($presentations[$filter['name']]??($fields[$filter['name']]->column['presentation']??null))!=='image'));
        $activate=$o['activate']??null;
        $options=['columns'=>$columns,'detailFields'=>$detailFields,'singleton'=>$singleton,'layout'=>$o['layout']->metadata(),
            'rowNumbers'=>$o['rowNumbers']??true,'selection'=>$o['selection']??false,'rowSelection'=>$o['rowSelection']??false,
            ...array_intersect_key($o,['cellTooltips'=>1,'rowHeight'=>1,'tileMinWidth'=>1,'tileRatio'=>1,'tiles'=>1,'modes'=>1,'cardColumns'=>1,'emphasis'=>1]),...(($o['commands']??[])!==[]?['commands'=>$o['commands']]:[]),
            // A map is always a JSON object, also for consecutive integer keys.
            ...($activate!==null?['activate'=>is_array($activate)?['field'=>$activate['field'],'map'=>(object)$activate['map']]:$activate]:[]),
            'filters'=>$filters,'sortable'=>$list->listSource?->sortableFields($ctx)??[]];
        if($search=$list->listSource?->searchMetadata($ctx))$options['search']=$search;
        // Manual order (SqlResource `order`): the list is sorted by the position; `move` (when offered) reorders it.
        if($order=$list->listSource?->order)$options['order']=array_filter($order,static fn($value)=>$value!==null);
        // Drops create records: only when `create` is offered to the actor.
        if(isset($o['drop'])&&in_array('create',array_column($actions,'name'),true))$options['drop']=$o['drop'];
        // The first sort, while the actor may sort by its field (an ACL may hide it).
        if(isset($o['sort'])&&in_array($o['sort']['field'],$options['sortable'],true))$options['sort']=['field'=>$o['sort']['field'],'direction'=>$o['sort']['direction']];
        if(isset($o['subview']))$options['subview']=$o['subview'];
        if(isset($o['tree']))$options['tree']=$o['tree'];
        return ['actions'=>$actions,'options'=>$options];
    }
}
