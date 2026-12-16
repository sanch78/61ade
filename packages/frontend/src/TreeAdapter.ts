import { Tree, awaitRedraw } from "@dhtmlx/suite";
import { escape } from "./RecordPresentation";
import { motionTime, treeChildrenMotion, treeMotion } from "./Motion";
import "./tree.css";

/**
 * `folder: false` makes a leaf; `icon` is its icon classes (open or closed alike; without it Suite's folder or file
 * glyph), `description` what the icon says (the owner names the row with it).
 */
export type TreeDisplay={id:string;value:string;icon?:string;description?:string};
export type TreeNode=TreeDisplay&{parent:string;folder?:boolean;opened?:boolean};
/** Row presentation (docs/toolkit.md#tree-presentation): alternating row backgrounds and dotted lines with +/- boxes. */
export type TreeLook={striped?:boolean;lines?:boolean};
/**
 * The nodes as a drop target for list rows (Suite's drag manager, docs/toolkit.md#tree-drop): `active()` says whether
 * rows the tree may take are being dragged, `accept(id)` whether node $id takes them (asked over the node and at the
 * drop), `drop(id)` reports a drop on a node that takes them. Suite's data never changes: its move is cancelled.
 */
export type TreeDropTarget={active():boolean;accept(id:string):boolean;drop(id:string):void};
/** A collapsed node under dragged records opens after this hover (ms). */
const HOVER_OPEN=700;
/** While records are dragged over the tree it scrolls as Suite scrolls its own tree drags: STEP px every TICK ms in the EDGE px band at its top or bottom. */
const EDGE=20,STEP=20,TICK=100;

/**
 * Suite Standard Tree over a flat parent-linked list; user selection, double-click, expansion and collapse are its
 * events. With `element` the tree renders into that element and Suite's own key navigation is off (the owner handles
 * the keys, `RecordTree`); otherwise it is attached to a Layout cell and Suite navigates. Rows are as high as grid rows;
 * `striped` (default on) alternates their background in displayed order, `lines` (default on) draws the connectors.
 */
