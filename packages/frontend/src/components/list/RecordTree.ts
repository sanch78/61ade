import { treeHistory } from "../../app/tree-history";
import { headerRowHeight } from "../../HeaderRow";
import { Layout, awaitRedraw, message } from "@dhtmlx/suite";
import { t } from "../../I18n";
import { TreeAdapter, type TreeDisplay, type TreeDropTarget, type TreeLook, type TreeNode } from "../../TreeAdapter";
import { listDrag } from "../../ResponsiveGrid";
import { UiPreferences } from "../../UiPreferences";
import { acknowledge } from "../../MessageDialog";
import { attachContent } from "../../api/services";
import { server } from "../../api/Server";
import { iconLabel, isIcon, isIconClass, optionText } from "../../RecordPresentation";
import type { DraggedRecords, ListKindOptions, Row, Tree as TreeApi, TreeEvents, TreeExpansion, TreeOptions, ViewDefinition as PublicDefinition } from "../../api/types";
import type { Snapshot } from "../../Realtime";
import { CommandBar } from "./CommandBar";
import { Component } from "./component";
import { resolveListView } from "./definition";
import { errorText } from "./fields";
import type { ListContext } from "./ListView";
import type { Branch, TreeCache, TreeSnapshot } from "./TreeCache";
import { CellStatus } from "../CellStatus";

type LayoutCell=ReturnType<Layout["getCell"]>;

/** Most children one node loads (in pages of 200); further ones are left out. */
const CHILDREN=1000;
/** Most levels a bulk expansion opens (`expandAll`, the largest `expand`). */
const DEPTH=10;
/** Most nodes a bulk expansion lets the tree hold: it starts no child load the server's child count says would exceed it. */
const NODES=2000;
/** Child loads a bulk expansion or a restore runs at a time. */
const PARALLEL=4;
/** Child of a node whose children are not loaded yet: it gives the node its expand toggle. */
const PENDING="\u0000pending";
const KEY=/^[a-z][a-z0-9_.-]*$/;
let trees=0;
const set=(element:Element,name:string,value:string)=>{if(element.getAttribute(name)!==value)element.setAttribute(name,value);};

/**
 * The records a tree shows: a list view with a hierarchy on itself, its parent field and the field naming a node;
 * `iconField` (an icon column) gives each node its own icon, `icon` every other node (docs/toolkit.md#tree-icons).
 */
export type NodeSource={view:PublicDefinition<ListKindOptions>;parent:string;label:string;icon?:string;iconField?:string};
type Initial=NonNullable<TreeOptions["initial"]>;
type Remembered={expanded?:string[];selected?:string};

/**
 * The record tree behind `app.components.Tree` and the tree panel of tree navigation (docs/toolkit.md#tree): roots are
 * the records with an empty parent field; a node's children load, through the resource's ordinary `list` with the
 * parent filter, when it is first expanded. The element is the WAI-ARIA tree (`role="tree"`, one tab stop,
 * `aria-activedescendant`): the arrow keys, Home and End move the focus, Space selects, Enter selects and activates.
 * Suite's own key navigation is off; the roles, levels and states are set on Suite's items after every redraw.
 */
