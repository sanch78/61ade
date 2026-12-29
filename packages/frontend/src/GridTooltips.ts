import type { Grid } from "@dhtmlx/suite";

/** Measure the text itself: a right-aligned value can be clipped on the left,
 * and a formatted value can be clipped inside a label narrower than its cell. */
function hasClippedText(cell: HTMLElement): boolean {
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const parent = text.parentElement;
    if (!text.textContent?.trim() || !parent || parent.closest(".blade-visually-hidden")) continue;
    range.selectNodeContents(text);
    const rect = range.getBoundingClientRect();
    if (!rect.width || !rect.height || getComputedStyle(parent).visibility !== "visible") continue;

    for (let box: HTMLElement | null = parent; box; box = box.parentElement) {
      const style = getComputedStyle(box);
      if (style.display !== "inline" && (style.overflowX !== "visible" || style.overflowY !== "visible")) {
        const bounds = box.getBoundingClientRect();
        if (style.overflowX !== "visible" && (rect.left < bounds.left || rect.right > bounds.right)) return true;
        if (style.overflowY !== "visible" && (rect.top < bounds.top || rect.bottom > bounds.bottom)) return true;
      }
      if (box === cell) break;
    }
  }
  return false;
}

/** The cell of a grid tooltip, found as Suite's grid finds it: the nearest element of the first of these classes. */
const CELLS = [".dhx_grid-header-cell", ".dhx_grid-footer-cell", ".dhx_grid-cell", ".dhx_span-cell"];
const cellOf = (target: EventTarget | null): HTMLElement | undefined => {
  if (!(target instanceof Element)) return undefined;
  for (const selector of CELLS) {
    const cell = target.closest<HTMLElement>(selector);
    if (cell) return cell;
  }
  return undefined;
};
/** The grid cells under the pointer and around the keyboard focus. */
const held: { pointer?: HTMLElement; focus?: HTMLElement } = {};
let watcher: ResizeObserver | undefined;
function hold(kind: keyof typeof held, cell: HTMLElement | undefined): void {
  const previous = held[kind];
  if (previous === cell) return;
  held[kind] = cell;
  if (previous && previous !== held.pointer && previous !== held.focus) watcher!.unobserve(previous);
  if (cell) watcher!.observe(cell);
}

/**
 * Suite's single tooltip opens 750 ms after a grid cell takes the pointer or the focus, and closes when that cell fires
 * `mouseleave` or `blur`. A cell taken out of the page fires neither (another presentation, a narrower window, a
 * destroyed list or window): the tooltip then opened in the page's top left corner and stayed there. Every grid on the
 * page is covered, project grids included. The cells under the pointer and around the focus are watched; a cell that is
 * no longer rendered gets the `mouseleave` it missed, so Suite drops a due tooltip and closes an open one.
 */
export function installGridTooltipGuard(): void {
  if (watcher || typeof ResizeObserver === "undefined") return;
  watcher = new ResizeObserver(() => {
    const gone = new Set<HTMLElement>();
    for (const kind of ["pointer", "focus"] as const) {
      const cell = held[kind];
      if (cell && !(cell.isConnected && cell.getClientRects().length)) { gone.add(cell); hold(kind, undefined); }
    }
    for (const cell of gone) cell.dispatchEvent(new MouseEvent("mouseleave"));
  });
  document.addEventListener("mouseover", (event) => hold("pointer", cellOf(event.target)), true);
  document.addEventListener("focusin", (event) => hold("focus", cellOf(event.target)), true);
}

/** Suite invokes the column's tooltip template on hover and keyboard focus. */
export function configureGridTooltips(grid: Grid): void {
  for (const column of grid.config.columns ?? []) {
    column.tooltipTemplate = (value, row, col) => {
      const selector = `.dhx_grid-row[data-dhx-id="${CSS.escape(String(row.id))}"] > [data-dhx-col-id="${CSS.escape(String(col.id))}"]`;
      const cell = grid.getRootNode()?.querySelector<HTMLElement>(selector);
      if (!cell || !hasClippedText(cell)) return "";
      return col.template ? col.template(value, row, col) : String(value ?? "");
    };
  }
}