export class TreeAdapter {
  readonly widget:Tree;
  private quiet=false;
  /** Restripes and remarks after Suite rendered, added or removed rows (it keeps an attribute on a row it only patches). */
  private stripes?:MutationObserver;
  private observed?:HTMLElement;
  private striped:boolean;
  /** Folders easing open or closed (theme motion) and the timer that ends it: the stripes wait for them. */
  private moving=new Map<string,ReturnType<typeof setTimeout>>();
  /** Ends the drop target's listeners and timers. */
  private teardown=new AbortController();
  /** `drop`: the nodes take list rows (`TreeDropTarget`); without it Suite's drag stays off, as before. */
  constructor(select:(id:string)=>void,open?:(id:string)=>void,expand?:(id:string)=>void,options:{element?:HTMLElement;collapse?:(id:string)=>void;drop?:TreeDropTarget}&TreeLook={}){
    const striped=this.striped=options.striped!==false,lines=options.lines!==false;
    const css=["blade-tree",striped?"blade-tree--striped":"",lines?"blade-tree--lines":""].filter(Boolean).join(" ");
    // A drop target only: nothing drags out of it, and a drop lands on a node (no insertion between nodes).
    const target=options.drop?{dragMode:"target" as const,dropBehaviour:"child" as const}:{};
    this.widget=new Tree((options.element??null) as unknown as HTMLElement,{selection:true,keyNavigation:!options.element,css,isFolder:(item:any)=>item.folder!==false,template:(item:any)=>escape(item.label),...target});
    this.widget.selection.events.on("afterSelect",(id:string|number)=>{if(!this.quiet)select(String(id));});
    if(open)this.widget.events.on("itemDblClick",(id:string|number)=>open(String(id)));
    if(expand)this.widget.events.on("afterExpand",(id:string|number)=>expand(String(id)));
    if(options.collapse)this.widget.events.on("afterCollapse",(id:string|number)=>options.collapse!(String(id)));
    // Theme motion (Motion.ts): an opening or closing folder eases to its new height.
    treeMotion(this.widget);
    if(striped||lines){
      const settle=(id:string|number)=>this.settle(String(id));
      this.widget.events.on("beforeExpand",settle);this.widget.events.on("beforeCollapse",settle);
      this.stripes=new MutationObserver(()=>this.stripe());
      // The root exists once Suite rendered (attached to a Layout cell, later); a data change finds it.
      const find=()=>void awaitRedraw().then(()=>{this.observe();this.stripe();});
      this.widget.data.events.on("change",find);
      find();
    }
    if(options.drop)this.target(options.drop,options.element);
  }
  /**
   * Suite marks every node the dragged rows are over (`$drophere`, then a redraw it schedules): a node that does not
   * take them is unmarked before that redraw. A collapsed node opens after HOVER_OPEN ms over it, as the user's own
   * expansion. A drop on a node that takes the rows is reported, and Suite's move is always cancelled.
   */
  private target(drop:TreeDropTarget,host?:HTMLElement):void{
    const data=this.widget.data,events=this.widget.events,signal=this.teardown.signal;
    let over:string|undefined,timer:ReturnType<typeof setTimeout>|undefined;
    const leave=()=>{over=undefined;clearTimeout(timer);timer=undefined;};
    const opened=(id:string)=>!!(data.getItem(id) as any)?.opened;
    events.on("canDrop",({target}:{target:string|number})=>{
      leave();
      const id=String(target);
      if(!data.exists(id))return;
      over=id;
      if(!drop.accept(id))data.update(id,{$drophere:null},true);
      if(data.haveItems(id)&&!opened(id)&&drop.active())timer=setTimeout(()=>{if(over===id&&drop.active()&&data.exists(id)&&!opened(id))this.widget.expand(id);},HOVER_OPEN);
    });
    // Suite unmarks the node it leaves without a redraw.
    events.on("cancelDrop",()=>{leave();this.widget.paint();});
    events.on("beforeDrop",({target}:{target:string|number})=>{
      leave();
      const id=String(target);
      if(data.exists(id)&&drop.accept(id))drop.drop(id);
      return false;
    });
    signal.addEventListener("abort",leave,{once:true});
    if(host)this.edgeScroll(drop,host,signal);
  }
  /**
   * Scrolls the tree while dragged rows it may take are in the EDGE band at its top or bottom. Suite finds the node
   * under the pointer only when the pointer moves, so after each step it is shown a move at the same place: the node
   * the scroll brought there is the target (highlighted, and the one a drop lands on).
   */
  private edgeScroll(drop:TreeDropTarget,host:HTMLElement,signal:AbortSignal):void{
    let scrolling:{step:number;timer:ReturnType<typeof setInterval>}|undefined,x=0,y=0;
    const stop=()=>{if(scrolling){clearInterval(scrolling.timer);scrolling=undefined;}};
    host.addEventListener("pointermove",event=>{
      const root=(this.widget as any).getRootNode?.() as HTMLElement|undefined;
      if(!root||!(event.buttons&1)||!drop.active()){stop();return;}
      const box=root.getBoundingClientRect();
      x=event.clientX;y=event.clientY;
      const step=y<box.top+EDGE?-STEP:y>box.bottom-EDGE?STEP:0;
      if(scrolling?.step===step)return;
      stop();
      if(!step)return;
      scrolling={step,timer:setInterval(()=>{
        if(!drop.active()||!root.isConnected){stop();return;}
        const before=root.scrollTop;
        root.scrollTop+=step;
        if(root.scrollTop!==before)document.dispatchEvent(new MouseEvent("mousemove",{clientX:x,clientY:y,buttons:1}));
      },TICK)};
    },{signal});
    host.addEventListener("pointerleave",stop,{signal});
    signal.addEventListener("abort",stop,{once:true});
  }
  private observe():void{
    const root=(this.widget as any).getRootNode?.() as HTMLElement|null|undefined;
    if(!root||root===this.observed||!this.stripes)return;
    this.stripes.disconnect();
    this.stripes.observe(this.observed=root,{childList:true,subtree:true});
  }
  /**
   * Folder $id starts to slide open or closed (theme motion): the rows keep their stripes while they move, and once
   * it has settled they restripe (a changed stripe crossfades with Suite's transition). Nothing without theme motion.
   */
  private settle(id:string):void{
    const time=motionTime();
    if(!time||!this.stripes)return;
    clearTimeout(this.moving.get(id));
    // The slide starts after Suite's redraw and ends `time` + 60 ms later.
    this.moving.set(id,setTimeout(()=>{this.moving.delete(id);this.stripe();},time+160));
  }
  /** Marks every second displayed row (`data-blade-alternate`), as the grid's `rowCss` does; not while a folder moves. */
  private stripe():void{
    const root=this.observed,data=this.widget.data;
    if(!this.striped||this.moving.size||!root?.isConnected)return;
    let index=0;
    for(const row of Array.from(root.querySelectorAll<HTMLElement>(".dhx_tree-folder, li.dhx_tree-list-item:not(.dhx_tree-list-item--parent)"))){
      // The copy of closed children sliding under their folder (Motion.ts) keeps its stripes.
      if(row.closest(".blade-tree-ghost"))continue;
      // A row under a closed folder (still in the DOM while it closes) is not displayed.
      let shown=true;
      for(let item=row.closest<HTMLElement>("li[data-dhx-id]")?.parentElement?.closest<HTMLElement>("li[data-dhx-id]");item&&root.contains(item);item=item.parentElement?.closest<HTMLElement>("li[data-dhx-id]"))
        if(!(data.getItem(item.dataset.dhxId!) as any)?.opened){shown=false;break;}
      const alternate=shown&&index++%2===1;
      if(row.hasAttribute("data-blade-alternate")!==alternate)row.toggleAttribute("data-blade-alternate",alternate);
    }
  }
  /** Selects $id (or clears the selection) without reporting a user choice. */
  choose(id:string|undefined):void{
    this.quiet=true;
    try{if(id===undefined)this.widget.selection.remove();else if(this.widget.data.exists(id))this.widget.selection.add(id);}finally{this.quiet=false;}
  }
  private static display({value,icon,description}:TreeDisplay){
    return {value,label:value,icon:icon?{file:icon,folder:icon,openFolder:icon}:undefined,description};
  }
  /** One synchronous Suite paint for a batch of names and icons. Leave selection, drag state and children alone. */
  updateRows(nodes:Iterable<TreeDisplay>):void{
    for(const node of nodes)this.widget.data.update(node.id,TreeAdapter.display(node),true);
    this.widget.getRootView()?.redraw(true);
  }
  private static items(nodes:TreeNode[],root:string):object[]{
    const children=new Map<string,TreeNode[]>();
    for(const node of nodes)children.set(node.parent,[...(children.get(node.parent)??[]),node]);
    const build=(parent:string):object[]=>(children.get(parent)??[]).map(node=>({id:node.id,...TreeAdapter.display(node),
      ...(node.folder===false?{folder:false}:{items:build(node.id),...(node.opened?{opened:true}:{})})}));
    return build(root);
  }
  /**
   * Brings the nodes to $nodes; `root` is the parent value of top-level nodes. Values are rendered as text. Only what
   * changed is touched: a node keeps its row and gets its new name, icon or expansion in place; a level whose children
   * differ (ids or order) gets them anew.
   */
  setItems(nodes:TreeNode[],root:string):void{
    this.apply(this.widget.data.getRoot(),TreeAdapter.items(nodes,root) as any[]);
  }
  /**
   * Replaces the children of the node $parent with $nodes (their `parent` is $parent or a node among them), for
   * children loaded on expansion or reloaded; every other node, the expansion and the selection stay, and unchanged
   * children keep their rows as `setItems` does.
   */
  setChildren(parent:string,nodes:TreeNode[]):void{
    const data=this.widget.data;
    if(!data.exists(parent))return;
    const items=TreeAdapter.items(nodes,parent) as any[];
    // New children loaded into an open folder slide out to their new height (theme motion).
    const play=!this.same(parent,items)&&(data.getItem(parent) as any)?.opened?treeChildrenMotion(this.widget,parent):undefined;
    if(play)this.settle(parent);
    try{this.apply(parent,items);}finally{play?.();}
  }
  /** Merges $items below $parent quietly; a selected node whose row was rebuilt is selected again. */
  private apply(parent:string|number,items:any[]):void{
    const selection=this.widget.selection,selected=selection.getId() as string|number|undefined;
    this.quiet=true;
    try{
      this.merge(parent,items,selected);
      if(selected!==undefined&&selected!==null&&this.widget.data.exists(selected))selection.add(selected);
    }finally{this.quiet=false;}
  }
  /** The children of $parent are $items' ids in this order. */
  private same(parent:string|number,items:any[]):boolean{
    const current=this.widget.data.getItems(parent) as any[];
    return current.length===items.length&&current.every((item,index)=>String(item.id)===items[index].id);
  }
  /** Makes the children of $parent the built $items, updating unchanged levels in place. */
  private merge(parent:string|number,items:any[],selected?:string|number):void{
    const data=this.widget.data;
    if(!this.same(parent,items)){
      // Suite keeps the id of a removed selected row and would not mark it again when it is added back.
      if(selected!==undefined&&selected!==null&&data.exists(selected)&&this.within(selected,parent))this.widget.selection.remove();
      for(const item of [...data.getItems(parent)] as any[])data.remove(item.id);
      // A node that moved here from a level not merged yet leaves that level first (an id exists once).
      const moved=(list:any[]):void=>{for(const item of list){if(data.exists(item.id))data.remove(item.id);if(item.items)moved(item.items);}};
      moved(items);
      if(items.length)data.add(items as any,-1,parent);
      return;
    }
    for(const {items:children,...fields} of items){
      const item=data.getItem(fields.id) as any,changes:Record<string,unknown>={};
      for(const key of ["value","label","icon","description","folder"])
        if(JSON.stringify(item[key])!==JSON.stringify(fields[key]))changes[key]=fields[key];
      if(!!item.opened!==!!fields.opened)changes.opened=!!fields.opened;
      if(Object.keys(changes).length)data.update(fields.id,changes);
      this.merge(fields.id,children??[],selected);
    }
  }
  /** $id is below $parent (the collection's root holds every node). */
  private within(id:string|number,parent:string|number):boolean{
    const data=this.widget.data,root=data.getRoot();
    if(parent===root)return true;
    for(let node=data.getParent(id);node!==undefined&&node!==null&&node!==root;node=data.getParent(node))if(node==parent)return true;
    return false;
  }
  /** The parent id of $id ("" for a top-level node, undefined for an unknown one). */
  parentOf(id:string):string|undefined{
    const data=this.widget.data;
    if(!data.exists(id))return undefined;
    const parent=data.getParent(id);
    return parent===undefined||parent===null||!data.exists(parent)?"":String(parent);
  }
  /** Expands the ancestors (and with `open` the node) and selects it without reporting a user choice. */
  reveal(id:string,open=false):void{
    const data=this.widget.data;
    if(!data.exists(id))return;
    if(open&&data.haveItems(id))this.widget.expand(id);
    for(let parent=data.getParent(id);parent!==undefined&&parent!==null&&data.exists(parent);parent=data.getParent(parent))this.widget.expand(parent);
    this.quiet=true;
    try{this.widget.selection.add(id);}finally{this.quiet=false;}
  }
  /** After a redraw Suite still has scheduled: destroyed first, that redraw would read the cleared config. */
  destroy():void{this.quiet=true;this.teardown.abort();this.stripes?.disconnect();this.stripes=undefined;for(const timer of this.moving.values())clearTimeout(timer);this.moving.clear();void awaitRedraw().then(()=>this.widget.destructor());}
}
