import { t } from "../../I18n";
import { fitWindow, formLayout } from "../../WindowSizing";
import { Form, Window, message, awaitRedraw, type Layout } from "@dhtmlx/suite";
import { acknowledge, requestConfirmation } from "../../MessageDialog";
import type { Row } from "../../Realtime";
import type { ListMatchSelection } from "../../api/types";
import { mergeUsages, confirmUsages, clearedText, type Usage } from "../../RecordPresentation";
import { FileFields, type ResourceCall } from "../../FilePicker";
import { uploads } from "../../Uploader";
import { FormValidation } from "../../FormValidation";
import type { ResponsiveGrid } from "../../ResponsiveGrid";
import { DECLINED, actionIcon, bindFieldTypes, escape, formActions, formRows, formWindowWidth, input, widenFormWindow, shownOnly, technical } from "./fields";
import type { ActionDefinition, FieldDefinition, ViewDefinition, WorkspaceScope } from "./types";

/** What the action forms need from their list (`Workspace` implements it). */
export interface ActionHost{
  readonly view:ViewDefinition;
  readonly scope?:WorkspaceScope;
  /** Start values of the built-in create form (`ListViewOptions.createDefaults`). */
  readonly createDefaults?:Readonly<Record<string,string>>;
  readonly layout:Layout;
  readonly disposed:boolean;
  /** A load or command is running (shared with the list's data window). */
  readonly busy:boolean;
  readonly rows:Row[];
  readonly selected?:string;
  /** The singleton's detail form (its Save shares `bindSave`). */
  readonly detail?:Form;
  readonly grid?:ResponsiveGrid;
  readonly resourceCall:ResourceCall;
  selectedRow():Row|undefined;
  matchingSelection():ListMatchSelection|undefined;
  call(action:string,id?:string|null,values?:Record<string,unknown>,signal?:AbortSignal):Promise<any>;
  load():Promise<boolean>;
  error(e:unknown):Promise<void>;
  /** A create/update/record form saved (the `saved` event). */
  saved(action:string,row:Row):void;
}

type BulkItem={id:string;ok:boolean;error?:string;data?:{cleared?:Record<string,number>}};
type SelectionSnapshot={token:string;count:number;fields:FieldDefinition[];usages?:Usage[];previewFailed?:number};
type BulkChunk={success:number;failed:number;errors:{id:string;error:string}[];cleared?:Record<string,number>;next:number|null};
type BulkPlan={
  count:number;
  fields:FieldDefinition[];
  confirm():Promise<boolean>;
  apply(values:Record<string,unknown>):Promise<string>;
};
function bulkReport(success:number,failed:number,errors:{id:string;error?:string}[],cleared:string):string{
  return [t("Sikeres: {success}, sikertelen: {failed}.",{success,failed}),cleared,...errors.map(row=>`${row.id}: ${row.error}`)].filter(Boolean).join("\n");
}

/** Server-declared confirmation (`Action::$confirm`); resolves false when the user cancels. */
export function confirmed(action:Pick<ActionDefinition,"confirm"|"submitLabel">,count=1):Promise<boolean>{
  const c=action.confirm;if(!c)return Promise.resolve(true);
  const fill=(text:string)=>text.replace("{count}",String(count));
  return requestConfirmation({message:fill(c.message),title:c.title,severity:c.severity??"neutral",confirmLabel:c.confirmLabel??action.submitLabel,cancelLabel:c.cancelLabel});
}
/**
 * The non-blocking success toast of an action or its reveal. A reveal to copy (`reveal.copy`, a one-time secret)
 * opens a dialog with the value in a selected read-only field and a Copy button that stays until it is closed.
 */
export function resultNotice(result:any):void{
  // A started job reports in its own window (docs/toolkit.md#jobs), not in a toast.
  if(result?.job)return;
  if(result?.reveal?.copy){void acknowledge({title:String(result.reveal.label??""),message:String(result.reveal.note??""),copyValue:String(result.reveal.value??""),okLabel:t("Bezárás")});return;}
  if(result?.reveal){message({text:result.reveal.label+": "+result.reveal.value+(result.reveal.note?"\n\n"+result.reveal.note:""),css:"blade-toast",expire:10000});return;}
  if(result?.secret){void acknowledge({title:t("Egyszer megjelenő API-token"),message:"",copyValue:String(result.secret),okLabel:t("Bezárás")});return;}
  // A delete that cleared references (usage providers) says which and how many.
  const cleared=clearedText(result?.cleared);
  message({text:t("A művelet sikerült.")+(cleared?"\n"+cleared:""),css:"blade-toast",expire:cleared?8000:4000});
}