export class NodeTree {
  readonly element=document.createElement("div");
  readonly adapter:TreeAdapter;
  private rows=new Map<string,Row>();
  /** Field versions follow only the loaded row, never a later mount or a newly authorized record. */
  private version=0;
  private updates=new WeakMap<Row,Map<string,number>>();
  private loaded=new Set<string>();
  /** Expanded nodes, also while a reload has removed them (they open again when they are back). */
  private opened=new Set<string>();
  private current?:string;
  private focused?:string;
  private restoring=0;
  private annotating=false;
  private abort=new AbortController();
  private reads=new AbortController();
  private observer=new MutationObserver(()=>{
    this.annotate();
    this.restoreScroll();
  });
  private scrollTop=0;
  private pendingScroll?:number;
  private scrollTarget?:string;
  private closedBranches=new Map<string,Branch>();
  private pathRead?:AbortController;
  private interactions=0;
  private prefix="blade-tree-"+(++trees)+"-";
  private ids=new Map<string,string>();
  /** The latest load per level: an older answer (a reload overtook it) is dropped. */
  private loads=new Map<string,number>();
  /** Parents ("" the roots) with more children than one node loads. */
  private cut=new Set<string>();
  /**
   * The user (or `expandAll`/`collapseAll`, or a stored expansion found at start) changed the expansion: it is stored;
   * until then only the selection is, and the next mount opens the `expand` depth again.
   */
  private changed=false;
  /** Bulk changes running (no save per node). */
  private batch=0;
  private running=0;
  /** Expansions and collapses made by code (`toggle`, a restored selection), not by the user. */
  private quiet=0;
  /** Selection changes; the start applies its remembered or initial selection only when none happened meanwhile. */
  private picks=0;
  /** Nodes the user collapsed while a restore or bulk expansion runs: it does not open them again. */
  private closed=new Set<string>();
  /** The running bulk expansion; a newer one, `collapseAll`, `refresh` and `destroy` cancel it. */
  private bulk?:AbortController;
  /** The last `expandAll` opened what its caps allow; the next collapse or refresh ends it. */
  private full=false;
  /** The last reported `expansion` (everything open). */
  private reported?:boolean;
  /** The start and the latest refresh; a bulk command waits for them, so it acts on their result. Never rejects. */
  private settled:Promise<void>=Promise.resolve();
  private warm?:AbortController;
  /** Levels an explicit refresh or a user expansion replaced while the warm read was running. */
  private replacedDuringWarm=new Set<string>();
  private cacheable=true;
  /** The tree's loading and empty state (docs/toolkit.md#loading-and-empty-states), once `mount` placed it in a cell. */
  private status?:CellStatus;
  /** The roots are loading (shown once mounted). */
  private waiting=false;
  /**
   * $bulk: the component's tree (`*` expands the focused node's siblings); tree navigation keeps its keys. `busy` tells
   * the host when a bulk expansion starts and ends. `look.drop` makes the nodes a drop target for list rows.
   */
  constructor(private source:NodeSource,private hooks:{select(id:string|undefined):void;activate?(id:string):void;busy?(busy:boolean):void;expansion?(open:boolean):void;history?(path:readonly string[],replace:boolean):void},name:string,private preferences?:UiPreferences,private bulkKeys=false,look:TreeLook&{drop?:TreeDropTarget}={}){
    const signal=this.abort.signal;
    this.element.className="blade-record-tree";
    this.element.tabIndex=0;
    this.element.setAttribute("role","tree");
    this.element.setAttribute("aria-label",name);
    this.adapter=new TreeAdapter(id=>this.choose(id),id=>this.activate(id),id=>void this.expanded(id),{element:this.element,collapse:id=>this.collapsed(id),...look});
    this.element.addEventListener("keydown",event=>this.key(event),{signal});
    // The layout can detach the widget before its state is collected on navigation.
    this.element.addEventListener("scroll",event=>{
      const target=event.target;
      if(target instanceof HTMLElement&&target.matches(".blade-tree"))this.scrollTop=target.scrollTop;
    },{capture:true,signal});
    // Entering the tree puts the focus on the selection (or the first node).
    this.element.addEventListener("focus",()=>{if(this.focused===undefined||!this.exists(this.focused))this.focusOn(this.current??this.visible()[0]);},{signal});
    this.observer.observe(this.element,{childList:true,subtree:true});
  }
  /** Places the tree into $cell with the framework's loading and empty state over it. */
  mount(cell:LayoutCell,signal:AbortSignal):void{
    attachContent(cell,this.element,signal);
    this.status??=new CellStatus(cell);
    this.status.busy(this.waiting);
  }
  /** The roots start (or stop) loading: the indicator over the tree; the empty text waits. */
  private wait(on:boolean):void{this.waiting=on;this.status?.busy(on);}
  /** The roots are known: no text with nodes, otherwise the empty text, or after a failure or a revoked access that the items are not available. */
  private settle(failed=false):void{
    this.wait(false);
    const empty=!this.children("").length;
    this.status?.text(!empty?undefined:failed?t("Az elemek nem érhetők el."):t("Nincs megjeleníthető elem."),failed?"error":"empty");
  }
  /**
   * Loads the roots, opens the $remembered expanded nodes that load (or, with nothing remembered, $depth levels) and
   * selects the remembered node, else $initial, unless the selection changed meanwhile (docs/toolkit.md#tree-expansion).
   */
  start(initial:Initial,remembered:Remembered,depth=0):Promise<void>{
    // The initial expansion's controller exists at once, so `collapseAll` before the roots arrive cancels it.
    const bulk=!remembered.expanded&&depth>0?this.newBulk():undefined;
    return this.settled=this.begin(initial,remembered,depth,bulk).catch(error=>console.error("61ade: Tree start failed",error));
  }
  private async begin(initial:Initial,remembered:Remembered,depth:number,bulk?:AbortController):Promise<void>{
    // A stored expansion is the user's even when the roots fail now (a later `refresh` restores it).
    if(remembered.expanded){this.changed=true;for(const id of remembered.expanded)this.opened.add(id);}
    this.restoring++;
    const picks=this.picks,signal=this.reads.signal;
    let roots:Row[]|undefined;
    try{
      roots=await this.load("");
      if(signal.aborted)return;
      if(roots&&remembered.expanded)await this.reopen([...this.opened]);
      else if(roots&&bulk)await this.expandTo(depth,bulk);
    }finally{this.restoring--;}
    if(!roots||signal.aborted||!this.loaded.has(""))return;
    // The user (or `select`) chose while the start loaded: that selection stays, and is stored now.
    if(this.picks!==picks){this.save();return;}
    const wanted=this.initialSelection(initial,remembered);
    // The ancestors a restored selection opens are not the user's change.
    this.quiet++;
    try{if(wanted===undefined||!this.select(wanted)){this.save();this.history(true);}}finally{this.quiet--;}
  }
  private initialSelection(initial:Initial,remembered:Remembered):string|undefined{
    if(remembered.selected!==undefined&&this.exists(remembered.selected))return remembered.selected;
    if(initial==="first")return this.children("")[0];
    if(typeof initial==="object"&&this.exists(initial.id))return initial.id;
  }
  /** Save complete visible levels first, then previously read levels below closed folders within the same budget. */
  snapshot(preferences:Remembered):TreeSnapshot|undefined{
    if(!this.cacheable||this.restoring||this.running||!this.loaded.has(""))return;
    const opened=new Set(preferences.expanded??this.opened);
    const branches:TreeSnapshot["branches"]=[];
    const queue=[""];let count=0;
    for(let index=0;index<queue.length;index++){
      const parent=queue[index];
      if(!this.loaded.has(parent))return;
      const branch=this.branch(parent);
      count+=branch.rows.length;
      if(count>NODES)return;
      branches.push([parent,branch]);
      for(const row of branch.rows){
        const id=String(row.id);
        if(opened.has(id)&&this.isOpen(id)&&this.adapter.widget.data.haveItems(id))queue.push(id);
      }
    }
    const closedBranches:TreeSnapshot["branches"]=[];
    const seen=new Set(queue);
    const candidates=branches.flatMap(([,branch])=>branch.rows);
    for(let index=0;index<candidates.length;index++){
      const row=candidates[index],id=String(row.id);
      if(seen.has(id)||Number(row._subview)===0)continue;
      seen.add(id);
      const branch=this.loaded.has(id)&&this.exists(id)?this.branch(id):this.closedBranches.get(id);
      if(!branch||count+branch.rows.length>NODES)continue;
      count+=branch.rows.length;closedBranches.push([id,branch]);candidates.push(...branch.rows);
    }
    return {branches,closedBranches,opened:[...opened],preferences:JSON.stringify(preferences),scrollTop:this.pendingScroll??this.scrollTop};
  }
  private branch(parent:string):Branch{
    return {rows:this.children(parent).map(id=>this.rows.get(id)!),cut:this.cut.has(parent)};
  }
  /** Keep the old frame usable during a cache miss; install the resolved path in one render. */
  startAt(path:readonly string[],initial:Initial,remembered:Remembered,depth:number,snapshot?:TreeSnapshot,writeHistory=true):Promise<void>{
    this.pathRead?.abort();this.warm?.abort();
    if(!snapshot)this.wait(true);
    const control=this.pathRead=this.linked(),signal=control.signal;
    const branches=new Map(snapshot?.branches),fresh=new Map<string,Branch>();
    this.closedBranches=new Map(snapshot?.closedBranches);
    let preview=false;
    const interactions=this.interactions,version=this.version;
    const read=async(parent:string)=>{
      if(snapshot&&!preview){
        preview=true;
        this.restore(snapshot,initial,remembered,false,false);
      }
      const branch=await this.read(parent,signal);
      fresh.set(parent,branch);
      return branch;
    };
    const prepare=async()=>{
      let parent="";
      for(const [index,id] of path.entries()){
        const matches=(branch?:Branch)=>branch?.rows.some(row=>String(row.id)===id&&
          (index===path.length-1||row._subview===undefined||Number(row._subview)>0));
        let branch=branches.get(parent)??this.closedBranches.get(parent);
        if(!matches(branch))branch=await read(parent);
        if(signal.aborted)return;
        if(!branch||!matches(branch)){
          // A warm miss has already shown its ordinary frame.
          if(!snapshot)await this.begin(initial,remembered,depth,!remembered.expanded&&depth>0?this.newBulk():undefined);
          else this.history(true);
          return;
        }
        branches.set(parent,branch);
        parent=id;
      }
      const opened=new Set(snapshot?.opened??remembered.expanded);
      const ancestors=path.slice(0,-1);
      const defaultDepth=!snapshot&&!remembered.expanded?depth:0;
      const keepExpansion=remembered.expanded!==undefined||ancestors.some((id,i)=>!opened.has(id)&&i>=defaultDepth);
      for(const id of ancestors)opened.add(id);

      // Reserve each default child list as a worker starts it; an unknown count may grow after the read.
      let total=[...branches.values()].reduce((sum,branch)=>sum+branch.rows.length,0);
      const estimates=new Map<string,number>();
      const follow=(row:Row,level:number)=>{
        if(Number(row._subview)===0)return false;
        const id=String(row.id);
        if(opened.has(id))return true;
        if(level>defaultDepth)return false;
        estimates.set(id,Math.min(CHILDREN,Math.max(1,Number(row._subview)||1)));
        return true;
      };
      const planned=await this.readLevels(control,follow,branches,async parent=>{
        const estimate=estimates.get(parent)??0;
        if(estimate&&total+estimate>NODES)return;
        total+=estimate;
        const branch=this.closedBranches.get(parent)??await read(parent);
        total+=branch.rows.length-estimate;
        if(estimate&&branch.rows.length)opened.add(parent);
        return branch;
      });
      if(!planned||signal.aborted||(preview&&this.interactions!==interactions))return;
      this.keepUpdates(branches.values(),version);
      const target=path[path.length-1];
      this.scrollTarget=target;
      this.restore({branches:[...branches],opened:[...opened],scrollTop:preview?this.scrollTop:snapshot?.scrollTop??0},initial,
        {expanded:keepExpansion?[...opened]:undefined,selected:target},false,writeHistory);
      this.save();
    };
    return this.settled=prepare().then(()=>{
      if(snapshot&&!signal.aborted)this.check(preview&&this.interactions!==interactions?undefined:fresh,version);
    }).catch(async error=>{if(!signal.aborted){this.history(true);await this.failed(error);}}).finally(()=>{
      if(this.pathRead===control){this.pathRead=undefined;if(this.waiting&&this.loaded.has(""))this.settle();}
      control.abort();
    });
  }
  /** Hydrates one complete first frame. The host receives the initial selection after its synchronous mount. */
  restore(snapshot:Omit<TreeSnapshot,"preferences">,initial:Initial,remembered:Remembered,recheck=true,writeHistory=true):void{
    this.changed=remembered.expanded!==undefined;
    this.opened=new Set(snapshot.opened);
    this.pendingScroll=snapshot.scrollTop;
    if(snapshot.closedBranches)this.closedBranches=new Map(snapshot.closedBranches);
    const branches=new Map(snapshot.branches);
    this.replace(branches);
    this.current=this.initialSelection(initial,remembered);
    this.adapter.choose(this.current);
    const picks=this.picks,current=this.current,signal=this.reads.signal;
    void Promise.resolve().then(()=>{
      if(!signal.aborted&&this.current===current&&this.picks===picks){
        if(current!==undefined)this.hooks.select(current);
        if(writeHistory)this.history(true);
      }
    });
    if(recheck)this.check();
  }
  private check(fresh?:Map<string,Branch>,version=this.version):void{
    this.warm?.abort();
    const control=this.warm=this.linked();
    void this.revalidate(new Set(this.loaded),control,version,fresh).catch(error=>console.error("61ade: Tree restore failed",error)).finally(()=>{
      if(this.warm===control){this.warm=undefined;this.replacedDuringWarm.clear();}
      control.abort();
    });
  }
  /**
   * Reads requested branches in hierarchy order from $from ("" the roots), reusing any levels already available. A
   * failed read shows its error once; it also discards the displayed rows unless $keep.
   */
  private async readLevels(control:AbortController,follow:(row:Row,level:number)=>boolean,branches=new Map<string,Branch>(),
    read:(parent:string)=>Promise<Branch|undefined>=parent=>this.read(parent,control.signal),{from="",keep=false}={}):Promise<Map<string,Branch>|undefined>{
    let depth=0;
    let level=[from];const visited=new Set(level);
    while(level.length&&!control.signal.aborted){
      let failure:{error:unknown}|undefined;
      await this.pool(level,async parent=>{
        if(branches.has(parent))return;
        try{const branch=await read(parent);if(branch)branches.set(parent,branch);}
        catch(error){
          if(!control.signal.aborted){failure={error};control.abort();}
          return false;
        }
      });
      if(failure){
        if(!keep)this.invalidate(false);
        await this.failed(failure.error);
        return;
      }
      depth++;
      const next:string[]=[];
      for(const parent of level)for(const row of branches.get(parent)?.rows??[]){
        const id=String(row.id);
        if(!visited.has(id)&&follow(row,depth)){visited.add(id);next.push(id);}
      }
      level=next;
    }
    if(!control.signal.aborted)return branches;
  }
  /** Rechecks the old visible branches, parent first, then updates them in one render. */
  private async revalidate(previous:ReadonlySet<string>,control:AbortController,version:number,checked?:Map<string,Branch>):Promise<void>{
    const fresh=await this.readLevels(control,row=>previous.has(String(row.id)),new Map(),async parent=>
      checked?.get(parent)??await this.read(parent,control.signal));
    if(!fresh||control.signal.aborted)return;
    this.keepUpdates(fresh.values(),version);
    // A branch loaded or explicitly refreshed during the check keeps its newer response.
    for(const parent of this.replacedDuringWarm)if(this.loaded.has(parent)&&this.exists(parent))fresh.set(parent,this.branch(parent));
    const unchanged=fresh.size===this.loaded.size&&[...fresh].every(([parent,branch])=>
      this.loaded.has(parent)&&JSON.stringify(this.branch(parent))===JSON.stringify(branch));
    if(unchanged){this.save();return;}
    const selected=this.current,before=selected===undefined?undefined:JSON.stringify(this.row(selected));
    this.pendingScroll??=this.scrollTop;
    this.replace(fresh);
    if(selected!==undefined&&!this.exists(selected))this.choose(undefined,"replace");
    else{
      this.adapter.choose(selected);
      if(selected!==undefined&&JSON.stringify(this.row(selected))!==before)this.hooks.select(selected);
    }
    if(this.focused!==undefined&&!this.exists(this.focused))this.focused=this.current;
    if(this.focused!==undefined)this.focusOn(this.focused);
    this.annotate();this.save();
    // A metadata-only change can redraw without replacing any DOM children.
    void awaitRedraw().then(()=>this.restoreScroll());
  }
  private restoreScroll():void{
    if((this.pendingScroll===undefined&&!this.scrollTarget)||!this.element.isConnected)return;
    const scroller=this.element.querySelector<HTMLElement>(".blade-tree");
    if(!scroller?.clientHeight)return;
    if(this.pendingScroll!==undefined)scroller.scrollTop=this.pendingScroll;
    if(this.scrollTarget){
      const item=this.element.querySelector<HTMLElement>("#"+CSS.escape(this.elementId(this.scrollTarget)));
      const row=item?.querySelector(":scope > .dhx_tree-folder")??item;
      if(!row?.getClientRects().length)return;
      const bounds=scroller.getBoundingClientRect(),rect=row.getBoundingClientRect();
      if(rect.top<bounds.top)scroller.scrollTop+=rect.top-bounds.top;
      else if(rect.bottom>bounds.bottom)scroller.scrollTop+=rect.bottom-bounds.bottom;
      this.scrollTarget=undefined;
    }
    this.scrollTop=scroller.scrollTop;
    this.pendingScroll=undefined;
  }
  /** Rebuilds the reachable rows without expand events or motion. */
  private replace(branches:Map<string,Branch>):void{
    const nodes:TreeNode[]=[];
    this.rows.clear();this.loaded.clear();this.cut.clear();
    const visit=(parent:string)=>{
      const branch=branches.get(parent)!;
      this.loaded.add(parent);this.closedBranches.delete(parent);
      if(branch.cut)this.cut.add(parent);
      for(const row of branch.rows){
        const id=String(row.id);
        if(this.rows.has(id))continue;
        this.rows.set(id,row);
        const children=branches.get(id);
        if(children&&(row._subview===undefined||Number(row._subview)>0)){
          nodes.push({id,parent,value:this.label(row),...this.icon(row),opened:this.opened.has(id)});
          visit(id);
        }else{
          // A node the user opened while its children load stays open.
          const [node,...pending]=this.node(row,parent);
          nodes.push(this.opened.has(id)&&this.isOpen(id)?{...node,opened:true}:node,...pending);
        }
      }
    };
    if(branches.has(""))visit("");
    this.adapter.setItems(nodes,"");
    if(branches.has(""))this.settle();else this.status?.text(undefined);
  }
  /** Discards rows and any in-flight reads when this Tree's access is no longer current. */
  invalidate(revoked=true,notify=true):void{
    this.cacheable=false;
    this.scrollTop=0;this.pendingScroll=undefined;this.scrollTarget=undefined;this.closedBranches.clear();
    this.reads.abort();this.reads=new AbortController();this.loads.clear();
    this.replace(new Map());
    this.wait(false);
    if(revoked)this.settle(true);
    const wasSelected=this.current!==undefined;
    this.current=undefined;this.focused=undefined;this.picks++;this.full=false;
    if(wasSelected&&notify)this.hooks.select(undefined);
  }
  restart(initial:Initial,remembered:Remembered,depth:number):void{
    this.invalidate(false);
    if(this.abort.signal.aborted)return;
    this.cacheable=true;this.changed=false;this.opened.clear();this.closed.clear();
    this.wait(true);
    void this.start(initial,remembered,depth);
  }
  row(id:string):Row|undefined{return this.exists(id)?this.rows.get(id):undefined;}
  /** Patch the projected row, leaving previously returned records available to the caller for rollback. */
  updateRows(patches:readonly Row[]):void{
    const version=++this.version,display=new Map<string,TreeDisplay>();
    const {view,parent,label,iconField}=this.source;
    const fields=new Set([...view.options.columns,...(view.options.detailFields??[])].map(column=>column.id));
    for(const patch of patches){
      const id=String(patch.id),row=this.row(id);
      if(!row)continue;
      const updates=this.updates.get(row)??new Map<string,number>();
      let next:Row|undefined;
      for(const [field,value] of Object.entries(patch)){
        if(field==="id"||field==="revision"||field===parent||field.startsWith("_")||!fields.has(field)||!Object.hasOwn(row,field))continue;
        if(value!==null&&typeof value!=="string"&&typeof value!=="boolean"&&!Number.isFinite(value))continue;
        next??={...row};
        next[field]=value;
        updates.set(field,version);
      }
      if(!next)continue;
      this.updates.set(next,updates);
      this.rows.set(id,next);
      if(next[label]!==row[label]||(iconField&&next[iconField]!==row[iconField]))
        display.set(id,{id,value:this.label(next),...this.icon(next)});
    }
    if(!display.size)return;
    this.adapter.updateRows(display.values());
    for(const node of display.values()){
      const item=this.element.querySelector("#"+CSS.escape(this.elementId(node.id)));
      if(item)this.describe(item,node);
    }
  }
  /** An older read still owns membership, metadata and field visibility. Overlay only later, still-readable values. */
  private keepUpdates(branches:Iterable<Branch>,version:number):void{
    if(version===this.version)return;
    for(const branch of branches)for(const [index,row] of branch.rows.entries()){
      const current=this.row(String(row.id)),fields=current&&this.updates.get(current);
      if(!current||!fields||current===row)continue;
      let next:Row|undefined;
      for(const [field,changed] of fields)if(changed>version&&Object.hasOwn(row,field)&&Object.hasOwn(current,field)){
        next??={...row};
        next[field]=current[field];
      }
      if(next){this.updates.set(next,fields);branch.rows[index]=next;}
    }
  }
  get selected():string|undefined{return this.current;}
  exists(id:string):boolean{return !id.endsWith(PENDING)&&this.adapter.widget.data.exists(id);}
  parentOf(id:string):string|undefined{return this.adapter.parentOf(id);}
  label(row:Row):string{
    const column=this.source.view.options.columns.find(column=>column.id===this.source.label);
    return optionText(column??{},row[this.source.label])||String(row.id);
  }
  /**
   * The node's icon: its record's value of the icon column `iconField` (named by the column's option, the row's
   * description), otherwise the tree's `icon`; neither keeps Suite's folder glyph.
   */
  private icon(row:Row):{icon?:string;description?:string}{
    const {icon,iconField,view}=this.source,value=iconField!==undefined?row[iconField]:undefined;
    if(isIconClass(value))return {icon:value,description:iconLabel(view.options.columns.find(column=>column.id===iconField)??{},value)};
    return icon?{icon}:{};
  }
  /** Selects a loaded node, expanding its ancestors (reported when it changed); false for an id that is not loaded. */
  select(id:string):boolean{
    if(!this.exists(id))return false;
    this.adapter.reveal(id);
    this.choose(id);
    return true;
  }
  /** Restores this page's history selection, keeping its current frame usable during missing-level reads. */
  navigate(path:readonly string[]):void|Promise<void>{
    if(!this.cacheable)return;
    this.bulk?.abort();this.picks++;
    if(!path.length){
      this.cancelPath();
      this.choose(undefined,false);
      if(!this.loaded.has(""))return this.start("none",{...(this.changed?{expanded:[...this.opened]}:{})},0);
      return;
    }
    if(path.every((id,index)=>this.exists(id)&&this.parentOf(id)===(index?path[index-1]:""))){
      this.cancelPath();
      const id=path[path.length-1];
      this.quiet++;
      try{this.adapter.reveal(id);this.choose(id,false);}finally{this.quiet--;}
      this.scrollTarget=id;this.restoreScroll();
      return;
    }
    const remembered:Remembered={...(this.changed?{expanded:[...this.opened]}:{}),selected:this.current};
    const snapshot:TreeSnapshot={branches:[...this.loaded].map(parent=>[parent,this.branch(parent)]),
      closedBranches:[...this.closedBranches],opened:[...this.opened],scrollTop:this.scrollTop,preferences:""};
    return this.startAt(path,"none",remembered,0,snapshot,false);
  }
  /** Clears the selection (reported when there was one). */
  clear():void{this.choose(undefined);}
  /** Reloads the roots and every expanded level, or only the children of $id; the selection stays where it still exists. */
  refresh(id?:string):Promise<void>{
    if(id!==undefined&&(!this.exists(id)||!this.loaded.has(id)))return Promise.resolve();
    if(this.pathRead&&!this.loaded.has(""))return this.settled.then(()=>this.abort.signal.aborted?undefined:this.refresh(id));
    this.interact();
    if(id===undefined){this.pathRead?.abort();this.warm?.abort();this.closedBranches.clear();}
    this.bulk?.abort();
    const run=this.reloadLevels(id),previous=this.settled;
    this.settled=Promise.all([previous,run]).then(()=>{},()=>{});
    return run;
  }
  /**
   * Reads the level of $id ("" the roots) and its expanded levels below, then applies them in one render: unchanged
   * rows stay, a changed name updates its row in place, and the expansion does not close and open again.
   */
  private async reloadLevels(id=""):Promise<void>{
    this.closed.clear();this.full=false;
    // A level loaded or applied by a newer refresh after this one started keeps that answer.
    const started=new Map(this.loads),version=this.version;
    this.restoring++;
    const control=this.linked(),signal=control.signal;
    let before:Row|undefined;
    if(id==="")this.wait(true);
    try{
      const fresh=await this.readLevels(control,row=>Number(row._subview)!==0&&this.opened.has(String(row.id)),new Map(),undefined,{from:id,keep:true});
      if(!fresh||signal.aborted||(id!==""&&!this.exists(id)))return;
      this.keepUpdates(fresh.values(),version);
      const below=(node:string|undefined)=>{for(;node!==undefined;node=node===""?undefined:this.parentOf(node))if(node===id)return true;return false;};
      // Levels outside $id stay, and so does an expanded level loaded while the read ran.
      const branches=new Map<string,Branch>();
      for(const parent of this.loaded)if((parent===""||this.exists(parent))&&(!below(parent)||this.opened.has(parent)))branches.set(parent,this.branch(parent));
      for(const [parent,branch] of fresh){
        if((this.loads.get(parent)??0)!==(started.get(parent)??0)){if(this.loaded.has(parent))branches.set(parent,this.branch(parent));continue;}
        // An older load of this level still running does not apply over it.
        this.loads.set(parent,(this.loads.get(parent)??0)+1);
        branches.set(parent,branch);
      }
      if(this.warm&&!this.warm.signal.aborted)for(const parent of fresh.keys())this.replacedDuringWarm.add(parent);
      // Roots still loading elsewhere: that load shows them.
      if(!branches.has(""))return;
      this.pendingScroll??=this.scrollTop;
      if(this.current!==undefined)before=this.row(this.current);
      this.replace(branches);
      void awaitRedraw().then(()=>this.restoreScroll());
    }finally{this.restoring--;control.abort();}
    const current=this.current;
    if(current!==undefined&&!this.exists(current))this.choose(undefined,"replace");
    else{
      this.adapter.choose(current);
      // Compare at application time so a local patch made during the read never masquerades as a selection.
      if(current!==undefined&&JSON.stringify(this.row(current))!==JSON.stringify(before))this.hooks.select(current);
    }
    if(this.focused!==undefined&&!this.exists(this.focused))this.focused=this.current;
    if(this.focused!==undefined)this.focusOn(this.focused);
    this.annotate();this.save();
  }
  /** Reloads the children of $parent ("" for the roots) and expands it, for a node action's result. */
  async reload(parent:string):Promise<void>{
    if(parent!==""&&!this.exists(parent))return;
    if(!await this.load(parent))return;
    if(parent!=="")this.adapter.widget.expand(parent);
    if(this.current!==undefined&&this.exists(this.current))this.adapter.reveal(this.current);
  }
  private node(row:Row,parent:string):TreeNode[]{
    const id=String(row.id),count=row._subview;
    // Unknown (`_subview` left out) or positive: the node gets its toggle; its children load on expansion.
    return [{id,parent,value:this.label(row),...this.icon(row)},...(count===undefined||Number(count)>0?[{id:id+PENDING,parent:id,value:t("Betöltés…"),folder:false}]:[])];
  }
  /** Reads one level through the list action without changing the displayed tree. */
  private async read(parent:string,signal:AbortSignal):Promise<Branch>{
    const {view,label}=this.source,sortable=view.options.sortable?.includes(label);
    const rows:Row[]=[];let cursor:string|null=null;
    do{
      const data:Snapshot=await server.call(view.resource!,"list",{values:{mode:"dynamic",limit:200,scope:{field:this.source.parent,value:parent},...(sortable?{sort:{field:label,direction:"asc"}}:{}),...(cursor?{cursor}:{})},signal});
      rows.push(...data.items);cursor=data.next;
    }while(cursor&&rows.length<CHILDREN);
    return {rows:rows.slice(0,CHILDREN),cut:!!cursor||rows.length>CHILDREN};
  }
  /**
   * Loads the children of $parent ("" for the roots) into the tree; undefined after a failure (shown, or given to
   * $failed) or a cancel.
   */
  private async load(parent:string,signal=this.reads.signal,failed?:(error:unknown)=>void):Promise<Row[]|undefined>{
    const generation=(this.loads.get(parent)??0)+1,version=this.version;this.loads.set(parent,generation);
    if(parent==="")this.wait(true);
    let branch:Branch;
    try{
      branch=await this.read(parent,signal);
    }catch(error){
      if(!signal.aborted){if(failed)failed(error);else await this.failed(error);}
      return undefined;
    }
    if(signal.aborted||this.loads.get(parent)!==generation||(parent!==""&&!this.exists(parent)))return undefined;
    this.keepUpdates([branch],version);
    const {rows:shown,cut}=branch;
    if(cut)this.cut.add(parent);else this.cut.delete(parent);
    const data=this.adapter.widget.data;
    // The replaced levels below $parent are loaded again when they open.
    if(parent==="")this.loaded.clear();else if(data.exists(parent))data.eachChild(parent,item=>{this.loaded.delete(String(item.id));});
    for(const row of shown)this.rows.set(String(row.id),row);
    const nodes=shown.flatMap(row=>this.node(row,parent));
    if(parent==="")this.adapter.setItems(nodes,"");else this.adapter.setChildren(parent,nodes);
    this.loaded.add(parent);
    // An empty tree says so (no roots the actor may read).
    if(parent==="")this.settle();
    if(this.warm&&!this.warm.signal.aborted)this.replacedDuringWarm.add(parent);
    if(this.current!==undefined&&this.exists(this.current))this.adapter.choose(this.current);
    return shown;
  }
  private async failed(error:unknown):Promise<void>{
    this.cacheable=false;
    // A tree without nodes does not claim to be empty: its items are not available.
    this.settle(true);
    if(!this.abort.signal.aborted)await acknowledge({title:t("Hiba"),severity:"danger",message:errorText(error,[])});
  }
  /**
   * Opens the expanded $ids that exist (parents first, as their levels load, PARALLEL at a time); the others stay
   * expanded-to-be until their parent loads. A node the user collapsed meanwhile stays collapsed; the first failed
   * load stops it with one error dialog.
   */
  private async reopen(ids:string[]):Promise<void>{
    const pending=new Set(ids.filter(id=>!id.endsWith(PENDING)));
    const control=this.linked();let failure:{error:unknown}|undefined;
    try{
      while(pending.size&&!control.signal.aborted){
        const ready=[...pending].filter(id=>this.exists(id));
        if(!ready.length)break;
        for(const id of ready)pending.delete(id);
        await this.pool(ready,async id=>{
          if(!this.opened.has(id))return;
          if(!this.loaded.has(id)&&!await this.load(id,control.signal,error=>{failure??={error};control.abort();}))return !failure;
          if(this.opened.has(id)&&this.adapter.widget.data.haveItems(id))this.toggle(id,true);
        });
      }
    }finally{control.abort();}
    if(failure)await this.failed(failure.error);
  }
  /** Expands or collapses $id from code (not the user's change). */
  private toggle(id:string,open:boolean):void{
    this.quiet++;
    try{if(open)this.adapter.widget.expand(id);else this.adapter.widget.collapse(id);}finally{this.quiet--;}
  }
  /** A controller that `destroy` aborts too; abort it when done (that also releases its listener). */
  private linked():AbortController{
    const control=new AbortController();
    const reads=this.reads.signal;
    if(reads.aborted)control.abort();
    else reads.addEventListener("abort",()=>control.abort(),{once:true,signal:control.signal});
    return control;
  }
  /** Waits for the start and a running refresh. */
  private async idle():Promise<void>{for(let wait=this.settled;;wait=this.settled){await wait;if(wait===this.settled)return;}}
  /** Runs $task over $ids in order, PARALLEL at a time; a task returning false starts no further one. */
  private async pool(ids:string[],task:(id:string)=>Promise<boolean|void>):Promise<void>{
    const queue=[...ids];let stop=false;
    await Promise.all(Array.from({length:Math.min(PARALLEL,queue.length)},async()=>{
      for(let id=queue.shift();id!==undefined&&!stop;id=queue.shift())if(await task(id)===false)stop=true;
    }));
  }
  private children(id:string):string[]{
    const data=this.adapter.widget.data;
    return (data.getItems(id===""?data.getRoot():id) as any[]).map(item=>String(item.id)).filter(id=>!id.endsWith(PENDING));
  }
  private isOpen(id:string):boolean{return !!(this.adapter.widget.data.getItem(id) as any)?.opened;}
  /** The nodes loaded in the tree. */
  private count(id=""):number{return this.children(id).reduce((sum,child)=>sum+1+this.count(child),0);}
  /** A new bulk expansion's controller: it cancels the previous one; `destroy` cancels it too. */
  private newBulk():AbortController{this.bulk?.abort();this.closed.clear();return this.bulk=this.linked();}
  /**
   * Opens the nodes of levels 1…$depth below $level (the roots: level 1), level by level, loading children PARALLEL at a
   * time within NODES (docs/toolkit.md#tree-expansion). "depth" means nodes below the last opened level have children.
   */
  private async expandTo(depth:number,bulk:AbortController,level=this.children("")):Promise<TreeExpansion>{
    const data=this.adapter.widget.data,signal=bulk.signal;
    let total=this.count(),reason:TreeExpansion["reason"],failure:{error:unknown}|undefined;
    // The first failed load stops the others (one error dialog).
    const failed=(error:unknown)=>{failure??={error};bulk.abort();};
    this.batch++;this.running++;
    if(this.running===1){this.element.setAttribute("aria-busy","true");this.hooks.busy?.(true);}
    try{
      for(let current=1;current<=depth&&level.length&&!reason;current++){
        await this.pool(level,async id=>{
          if(signal.aborted)return false;
          if(!this.exists(id)||!data.haveItems(id)||this.closed.has(id))return;
          if(!this.loaded.has(id)){
            // The server's child count (`_subview`, ACL-filtered); unknown: the load that crosses the cap is the last.
            const count=Number(this.rows.get(id)?._subview),expected=Number.isFinite(count)&&count>0?Math.min(count,CHILDREN):1;
            if(total+expected>NODES){reason="nodes";return false;}
            total+=expected;
            const rows=await this.load(id,signal,failed);
            if(!rows)return false;
            total+=rows.length-expected;
            if(total>NODES)reason="nodes";
          }
          // Not a node the user collapsed while its children loaded.
          if(data.haveItems(id)&&!this.closed.has(id))this.toggle(id,true);
          return !reason&&!signal.aborted;
        });
        level=level.flatMap(id=>this.exists(id)&&this.isOpen(id)?this.children(id):[]);
      }
      if(failure)reason="error";
      else if(signal.aborted)reason="cancelled";
      else if(!reason&&level.some(id=>data.haveItems(id)))reason="depth";
      else if(!reason&&[...this.cut].some(id=>id===""||this.exists(id)))reason="children";
    }finally{
      this.batch--;this.running--;
      if(!this.running){this.element.removeAttribute("aria-busy");this.hooks.busy?.(false);}
    }
    this.annotate();
    if(failure)await this.failed(failure.error);
    return {complete:!reason,nodes:this.count(),...(reason?{reason}:{})};
  }
  /** Expands every node down to DEPTH levels; the result is kept as the user's expansion. */
  async expandAll():Promise<TreeExpansion>{
    if(this.loaded.has(""))this.interact();
    await this.idle();
    if(this.abort.signal.aborted)return {complete:false,nodes:0,reason:"cancelled"};
    // The roots failed to load (their dialog was shown): nothing to expand.
    if(!this.loaded.has(""))return {complete:false,nodes:0,reason:"error"};
    const result=await this.expandTo(DEPTH,this.newBulk());
    if(!this.abort.signal.aborted){this.changed=true;this.save();}
    // Stopped at a cap, the tree is as open as it gets: the control offers the collapse.
    if(result.reason!=="cancelled"&&result.reason!=="error"){this.full=true;this.report();}
    return result;
  }
  /** `*`: expands the siblings of $id (one level, like `expandAll` within its caps). */
  private async siblings(id:string):Promise<void>{
    const parent=this.parentOf(id);
    if(parent===undefined)return;
    await this.expandTo(1,this.newBulk(),this.children(parent));
    if(!this.abort.signal.aborted){this.changed=true;this.save();}
  }
  /** Collapses every node (cancels a running bulk expansion); the selection stays, a hidden focus moves to its root. */
  async collapseAll():Promise<void>{
    if(this.loaded.has(""))this.interact();
    // Cancels a running expansion (the initial one too) at once, then acts on the finished start or refresh.
    this.bulk?.abort();
    await this.idle();
    if(this.abort.signal.aborted)return;
    this.batch++;
    try{for(const id of [...this.opened].reverse())if(this.exists(id)&&this.isOpen(id))this.toggle(id,false);}finally{this.batch--;}
    this.opened.clear();this.changed=true;
    this.annotate();this.save();
  }
  get busy():boolean{return this.running>0;}
  private async expanded(id:string):Promise<void>{
    if(id.endsWith(PENDING))return;
    // Suite reports an already open node again (an ancestor `reveal` opens): no change then.
    if(!this.quiet)this.interact();
    if(!this.opened.has(id)){this.opened.add(id);if(!this.quiet)this.changed=true;}
    if(!this.quiet)this.closed.delete(id);
    this.save();
    if(this.loaded.has(id)||!await this.load(id))return;
    // Its stored expanded descendants (kept while it was collapsed, also from an earlier mount) open again.
    if(this.children(id).some(child=>this.opened.has(child)))await this.reopen([...this.opened].filter(other=>!this.exists(other)||!this.isOpen(other)));
  }
  private collapsed(id:string):void{
    if(!this.quiet)this.interact();
    this.opened.delete(id);this.full=false;
    if(!this.quiet){this.changed=true;this.closed.add(id);}
    this.save();
    // The focus does not stay on a node the collapse hid.
    for(let node=this.focused;node!==undefined&&node!=="";node=this.parentOf(node))if(node===id&&this.focused!==id){this.focusOn(id);break;}
  }
  private choose(id:string|undefined,history:"push"|"replace"|false=this.quiet?"replace":"push"):void{
    if(id!==undefined&&!this.exists(id))return;
    if(history==="push")this.interact();
    this.scrollTarget=undefined;
    if(id!==undefined)this.focusOn(id);
    if(id===this.current){this.adapter.choose(id);this.annotate();if(history)this.history(history==="replace");return;}
    this.current=id;this.picks++;
    this.adapter.choose(id);
    this.annotate();this.save();
    this.hooks.select(id);
    if(history)this.history(history==="replace");
  }
  private interact():void{
    this.interactions++;
    if(this.cancelPath())this.history(true);
  }
  private cancelPath():boolean{
    if(!this.pathRead||this.pathRead.signal.aborted)return false;
    this.pathRead.abort();
    // A preview may contain cached rows. Finish their authorization check even when its target changed.
    if(this.loaded.has(""))this.check();
    return true;
  }
  private history(replace:boolean):void{
    if(!this.hooks.history)return;
    const path:string[]=[];
    for(let id=this.current;id!==undefined&&id!=="";id=this.parentOf(id))path.unshift(id);
    this.hooks.history(path,replace);
  }
  private activate(id:string):void{
    if(!this.exists(id))return;
    this.choose(id);
    this.hooks.activate?.(id);
  }
  private focusOn(id:string|undefined):void{
    this.focused=id;
    if(id!==undefined&&this.exists(id))this.adapter.widget.focusItem(id);
    this.annotate();
  }
  /**
   * The selection and, once changed, the expansion, upper levels first: of more than 200 expanded nodes the stored
   * (restored) ones are the upper levels.
   */
  private save():void{
    if(this.restoring||this.batch||!this.preferences)return;
    let expanded:string[]|undefined;
    if(this.changed){
      const levels=new Map<string,number>(),level=(id:string):number=>{let value=levels.get(id);if(value===undefined){const parent=this.parentOf(id);levels.set(id,value=parent?level(parent)+1:0);}return value;};
      // Stored ids below a node not loaded yet stay, after the loaded ones (the 200-id cap drops them first).
      expanded=[...[...this.opened].filter(id=>this.exists(id)).sort((a,b)=>level(a)-level(b)),...[...this.opened].filter(id=>!this.exists(id))];
    }
    this.preferences.setTree({...(expanded?{expanded}:{}),...(this.current!==undefined?{selected:this.current}:{})});
  }
  /** The nodes in display order (expanded levels only, without the loading placeholders). */
  private visible():string[]{
    const data=this.adapter.widget.data,out:string[]=[];
    const walk=(parent:string|number)=>{
      for(const item of data.getItems(parent) as any[]){
        const id=String(item.id);
        if(id.endsWith(PENDING))continue;
        out.push(id);
        if(item.opened)walk(item.id);
      }
    };
    walk(data.getRoot());
    return out;
  }
  private key(event:KeyboardEvent):void{
    if(event.altKey||event.ctrlKey||event.metaKey||event.target!==this.element)return;
    const data=this.adapter.widget.data,visible=this.visible();
    const focused=this.focused!==undefined&&visible.includes(this.focused)?this.focused:this.current!==undefined&&visible.includes(this.current)?this.current:visible[0];
    if(focused===undefined)return;
    const index=visible.indexOf(focused),folder=data.haveItems(focused),open=folder&&!!(data.getItem(focused) as any).opened;
    let next:string|undefined;
    switch(event.key){
      case "ArrowDown":next=visible[Math.min(index+1,visible.length-1)];break;
      case "ArrowUp":next=visible[Math.max(index-1,0)];break;
      case "Home":next=visible[0];break;
      case "End":next=visible[visible.length-1];break;
      case "ArrowRight":
        if(folder&&!open){this.adapter.widget.expand(focused);next=focused;}
        else{const child=open?String((data.getItems(focused)[0] as any)?.id):"";next=this.exists(child)?child:focused;}
        break;
      case "ArrowLeft":
        if(open){this.adapter.widget.collapse(focused);next=focused;}
        else next=this.parentOf(focused)||focused;
        break;
      case "*":if(!this.bulkKeys)return;event.preventDefault();void this.siblings(focused);return;
      case " ":event.preventDefault();this.choose(focused);return;
      case "Enter":event.preventDefault();this.activate(focused);return;
      default:return;
    }
    event.preventDefault();
    this.interact();this.focusOn(next);
  }
  private elementId(id:string):string{
    let value=this.ids.get(id);
    if(value===undefined)this.ids.set(id,value=this.prefix+this.ids.size);
    return value;
  }
  /**
   * Tells the host whether everything is open: at least one node with children and none collapsed (a node whose
   * children are not loaded counts as collapsed), or the last `expandAll` stopped at a cap.
   */
  private report():void{
    if(!this.hooks.expansion)return;
    const data=this.adapter.widget.data;let open=false,closed=false;
    const walk=(parent:string|number)=>{
      for(const item of data.getItems(parent) as any[]){
        if(closed)return;
        if(String(item.id).endsWith(PENDING)||!data.haveItems(item.id))continue;
        if(item.opened){open=true;walk(item.id);}else closed=true;
      }
    };
    if(!this.full)walk(data.getRoot());
    const all=this.full||(open&&!closed);
    if(all!==this.reported){this.reported=all;this.hooks.expansion(all);}
  }
  /** Match the visible name and icon even on a redraw that does not change the child list. */
  private describe(item:Element,node:TreeDisplay):void{
    set(item,"aria-label",node.value);
    const glyph=item.querySelector(":scope > .dhx_tree-folder .dhx_tree-list-item__icon, :scope > .dhx_tree-list-item__content .dhx_tree-list-item__icon");
    if(node.description){set(item,"aria-description",node.description);if(glyph)set(glyph,"title",node.description);}
    else{item.removeAttribute("aria-description");glyph?.removeAttribute("title");}
  }
  /** Tree roles, levels and states on Suite's items (it redraws them without), and the active descendant. */
  private annotate():void{
    if(this.annotating)return;
    this.annotating=true;
    try{
      const data=this.adapter.widget.data,root=data.getRoot();
      for(const list of Array.from(this.element.querySelectorAll("ul")))set(list,"role",list.parentElement?.closest("li[data-dhx-id]")?"group":"none");
      for(const item of Array.from(this.element.querySelectorAll<HTMLElement>("li[data-dhx-id]"))){
        const id=item.dataset.dhxId!;
        if(!data.exists(id))continue;
        let level=1;
        for(let parent=data.getParent(id);parent!==undefined&&parent!==null&&parent!==root&&data.exists(parent);parent=data.getParent(parent))level++;
        set(item,"role","treeitem");set(item,"id",this.elementId(id));set(item,"aria-level",String(level));
        const node=data.getItem(id) as any;
        this.describe(item,node);
        if(id.endsWith(PENDING)){set(item,"aria-disabled","true");item.removeAttribute("aria-selected");}
        else set(item,"aria-selected",String(id===this.current));
        if(data.haveItems(id))set(item,"aria-expanded",String(!!(data.getItem(id) as any).opened));else item.removeAttribute("aria-expanded");
      }
      const active=this.focused!==undefined&&this.exists(this.focused)?this.elementId(this.focused):undefined;
      if(active&&this.element.querySelector("#"+CSS.escape(active)))set(this.element,"aria-activedescendant",active);
      else this.element.removeAttribute("aria-activedescendant");
    }finally{this.annotating=false;}
    this.report();
  }
  destroy():void{this.abort.abort();this.reads.abort();this.observer.disconnect();this.status?.destroy();this.adapter.destroy();}
}

