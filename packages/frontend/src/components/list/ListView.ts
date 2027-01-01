import type { Layout } from "@dhtmlx/suite";
import type { Application, ListView as ListViewApi, ListViewEvents, ListViewOptions, Row } from "../../api/types";
import type { LiveChannel } from "../../Realtime";
import { Component } from "./component";
import { adoptColumns, listDefinition, resolveListView } from "./definition";
import { extensions } from "../../app/registries";
import { Workspace } from "./Workspace";
import { TreeNavigation } from "./TreeNavigation";
import { isImage, isMedia, tileRatio } from "../../RecordPresentation";

/** What the list components need beyond their options: the tab's live channel, the preference user and the app. */
export type ListContext={channel:()=>LiveChannel;user:string;app:()=>Application};

/**
 * The framework list as a public component (`app.components.ListView`, docs/toolkit.md#listview): grid, cards and
 * tiles, filters, search, action forms, sub-views, live updates and per-user preferences of one list view. The
 * built-in `list` kind mounts it in the shell's view host. A view with tree navigation (`options.tree`, unscoped) shows
 * the node tree beside the list, which is then scoped to the selected node (`TreeNavigation`).
 */
export class ListView extends Component<ListViewEvents> implements ListViewApi{
  readonly layout:Layout;
  private workspace?:Workspace;
  private navigation?:TreeNavigation;
  constructor(context:ListContext,options:ListViewOptions){
    super(options);
    if(options.compact&&!options.scope)throw new TypeError("61ade: a compact ListView needs a scope.");
    const defaults=options.createDefaults,key=options.preferencesKey;
    if(defaults!==undefined&&(defaults===null||typeof defaults!=="object"||Array.isArray(defaults)||Object.entries(defaults).some(([name,value])=>!/^[a-z][a-z0-9_]*$/.test(name)||typeof value!=="string")))
      throw new TypeError("61ade: ListView option `createDefaults` maps field names to string values.");
    if(key!==undefined&&(typeof key!=="string"||!/^[a-z][a-z0-9_.-]{0,79}$/.test(key)))throw new TypeError("61ade: ListView option `preferencesKey` must match [a-z][a-z0-9_.-]* (at most 80 characters).");
    const empty=options.emptyText;
    if(empty!==undefined&&(typeof empty!=="string"||!empty.trim()||empty.length>200))throw new TypeError("61ade: ListView option `emptyText` is plain text of 1 to 200 characters.");
    const app=context.app(),view=listDefinition(resolveListView(app,options.view));
    if(options.cellTooltips!==undefined){
      if(typeof options.cellTooltips!=="boolean")throw new TypeError("61ade: ListView option `cellTooltips` must be a boolean.");
      view.cellTooltips=options.cellTooltips;
    }
    const modes=options.modes,offered=view.tiles??view.columns.some(column=>isMedia(column)||isImage(column));
    if(modes!==undefined&&(!Array.isArray(modes)||!modes.length||new Set(modes).size!==modes.length||modes.some(mode=>mode!=="table"&&mode!=="cards"&&mode!=="tiles"||mode==="tiles"&&!offered)))
      throw new TypeError("61ade: ListView option `modes` lists distinct presentations of table, cards and tiles (tiles only where the view offers them).");
    if(options.mode!==undefined&&(modes??view.modes)&&!(modes??view.modes)!.includes(options.mode))throw new TypeError("61ade: ListView option `mode` must be one of the list's `modes`.");
    if(options.cardColumns!==undefined&&(!Number.isInteger(options.cardColumns)||options.cardColumns<1||options.cardColumns>6))throw new TypeError("61ade: ListView option `cardColumns` is an integer from 1 to 6.");
    if(options.tileRatio!==undefined&&!tileRatio(options.tileRatio))throw new TypeError("61ade: ListView option `tileRatio` is W/H of two integers from 1 to 9999, between 1/4 and 4/1.");
    const scope=options.scope?{field:String(options.scope.field),id:String(options.scope.id),...(options.scope.select===false?{select:false}:{}),...(options.compact?{compact:{height:(pixels:number)=>options.compact!.height(pixels)}}:{})}:undefined;
    // The conditions a tree node's next list starts with: the current ones, so a node change keeps them.
    let conditions:Record<string,string>={...options.filters};
    const hooks={emit:<K extends keyof ListViewEvents>(event:K,payload:ListViewEvents[K])=>{if(event==="filter")conditions={...(payload as ListViewEvents["filter"]).filters};this.emit(event,payload);},app,view:resolveListView(app,options.view),...(options.dragSource?{dragSource:true}:{}),...(options.panel===false?{panel:false}:{}),...(options.showId===false?{showId:false}:{}),...(options.mode?{mode:options.mode}:{}),...(modes?{modes:Object.freeze([...modes])}:{}),...(options.cardColumns?{cardColumns:options.cardColumns}:{}),...(options.tileRatio?{tileRatio:options.tileRatio}:{}),...(defaults?{createDefaults:Object.freeze({...defaults})}:{}),...(key?{preferencesKey:key}:{}),...(empty!==undefined?{emptyText:empty}:{})};
    const tree=scope?undefined:view.tree;
    if(tree){
      this.navigation=new TreeNavigation(this.host,context,tree as any,view.title,view.id,node=>{
        const element=document.createElement("div");element.style.height="100%";element.style.width="100%";
        const list=this.workspace=new Workspace(element,view,context.channel(),context.user,{field:tree.field,id:node},{...conditions},hooks);
        return {element,layout:list.layout,destroy:()=>{list.destroy();if(this.workspace===list)this.workspace=undefined;}};
      });
      this.layout=this.navigation.layout;
    }else{
      this.workspace=new Workspace(this.host,view,context.channel(),context.user,scope,{...options.filters},hooks);
      this.layout=this.workspace.layout;
    }
    this.bind(options.signal);
    // Created while the modules load: it takes over what they registered (docs/toolkit.md#registries). `view` also makes the next node's list.
    extensions.loading?.then(()=>{if(!this.destroyed){adoptColumns(view);this.workspace?.adopt();}}).catch(error=>console.error(error));
  }
  /** Unsaved input in a form, card or cell editor of this list or its sub-views. */
  editing():boolean{return !this.destroyed&&!!this.workspace?.editing();}
  refresh():void{if(!this.destroyed)this.workspace?.refresh();}
  selected():Row|undefined{return this.destroyed?undefined:this.workspace?.selectedRow();}
  select(id:string|number|null,options?:{signal?:AbortSignal}):Promise<boolean>{return this.destroyed?Promise.resolve(false):this.workspace?.select(id,options)??Promise.resolve(false);}
  target(){return this.destroyed?undefined:this.workspace?.target();}
  setFilters(filters:Record<string,string>):void{if(!this.destroyed)this.workspace?.setFilters(filters);}
  filters():Readonly<Record<string,string>>{return this.destroyed||!this.workspace?Object.freeze({}):this.workspace.filterValues();}
  setFilter(field:string,value:string|undefined):boolean{
    if(typeof field!=="string"||value!==undefined&&typeof value!=="string")throw new TypeError("61ade: ListView.setFilter takes a field name and a string value or undefined.");
    return !this.destroyed&&!!this.workspace?.changeFilters(field,value);
  }
  openFilters():boolean{return !this.destroyed&&!!this.workspace?.openFilters();}
  protected dispose():void{if(this.navigation)this.navigation.destroy();else this.workspace?.destroy();}
}