/**
 * The list's action execution: the overlay or panel form of one record (or create), the bulk form or direct bulk
 * command over the marks, field-free record commands, upload actions and the singleton's Save. One editor at a
 * time; a newer form request wins over a pending one.
 */
export class ListActions{
  dialog?:Window;
  editor?:Form;
  /** `file` fields of the open editor. */
  fileFields?:FileFields;
  /** Releases the field types bound to the open editor (`bindFieldTypes`). */
  private fieldTypes?:()=>void;
  private releaseTypes():void{this.fieldTypes?.();this.fieldTypes=undefined;}
  private epoch=0;
  private bulkRunning=false;
  executing=false;
  constructor(private list:ActionHost){}
  /** Drops pending form requests (revocation, destroy). */
  invalidate():void{this.epoch++;}
  /**
   * Confirmation of an action that reports usages (`usages: true`): a `preview` of the same call (one
   * record, or `__bulk` for marks) sums the references; when there are any, one shared danger
   * confirmation lists them with the consequence, otherwise the declared confirmation applies. Marks
   * whose preview failed are counted in the confirmation, never silently dropped.
   */
  private async confirmedUsages(action:ActionDefinition,items:{id:string;values:Record<string,unknown>}[],bulk=false):Promise<boolean>{
    if(!action.usages)return confirmed(action,items.length);
    let usages:Usage[],failed=0;
    if(!bulk&&items.length===1)usages=mergeUsages([(await this.list.call(action.name,items[0].id,{...items[0].values,preview:"1"}))?.usages]);
    else{
      const preview:{id:string;ok:boolean;data?:{usages?:Usage[]}}[]=await this.list.call("__bulk",null,{operation:action.name,items:items.map(item=>({id:item.id,values:{...item.values,preview:"1"}}))});
      usages=mergeUsages(preview.filter(row=>row.ok).map(row=>row.data?.usages));
      failed=preview.filter(row=>!row.ok).length;
    }
    if(this.list.disposed)return false;
    return this.confirmPreview(action,items.length,usages,failed);
  }
  private confirmPreview(action:ActionDefinition,count:number,usages:Usage[],failed:number):Promise<boolean>{
    const note=failed?t("{count} elem előnézete nem sikerült.",{count:failed}):"";
    const c=action.confirm;
    if(!usages.length){
      if(!note)return confirmed(action,count);
      const declared=c?c.message.replace("{count}",String(count)):t("{count} rekord törlődik.",{count});
      return requestConfirmation({message:declared+"\n\n"+note,title:c?.title,severity:c?.severity??"danger",confirmLabel:c?.confirmLabel??action.submitLabel,cancelLabel:c?.cancelLabel});
    }
    return confirmUsages({usages,title:c?.title,confirmLabel:c?.confirmLabel??action.submitLabel,cancelLabel:c?.cancelLabel,
      message:(c?c.message.replace("{count}",String(count)):t("{count} rekord törlődik.",{count}))+(note?"\n\n"+note:"")});
  }
  /** Prepare every target before the first write, including revisions used by a form that stays open. */
  private async bulkPlan(action:ActionDefinition,ids:string[],selection:ListMatchSelection|undefined,commandOnly:boolean):Promise<BulkPlan>{
    const list=this.list,operation=action.name;
    if(selection){
      const snapshot:SelectionSnapshot=await list.call("__bulk",null,{operation,phase:"prepare",selection});
      return {count:snapshot.count,fields:snapshot.fields,confirm:()=>this.confirmPreview(action,snapshot.count,snapshot.usages??[],snapshot.previewFailed??0),
        apply:values=>this.applyMatching(operation,snapshot.token,values)};
    }

    const schemas:{fields:FieldDefinition[];values:Row}[]=[];
    if(!commandOnly||action.fields.some(field=>field.name==="revision")){
      for(const id of ids)schemas.push(await list.call("__form",id,{operation}));
    }
    const eligible=(schema:{fields:FieldDefinition[]})=>schema.fields.filter(field=>!technical(field)&&!shownOnly(field)&&(operation!=="update"||field.bulk));
    const fields=!commandOnly&&schemas.length?eligible(schemas[0]):[];
    if(operation==="update"&&!fields.length)throw new Error(t("A tömeges művelet nem érhető el."));
    if(!commandOnly&&schemas.some(schema=>eligible(schema).length!==fields.length||fields.some(field=>!eligible(schema).some(other=>other.name===field.name))))throw new Error(t("A sorok eltérő mezőjogosultságúak. Válassz azonos jogosultságú sorokat."));
    const items=ids.map((id,i)=>({id,values:schemas[i]?.fields.some(field=>field.name==="revision")?{revision:schemas[i].values.revision}:{}}));
    return {count:ids.length,fields,confirm:()=>this.confirmedUsages(action,items,true),apply:async values=>{
      const result:BulkItem[]=await list.call("__bulk",null,{operation,items:items.map(item=>({id:item.id,values:{...values,...item.values}}))});
      const errors=result.filter(row=>!row.ok);
      return bulkReport(result.length-errors.length,errors.length,errors,clearedText(...result.map(row=>row.data?.cleared)));
    }};
  }
  /** Consume the server snapshot once, in order. A lost response never retries a write. */
  private async applyMatching(operation:string,token:string,values:Record<string,unknown>):Promise<string>{
    let success=0,failed=0,offset:number|null=0;
    const errors:BulkChunk["errors"]=[],cleared:Record<string,number>=Object.create(null);
    do{
      let part:BulkChunk;
      try{part=await this.list.call("__bulk",null,{operation,phase:"apply",token,offset,values});}
      catch(error){
        const reason=error instanceof Error?error.message:t("Sikertelen művelet.");
        throw new Error(t("A tömeges művelet megszakadt. Visszaigazolt sorok: {count}.",{count:success+failed})+"\n"+reason);
      }
      success+=part.success;failed+=part.failed;errors.push(...part.errors);
      for(const [label,count] of Object.entries(part.cleared??{}))cleared[label]=(cleared[label]??0)+count;
      offset=part.next;
    }while(offset!==null);
    return bulkReport(success,failed,errors,clearedText(cleared));
  }
  async openBulk(action:ActionDefinition):Promise<void>{
    const list=this.list,grid=list.grid;
    if(!grid||list.disposed||list.busy||this.bulkRunning)return;
    const ids=grid.markedIds,selection=list.matchingSelection();
    if(grid.allMatching?!selection:(!ids.length||ids.length>100))return;
    const commandOnly=action.name!=="update"&&action.fields.every(technical);
    const epoch=++this.epoch;
    const current=()=>!list.disposed&&this.epoch===epoch;
    this.bulkRunning=true;
    try{
      const plan=await this.bulkPlan(action,ids,selection,commandOnly);
      if(!current()||(selection&&JSON.stringify(selection)!==JSON.stringify(list.matchingSelection())))return;
      if(!plan.count){grid.clearMarks();await list.load();return;}
      if(commandOnly){
        if(await plan.confirm()&&current())await this.applyBulk(plan,{});
      }else this.bulkForm(action,plan);
    }catch(error){if(current())await list.error(error);}
    finally{this.bulkRunning=false;}
  }
  private async applyBulk(plan:BulkPlan,values:Record<string,unknown>):Promise<void>{
    const list=this.list;
    try{
      const report=await plan.apply(values);
      if(!list.disposed)message({text:escape(report),css:"blade-toast",expire:10000});
    }finally{
      if(!list.disposed){list.grid?.clearMarks();await list.load();}
    }
  }
  private bulkForm(action:ActionDefinition,plan:BulkPlan):void{
    const list=this.list,{count,fields}=plan;
    const form=new Form(document.createElement("div"),formLayout(fields.map(field=>input(field,undefined)),formActions({name:"submit",text:t("Végrehajtás ({count} sor)",{count}),icon:actionIcon(action),color:"primary"})));
    this.dialog?.destructor();this.editor?.destructor();this.fileFields?.destroy();this.releaseTypes();this.editor=form;
    const files=this.fileFields=new FileFields(form,fields,list.resourceCall);this.fieldTypes=bindFieldTypes(form,fields);
    const dialog=new Window({css:"blade-content-window",title:escape(action.label+" — "+count+t(" sor")),width:Math.min(560,innerWidth-24),height:Math.min(650,innerHeight-24),modal:true,closable:true});
    this.dialog=dialog;dialog.attach(form);dialog.show();void fitWindow(dialog);form.events.on("afterValidate",()=>{void fitWindow(dialog);});
    const validation=new FormValidation(form,fields);let saving=false;
    dialog.events.on("afterHide",()=>{
      files.destroy();if(this.fileFields===files)this.fileFields=undefined;
      if(this.editor===form){this.dialog=undefined;this.editor=undefined;this.releaseTypes();}
      void awaitRedraw().then(()=>dialog.destructor());
    });
    form.events.on("click",async(name:string)=>{
      if(saving||this.bulkRunning)return;
      if(name==="cancel"){dialog.hide();return;}
      if(name!=="submit"||!validation.validate())return;
      saving=true;form.disable();this.bulkRunning=true;
      try{
        const raw=form.getValue() as Record<string,unknown>,values=Object.fromEntries(fields.map(field=>[field.name,raw[field.name]]));
        if(!await plan.confirm()||list.disposed||this.editor!==form)return;
        dialog.hide();
        await this.applyBulk(plan,values);
      }catch(error){if(!list.disposed)await list.error(error);}
      finally{saving=false;this.bulkRunning=false;if(!list.disposed&&this.editor===form)form.enable();}
    });
  }
  async open(action:ActionDefinition):Promise<void>{
    const list=this.list,view=list.view;
    const collection=!!action.collection,id=action.name==="create"||collection?null:list.selected;if(action.name!=="create"&&!collection&&!id)return;
    // Actions without inputs are commands, not forms. Execute them immediately
    // so a one-click operation does not open a dialog containing another button.
    const commandOnly=action.name!=="create"&&action.name!=="update"&&action.fields.every(technical);
    if(commandOnly){
      if(!collection&&!id)return;
      await this.execute(action,id??null);
      return;
    }
    const epoch=++this.epoch;
    try{
      const schema=await list.call("__form",id??null,{operation:action.name});if(list.disposed||epoch!==this.epoch)return;
      const allowed=schema.fields as FieldDefinition[];
      const start=action.name==="create"?this.createValues(schema.values,allowed):schema.values;
      const shown=allowed.filter(f=>f.name!=="revision"&&f.name!==list.scope?.field);
      const form=new Form(document.createElement("div"),formLayout(formRows(shown,f=>input(f,f.type==="password"?"":start[f.name],shownOnly(f)),start,schema.formSections,schema.flushSections),formActions({name:"submit",text:action.submitLabel,icon:action.icon??"bi bi-floppy",color:"primary"})));
      this.dialog?.destructor();this.editor?.destructor();this.fileFields?.destroy();this.releaseTypes();this.editor=form;
      const files=this.fileFields=new FileFields(form,allowed,list.resourceCall,[schema.values,id?list.rows.find(row=>String(row.id)===id):undefined],shownOnly);
      const types=this.fieldTypes=bindFieldTypes(form,shown,shownOnly,()=>{if(this.dialog?.isVisible())void fitWindow(this.dialog);});
      const close=()=>{
        files.destroy();if(this.fileFields===files)this.fileFields=undefined;
        types();if(this.fieldTypes===types)this.fieldTypes=undefined;
        if(view.layout.formMode==="panel"&&!view.singleton){list.layout.getCell("form").detach();list.layout.getCell("form").collapse();}
        // Destroyed after the click that closes it: Suite 9.3.12 still fires the Form's events after the handler returns.
        else{const dialog=this.dialog;this.dialog=undefined;dialog?.hide();void awaitRedraw().then(()=>dialog?.destructor());}
        this.editor=undefined;
      };
      if(view.layout.formMode==="panel"&&!view.singleton){list.layout.getCell("form").expand();list.layout.getCell("form").attach(form);}
      else{
        const dialog=new Window({css:"blade-content-window",title:escape(view.title+" — "+action.label),ariaLabel:view.title+" — "+action.label,width:formWindowWidth(shown),height:Math.min(650,innerHeight-24),modal:true,closable:true,resizable:true});this.dialog=dialog;dialog.attach(form);dialog.show();widenFormWindow(dialog,shown);void fitWindow(dialog);form.events.on("afterValidate",()=>{void fitWindow(dialog);});
        // Closing with the window's own close button also ends an open picker and a pending upload choice.
        dialog.events.on("afterHide",()=>{files.destroy();if(this.fileFields===files)this.fileFields=undefined;types();if(this.fieldTypes===types)this.fieldTypes=undefined;});
      }
      this.bindSave(form,action,id??null,schema.values,allowed,close,close);
    }catch(e){await list.error(e);}
  }
  /**
   * The create form's start values: the server's, then the list's `createDefaults` for the fields of that form (not
   * the scope field, a password or a file; another name is ignored with a warning). The server validates them on save.
   */
  private createValues(values:Row,allowed:FieldDefinition[]):Row{
    const defaults=this.list.createDefaults;if(!defaults)return values;
    const usable=new Set(allowed.filter(f=>f.name!=="revision"&&f.name!==this.list.scope?.field&&f.type!=="password"&&f.type!=="file"&&!shownOnly(f)).map(f=>f.name));
    const ignored=Object.keys(defaults).filter(name=>!usable.has(name));
    if(ignored.length)console.warn(`61ade: createDefaults of ${this.list.view.id} names no field of its create form: ${ignored.join(", ")}.`);
    return {...values,...Object.fromEntries(Object.entries(defaults).filter(([name])=>usable.has(name)))};
  }
  /**
   * An upload action (`upload` policy, for example "upload as asset"): the shared uploader sends the files
   * to it; the list reloads once a batch has settled (live updates may show the rows earlier).
   */
  openUpload(action:ActionDefinition):void{
    const list=this.list;
    if(!action.upload||list.disposed)return;
    uploads.open({resource:list.view.resource,action:action.name,target:null,targetLabel:list.view.title,policy:action.upload,
      onUploaded:result=>{if(!list.disposed&&result.succeeded.length)void list.load();}});
  }
  private async execute(action:ActionDefinition,id:string|null):Promise<void>{
    const list=this.list;
    if(list.busy||list.disposed)return;
    this.executing=true;
    try{
      const values=action.fields.some(field=>field.name==="revision")?{revision:list.selectedRow()?.revision}:{};
      if(!await (action.collection?confirmed(action):this.confirmedUsages(action,[{id:id!,values}])))return;
      const result=await list.call(action.name,id,values);
      if(list.disposed)return;
      resultNotice(result);
      await list.load();
    }catch(e){await list.error(e);}
    finally{this.executing=false;}
  }
  bindSave(form:Form,action:ActionDefinition,id:string|null,current:Row,allowed:FieldDefinition[],complete:()=>void,cancel?:()=>void):void{
    const list=this.list;let saving=false;
    const validation=new FormValidation(form,allowed.filter(f=>f.name!=="revision"&&f.name!==list.scope?.field&&!shownOnly(f)));
    form.events.on("click",(name:string)=>{
      if(name==="cancel"){cancel?.();return;}
      if(name!=="submit"||saving||!validation.validate())return;saving=true;form.disable();
      const raw=form.getValue() as Record<string,unknown>;const values:Record<string,unknown>={};
      // Read-only fields (`display`, or readable but not writable) are shown, never sent.
      for(const f of allowed)if(f.name!=="revision"&&!shownOnly(f)&&raw[f.name]!==undefined)values[f.name]=raw[f.name];
      // A nested view's record belongs to its parent record: known, not editable, always sent as that record.
      if(list.scope&&allowed.some(f=>f.name===list.scope!.field&&!shownOnly(f))){values[list.scope.field]=list.scope.id;}
      if(allowed.some(f=>f.name==="revision"))values.revision=current.revision;
      void confirmed(action).then(ok=>ok?list.call(action.name,id,values):Promise.reject(DECLINED)).then(async result=>{
        await awaitRedraw();if(list.disposed)return;complete();
        resultNotice(result);
        list.saved(action.name,result);
        if(result?.reauthenticate)location.reload();
      }).catch(e=>{if(e===DECLINED)return;if(!list.disposed&&!validation.showServerErrors(e.fieldErrors??{}))return list.error(e);}).finally(()=>{saving=false;if(!list.disposed&&(this.editor===form||list.detail===form))form.enable();});
    });
  }
  /** Revoked access: open forms are emptied and disabled, the dialog closes. */
  revoke():void{this.invalidate();this.fileFields?.destroy();this.fileFields=undefined;this.releaseTypes();this.editor?.clear();this.editor?.disable();this.dialog?.destructor();this.dialog=undefined;}
  destroy():void{this.epoch++;this.fileFields?.destroy();this.releaseTypes();this.dialog?.destructor();}
}
