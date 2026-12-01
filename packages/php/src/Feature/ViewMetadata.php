<?php
declare(strict_types=1);
namespace Blade\Feature;

/** Shared browser metadata of view kind providers: ACL offering, field and action metadata. Reads ACL, never writes. */
final class ViewMetadata
{
    public function __construct(private Registry $registry) {}

    /**
     * One level of a configuration map with camelCase keys for the browser (`max_depth` → `maxDepth`); values are
     * kept. Browser-facing metadata is camelCase; PHP/JSON configuration keeps its own spelling (docs/toolkit.md#conventions).
     */
    public static function camel(array $map): array
    {
        $out=[];
        foreach($map as $key=>$value)$out[is_string($key)?preg_replace_callback('/_([a-z0-9])/',static fn($m)=>strtoupper($m[1]),$key):$key]=$value;
        return $out;
    }

    /** Some allow rule exists and no whole-action deny for all objects; object checks still run per request. */
    public function offered(Context $ctx, string $resource, string $name): bool
    {
        $action=$this->registry->get($resource,$name);
        if($action->collection&&!$action->listSource)return in_array('ui',$action->channels,true)&&$ctx->acl->allows($ctx->actor->id,$resource,$name,'ui',null,null);
        $rules=$ctx->acl->rules($ctx->actor->id,$resource,$name,'ui');
        return array_filter($rules,static fn($r)=>$r['effect']==='allow' && $r['field_name']==='') && !array_filter($rules,static fn($r)=>$r['effect']==='deny' && $r['scope']==='all' && $r['field_name']==='');
    }
    /** Fields a client fills: a delete's `preview` switch is a protocol flag of the usage confirmation, not a form field. */
    public static function formFields(Action $action): array
    {
        return array_values(array_filter($action->fields,static fn($f)=>!($action->name==='delete'&&$f->name==='preview')));
    }
    public function fields(Context $ctx, Action $action): array { return array_map(fn($f)=>$this->field($ctx,$f),self::formFields($action)); }
    /**
     * Field metadata; a `file` field adds the resolved folder id (`folderId`), the upload policy for its classes, whether
     * the actor may upload there (`canUpload`) and choose from it (`canChoose`: `list` on the mount, the picker's read);
     * the folder path, storage and rules stay server-side.
     */
    public function field(Context $ctx, Field $field): array
    {
        $out=$field->metadata($ctx);
        if($field->file===null)return $out;
        // A stored file (FB-0167): the policy is the upload action's own (no file manager narrows it); `canUpload`
        // and `canPreview` are the actor's offering of the upload and the GET action.
        if($field->stored()){
            [$resource,$action]=$field->fileAction('upload');$upload=$this->registry->get($resource,$action);$get=$field->fileAction('get');
            return [...$out,'file'=>[...$out['file'],'policy'=>$upload->upload instanceof UploadPolicy?$upload->upload->metadata():null,
                'canUpload'=>$upload->upload instanceof UploadPolicy&&$this->offered($ctx,$resource,$action),'canPreview'=>$get!==null&&$this->offered($ctx,$get[0],$get[1]),'canChoose'=>false]];
        }
        $source=$this->registry->mediaSource($field->file['resource']);
        $folder=$source instanceof FileSource?$source->folder($field->file['mount'],$field->file['folder']??''):null;
        return [...$out,'file'=>[...$out['file'],'folderId'=>$folder,'policy'=>$source instanceof FileSource?$source->uploadPolicy($field->file['accept']):null,
            'canUpload'=>$folder!==null&&$source->allows($ctx,'upload',$field->file['mount']),'canChoose'=>$folder!==null&&$source->allows($ctx,'list',$field->file['mount'])]];
    }
    /** `usages: true` on a delete with registered UsageProviders (the client previews first); `upload`: the policy metadata of an UploadPolicy action. */
    public function extras(Action $action): array
    {
        return [...($action->collection?['collection'=>true]:[]),...($action->enabledWhen!==null?['enabledWhen'=>$action->enabledWhen]:[]),...($action->name==='delete'&&$this->registry->usageProviders($action->resource)?['usages'=>true]:[]),...($action->upload instanceof UploadPolicy?['upload'=>$action->upload->metadata()]:[]),...($action->job!==false?['job'=>['heartbeat'=>$action->heartbeat]]:[])];
    }
    /** Confirmation metadata of $action (labels translated; message and title by `Translator::presentation`). */
    public static function confirm(Action $action): ?array
    {
        $c=$action->confirm;
        return $c?array_filter(['message'=>$c['message'],'title'=>$c['title']??null,'severity'=>$c['severity']??'neutral','confirmLabel'=>isset($c['confirm_label'])?\Blade\I18n\Translator::text($c['confirm_label']):null,'cancelLabel'=>isset($c['cancel_label'])?\Blade\I18n\Translator::text($c['cancel_label']):null],static fn($v)=>$v!==null):null;
    }
    /** Offered actions of $view in the generic shape of project kinds (`ActionMetadata`). */
    public function actions(Context $ctx, View $view): array
    {
        $out=[];
        foreach($view->actions as $name){
            $a=$this->registry->get((string)$view->resource,$name);
            if($this->offered($ctx,$a->resource,$name))$out[]=['name'=>$name,'label'=>$a->label,'icon'=>$a->icon,'write'=>$a->write,'bulk'=>$a->bulk,'get'=>$a->get,'confirm'=>self::confirm($a),'fields'=>$this->fields($ctx,$a),...$this->extras($a)];
        }
        return $out;
    }
}
