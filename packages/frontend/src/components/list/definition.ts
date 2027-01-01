import type { Application, ColumnMetadata, ListKindOptions, ViewDefinition as PublicDefinition, ViewReference } from "../../api/types";
import { resolveColumn } from "../../app/registries";
import { escape, optionText, tileRatio } from "../../RecordPresentation";
import type { ViewDefinition } from "./types";

/** Plain text of a column value (its option label or the value): what a failed renderer shows. */
const plain=(column:Pick<ColumnMetadata,"id"|"type"|"options">,row:Record<string,unknown>)=>optionText(column,row[column.id]);

/** $column with its registered presentation or field-type display; the view's update or create field tells its field type. */
const display=<C extends ColumnMetadata>(column:C,actions:PublicDefinition["actions"]):C=>resolveColumn(column,
  ["update","create"].flatMap(name=>actions.find(action=>action.name===name)?.fields??[]).find(field=>field.name===column.id),{escape,plain});
/**
 * Resolves the columns of $view again, in place (the list's widgets hold these objects), once the modules that were
 * loading when it was created have registered theirs; its sub-view's too.
 */
export function adoptColumns(view:ViewDefinition):void{
  const columns=[...view.columns,...(view.detailFields??[])] as (ViewDefinition["columns"][number]&ColumnMetadata)[];
  for(const column of columns)Object.assign(column,display(column,view.actions as unknown as PublicDefinition["actions"]));
  if(view.subview?.view)adoptColumns(view.subview.view);
}

/**
 * A list view in the list's internal shape: its `options` (the list keys, unchanged) beside the shared keys, the
 * sub-view's child view converted the same way. Columns and detail fields get their registered presentation or
 * field-type display here, once per mounted list or details (docs/toolkit.md#registries).
 */
export function listDefinition(view:PublicDefinition<ListKindOptions>):ViewDefinition{
  const {cellTooltips,columns}=view.options;
  if(cellTooltips!==undefined&&typeof cellTooltips!=="boolean")throw new TypeError("61ade: list view `cellTooltips` must be a boolean.");
  if(view.options.tileRatio!==undefined&&!tileRatio(view.options.tileRatio))throw new TypeError("61ade: list view `tileRatio` is W/H of two integers from 1 to 9999, between 1/4 and 4/1.");
  if(columns.some(column=>column.tooltip!==undefined&&typeof column.tooltip!=="boolean"))throw new TypeError("61ade: column `tooltip` must be a boolean.");
  const subview=view.options.subview;
  const resolve=<C extends ColumnMetadata>(columns:C[]|undefined)=>columns?.map(column=>display(column,view.actions));
  const detailFields=resolve(view.options.detailFields);
  return {...view.options,columns:resolve(columns),...(detailFields?{detailFields}:{}),id:view.id,resource:view.resource??"",title:view.title,actions:view.actions,...(view.attention?{attention:view.attention}:{}),
    ...(view.group?{group:view.group}:{}),...(view.icon?{icon:view.icon}:{}),...(view.desktopOnly?{desktopOnly:true}:{}),
    ...(subview?{subview:{...subview,...(subview.view?{view:listDefinition(subview.view)}:{})}}:{})} as unknown as ViewDefinition;
}

/**
 * A component's `view` option: an offered view id (`app.viewDefinition`) or a definition the caller holds; it must
 * be a list view (kind `list`, `options.columns`). An id that is not offered throws `Error`, any other view or value
 * `TypeError` (the rule of every component's view reference, `resolveView`).
 */
export function resolveListView(app:Pick<Application,"viewDefinition">,reference:ViewReference<ListKindOptions>):PublicDefinition<ListKindOptions>{
  const view=typeof reference==="string"?app.viewDefinition(reference):reference;
  if(typeof reference==="string"&&!view)throw new Error(`61ade: view "${reference}" is not offered to the actor.`);
  if(!view||typeof view!=="object"||(view.kind!==undefined&&view.kind!=="list")||!Array.isArray((view.options as ListKindOptions|undefined)?.columns)||typeof view.resource!=="string")
    throw new TypeError(`61ade: "${typeof reference==="string"?reference:String((reference as {id?:unknown})?.id)}" is not a list view.`);
  return view as PublicDefinition<ListKindOptions>;
}
