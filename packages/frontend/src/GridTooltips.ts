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
