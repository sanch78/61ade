import { t } from "../../I18n";
import { fitWindow } from "../../WindowSizing";
import { Form, Window, awaitRedraw, type Layout } from "@dhtmlx/suite";
import type { ResponsiveToolbar } from "../../ResponsiveToolbar";
import { input } from "./fields";
import type { FieldDefinition, ViewDefinition } from "./types";
import { narrow } from "../../Viewport";

/** Select and checkbox filters carry `eq:<value>` in the form: the empty choice is "any", `eq:` a declared empty option. */
const choice=(filter:FieldDefinition)=>["select","checkbox"].includes(filter.type);
/** The filters a user edits (header filters, panel, dialog): a time-range field is set by the project only (FB-0296). */
export const editable=(filters:FieldDefinition[])=>filters.filter(filter=>!filter.timeRange);
/** One UTC instant `YYYY-MM-DDTHH:MM:SS[.fff]Z` of a real calendar time, as milliseconds; NaN otherwise. */
function instant(text:string):number{
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(text);if(!m)return NaN;
  const [y,mo,d,h,mi,s]=m.slice(1,7).map(Number),ms=Number((m[7]??"").padEnd(3,"0")),time=new Date(0);
  // setUTCFullYear keeps the years 0–99 (Date.UTC reads them as 1900–1999).
  time.setUTCFullYear(y,mo-1,d);time.setUTCHours(h,mi,s,ms);
  // A fraction rounds up to the next second on the server: past 9999-12-31 23:59:59 there is none.
  const valid=time.getUTCFullYear()===y&&time.getUTCMonth()===mo-1&&time.getUTCDate()===d&&time.getUTCHours()===h&&time.getUTCMinutes()===mi&&!(y===9999&&mo===12&&d===31&&h===23&&mi===59&&s===59&&ms>0);
  return valid?time.getTime():NaN;
}
/** A time-range filter value: `<start>/<end>`, two UTC instants with start before end (the server's `Field::timeRange`). */
export function interval(value:string):boolean{
  const parts=value.split("/");if(parts.length!==2||value.length>64)return false;
  const [start,end]=parts.map(instant);return start<end;
}

/**
 * The declared filter panel of a list (`filter` region): Apply and Reset in the panel; below 768 px the panel
 * hides and the toolbar's `Szűrés` command opens the same form in a dialog with Cancel. A list without the panel
 * (its filters are the table's header filters) passes no layout: the form lives only in that dialog, which the
 * `Szűrés` command opens in cards and tiles, where the table headers are not shown (the list shows the command).
 * Applying reports the typed values (select/checkbox without the `eq:` prefix) and whether Reset applied them; the list
 * keeps, shows and requests them. Time-range fields have no input here (`editable`): Apply keeps their conditions,
 * Reset removes every condition (FB-0296). A project opens the dialog itself through `open(true)` (`ListView.openFilters`).
 */
export class ListFilters{
  readonly form:Form;
  private dialog?:Window;
  private mobile=false;
  private wasVisible=true;
  private resize=()=>this.fit();
  constructor(private view:ViewDefinition,private layout:Layout|undefined,private commands:ResponsiveToolbar,private applied:(filters:Record<string,string>,reset:boolean)=>void){
    this.form=this.create();
    if(!layout)return;
    layout.getCell("filter").attach(this.form);
    window.addEventListener("resize",this.resize);
  }
  private create(onCancel?:()=>void):Form{
    const form=new Form(document.createElement("div"),{padding:16,rows:[...editable(this.view.filters).map(f=>({...input({...f,editor:undefined,type:f.type==="checkbox"?"select":f.type,required:false} as FieldDefinition,""),...(choice(f)?{options:[{value:"",content:t("Bármely")},...Object.entries(f.options).map(([value,content])=>({value:"eq:"+value,content}))]}:{})})),{css:"blade-filter-actions",cols:[{type:"button",name:"apply",text:t("Szűrés"),icon:"bi bi-funnel",color:"primary",width:"content"},{type:"button",name:"clear",text:t("Alaphelyzet"),icon:"bi bi-arrow-counterclockwise",view:"flat",color:"secondary",width:"content"},...(onCancel?[{type:"button",name:"cancel",css:"blade-action-dismiss",text:t("Mégse"),icon:"bi bi-x-lg",view:"flat",color:"secondary",width:"content"}]:[])]}]} as any);
    form.events.on("click",(name:string)=>{
      if(name==="cancel"){onCancel?.();return;}
      if(name!=="apply"&&name!=="clear")return;
      if(name==="clear")form.clear();
      const values=form.getValue() as Record<string,string>;this.form?.setValue(values);const filters:Record<string,string>={};
      for(const f of editable(this.view.filters)){const v=String(values[f.name]??"");if(v!=="")filters[f.name]=choice(f)?v.slice(3):v;}
      this.close();this.applied(filters,name==="clear");
    });
    return form;
  }
  /** Narrow screens move the panel into the dialog (the panel's visibility is restored on a wide screen). */
  fit():void{
    if(!this.layout)return;
    const mobile=narrow();
    if(mobile)this.commands.show("blade-filter");else this.commands.hide("blade-filter");
    if(mobile===this.mobile)return;
    this.mobile=mobile;
    const cell=this.layout.getCell("filter");
    if(mobile){this.wasVisible=cell.isVisible();cell.hide();}
    else{this.close();if(this.wasVisible)cell.show();}
  }
  /** The dialog; a visible panel on a wide screen takes its place unless a project asks for the dialog ($force). */
  open(force=false):void{
    if(this.layout&&!this.mobile&&!force)return;
    if(this.dialog){this.dialog.show();return;}
    const form=this.create(()=>this.close());form.setValue(this.form.getValue());
    const dialog=new Window({css:"blade-content-window",title:t("Szűrés"),width:Math.min(420,innerWidth-24),height:Math.min(600,innerHeight-24),modal:true,closable:true});
    this.dialog=dialog;dialog.attach(form);dialog.show();void fitWindow(dialog);form.events.on("afterValidate",()=>{void fitWindow(dialog);});
    dialog.events.on("afterHide",()=>this.close());
  }
  close():void{
    const dialog=this.dialog;if(!dialog)return;
    this.dialog=undefined;dialog.hide();
    void awaitRedraw().then(()=>dialog.destructor());
  }
  /** One filter's value in the panel (`eq:` for select/checkbox); undefined is no condition. */
  setValue(definition:FieldDefinition,value:string|undefined):void{
    if(definition.timeRange)return;
    const values=this.form.getValue() as Record<string,string>;
    values[definition.name]=value===undefined?"":choice(definition)?"eq:"+value:value;
    this.form.setValue(values);
  }
  clear():void{this.form.clear();}
  destroy():void{window.removeEventListener("resize",this.resize);this.close();if(!this.layout)this.form.destructor();}
}