/**
 * `app.components.Tree` (docs/toolkit.md#tree): the records of a list view with a hierarchy on itself as a tree, in its
 * own borderless Layout (the host's region gives the title). `select` and `activate` tell the host which node it is.
 */
const EXPAND_ICON="bi bi-arrows-expand",COLLAPSE_ICON="bi bi-arrows-collapse";
export class RecordTree extends Component<TreeEvents> implements TreeApi{
  readonly layout:Layout;
  private nodes:NodeTree;
  private bar?:CommandBar;
  private abort=new AbortController();
  private cached?:{key:string;resource:string;preferences:UiPreferences};
  /** Everything is open (the control offers the collapse); a bulk expansion loads. */
  private open=false;
  private loading=false;
  constructor(context:ListContext,options:TreeOptions,private cache?:TreeCache){
    super(options);
    if(!options||typeof options!=="object")throw new TypeError("61ade: Tree needs options.");
    const view=resolveListView(context.app(),options.view),hierarchy=view.options.subview;
    if(!hierarchy?.shared||hierarchy.resource!==view.resource)throw new TypeError(`61ade: Tree needs a list view with a sub-view on its own resource ("${view.id}").`);
    if(typeof options.label!=="string"||options.label===hierarchy.field||!view.options.columns.some(column=>column.id===options.label))throw new TypeError("61ade: Tree `label` must be a column of the view.");
    const initial=options.initial??"first";
    if(initial!=="first"&&initial!=="none"&&!(initial&&typeof initial==="object"&&typeof initial.id==="string"&&initial.id!==""))throw new TypeError("61ade: Tree `initial` is \"first\", \"none\" or {id}.");
    if(options.history!==undefined&&options.id===undefined)throw new TypeError("61ade: Tree `history` requires `id`.");
    if(options.id!==undefined&&(typeof options.id!=="string"||!KEY.test(options.id)))throw new TypeError("61ade: Tree `id` must match [a-z][a-z0-9_.-]*.");
    const depth=options.expand??0;
    if(!Number.isInteger(depth)||depth<0||depth>DEPTH)throw new TypeError(`61ade: Tree \`expand\` is a whole number of levels from 0 to ${DEPTH}.`);
    let path=options.initialPath;
    if(path!==undefined&&(!Array.isArray(path)||path.length<1||path.length>DEPTH+1||
      new Set(path).size!==path.length||[...path].some(id=>typeof id!=="string"||!id||id.length>100||id.includes("\0"))))
      throw new TypeError(`61ade: Tree \`initialPath\` is 1–${DEPTH+1} distinct node ids, starting at a root.`);
    const control=options.expandControl,placement=control&&typeof control==="object"?control.placement??"top":"top";
    if(control!==undefined&&typeof control!=="boolean"&&!(control&&typeof control==="object"&&(placement==="top"||placement==="bottom")))
      throw new TypeError("61ade: Tree `expandControl` is true, false or {placement: \"top\"|\"bottom\"}.");
    for(const key of ["striped","lines"] as const)if(options[key]!==undefined&&typeof options[key]!=="boolean")throw new TypeError(`61ade: Tree \`${key}\` is true or false.`);
    const drop=options.drop;
    if(drop!==undefined&&!(drop&&typeof drop==="object"&&typeof drop.from==="string"&&drop.from!==""&&(drop.canDrop===undefined||typeof drop.canDrop==="function")))
      throw new TypeError("61ade: Tree `drop` is {from: \"<resource>\", canDrop?: (row, records) => boolean}.");
    if(options.icon!==undefined&&!isIconClass(options.icon))throw new TypeError("61ade: Tree `icon` is one icon class pair (bi bi-<name>).");
    const iconColumn=options.iconField!==undefined?view.options.columns.find(column=>column.id===options.iconField):undefined;
    if(options.iconField!==undefined&&(options.iconField===hierarchy.field||!iconColumn||!isIcon(iconColumn as any)))throw new TypeError("61ade: Tree `iconField` must be an icon column of the view (presentation \"icon\").");
    const history=options.history!==undefined?treeHistory(options.history,options.id!,path=>this.nodes.navigate(path),this.abort.signal):undefined;
    if(history?.initial!==undefined)path=history.initial.length?history.initial:undefined;
    const preferences=options.id!==undefined?new UiPreferences(context.user,options.id):undefined;
    const bar=control?[{id:"commands",height:headerRowHeight()}]:[];
    this.layout=new Layout(this.host,{type:"none",rows:[...(placement==="top"?bar:[]),{id:"tree",css:"blade-tree-cell"},...(placement==="bottom"?bar:[])]});
    if(control){
      // The list's command row with one icon button on the right, where a list keeps its view controls: it opens
      // everything while a node is collapsed and closes everything once all is open (the label is its tooltip and
      // accessible name); pinned, it never collapses into a menu.
      this.bar=new CommandBar({label:view.title,placement,items:[{type:"spacer"},{id:"expand",label:t("Mindet kinyit"),icon:EXPAND_ICON,iconOnly:true,pinned:true}]});
      this.bar.on("click",()=>void(this.nodes.busy?undefined:this.open?this.collapseAll():this.expandFromControl()));
      this.bar.mount(this.layout.getCell("commands"));
    }
    this.nodes=new NodeTree({view,parent:hierarchy.field,label:options.label,icon:options.icon,iconField:options.iconField},{
      select:id=>this.emit("select",{row:id===undefined?undefined:this.nodes.row(id)}),
      history:history?.write,
      activate:id=>{const row=this.nodes.row(id);if(row)this.emit("activate",{row});},
      // While a bulk expansion loads, the icon spins and the name says so (the button keeps the focus; a click does nothing).
      busy:busy=>{this.loading=busy;this.paintControl();},
      expansion:open=>{this.open=open;this.paintControl();},
    },view.title,preferences,true,{striped:options.striped,lines:options.lines,...(drop?{drop:this.dropTarget(drop)}:{})});
    this.nodes.mount(this.layout.getCell("tree"),this.abort.signal);
    const remembered=preferences?.tree()??{};
    let snapshot:TreeSnapshot|undefined;
    // Held definitions still work. Only this shell's canonical offered view has a stable authorization context.
    if(cache&&preferences&&context.app().viewDefinition(view.id)===view){
      const resource=view.resource!;
      const params=new URLSearchParams(location.hash.slice(1));
      if(history)params.delete("tree."+options.id);
      const hash=history?(params.size?"#"+params.toString():""):location.hash;
      const key=JSON.stringify([location.pathname,hash,options.id,view.id,resource,hierarchy.field,options.label,depth,
        typeof initial==="object"?[initial.id]:initial]);
      this.cached={key,resource,preferences};
      snapshot=cache.take(key,JSON.stringify(remembered));
    }
    // Permission changes also invalidate a mounted tree without a snapshot or preferences.
    cache?.watch(view.resource!,reason=>{
      if(reason==="changed")this.nodes.restart(initial,preferences?.tree()??{},depth);
      // The shell can keep editing panels open for the user to copy unsaved input after session expiry.
      else this.nodes.invalidate(true,reason!=="ended");
    },this.abort.signal);
    const noSelection=history?.initial!==undefined&&history.initial.length===0;
    const mountInitial=noSelection?"none":initial,mountRemembered=noSelection?{...remembered,selected:undefined}:remembered;
    if(path){
      const load=this.nodes.startAt([...path],mountInitial,mountRemembered,depth,snapshot);
      history?.loading(load);
    }
    else if(snapshot)this.nodes.restore(snapshot,mountInitial,mountRemembered);
    else void this.nodes.start(mountInitial,mountRemembered,depth);
    this.bind(options.signal);
  }
  /**
   * `drop` (docs/toolkit.md#tree-drop): rows of `from` dragged from a list that selects no "all matching", taken by a
   * loaded node whose `canDrop` agrees (asked with a copy of the records, over the node and again at the drop).
   */
  private dropTarget(drop:NonNullable<TreeOptions["drop"]>):TreeDropTarget{
    const dragged=()=>{const drag=this.destroyed?undefined:listDrag();return drag&&!drag.allMatching&&drag.records.resource===drop.from?drag.records:undefined;};
    const take=(id:string):{row:Row;records:DraggedRecords}|undefined=>{
      const from=dragged(),row=from&&this.nodes.row(id);
      if(!from||!row)return;
      const records={resource:from.resource,ids:[...from.ids]};
      try{if(!drop.canDrop||drop.canDrop(row,records))return {row,records};}
      catch(error){console.error("61ade: Tree drop.canDrop failed",error);}
    };
    return {active:()=>!!dragged(),accept:id=>!!take(id),drop:id=>{const taken=take(id);if(taken)this.emit("drop",taken);}};
  }
  selected():Row|undefined{return this.destroyed||this.nodes.selected===undefined?undefined:this.nodes.row(this.nodes.selected);}
  select(id:string):boolean{return !this.destroyed&&typeof id==="string"&&this.nodes.select(id);}
  updateRows(rows:readonly Row[]):void{if(!this.destroyed)this.nodes.updateRows(rows);}
  async refresh(id?:string):Promise<void>{if(!this.destroyed)await this.nodes.refresh(id);}
  expandAll():Promise<TreeExpansion>{return this.destroyed?Promise.resolve({complete:false,nodes:0,reason:"cancelled"}):this.nodes.expandAll();}
  collapseAll():Promise<void>{return this.destroyed?Promise.resolve():this.nodes.collapseAll();}
  private paintControl():void{
    this.bar?.update("expand",this.loading?{label:t("Betöltés…"),icon:"bi bi-arrow-repeat dxi-spin"}
      :this.open?{label:t("Mindet bezár"),icon:COLLAPSE_ICON}:{label:t("Mindet kinyit"),icon:EXPAND_ICON});
  }
  /** The control's expand-all; a stop at a cap is a non-blocking notice (an error has had its dialog). */
  private async expandFromControl():Promise<void>{
    if(this.nodes.busy)return;
    const result=await this.nodes.expandAll();
    if(this.destroyed||result.complete||result.reason==="cancelled"||result.reason==="error")return;
    message({text:t("Nem nyílt ki minden elem: legfeljebb {nodes} elem, {depth} szint és elemenként {children} gyermek tölthető be.",{nodes:NODES,depth:DEPTH,children:CHILDREN}),css:"blade-toast blade-toast--warning",expire:8000});
  }
  protected dispose():void{
    if(this.cached){
      const {key,resource,preferences}=this.cached,snapshot=this.nodes.snapshot(preferences.tree());
      if(snapshot)this.cache?.store(key,resource,snapshot);
    }
    this.abort.abort();this.nodes.destroy();this.bar?.destroy();this.layout.destructor();
  }
}
