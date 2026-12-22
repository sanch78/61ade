import { t } from "./I18n";
import { holdInert } from "./ModalWindows";
import { copyText } from "./Clipboard";

/** Semantics of a message; independent of how the user answers it. */
export type DialogSeverity = "neutral" | "warning" | "danger";
/** `acknowledge`: one OK button. `confirm`: Confirm + Cancel. */
export type DialogMode = "acknowledge" | "confirm";
export type DialogOptions = {
  message: string;
  title?: string;
  severity?: DialogSeverity;
  mode?: DialogMode;
  okLabel?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Confirm mode only. Default: `cancel` for danger, `confirm` otherwise. Never overridable to confirm for danger. */
  initialFocus?: "confirm" | "cancel";
  /**
   * Acknowledge mode: a value to copy, such as a one-time secret. It stands selected in a read-only field with a
   * Copy button between the message and the button, and the dialog stays until the user closes it.
   */
  copyValue?: string;
};
/** One answer of a multiple-choice dialog; Cancel is always added and resolves `null`. */
export type DialogChoice = { value: string; label: string };

// Distinct glyph per severity so meaning never depends on colour alone.
const ICONS: Record<DialogSeverity, string> = {
  neutral: 'bi bi-info-circle',
  warning: 'bi bi-exclamation-triangle',
  danger: 'bi bi-x-octagon',
};
const open: { node: HTMLElement; close: (value: boolean | string, escaped?: boolean) => void }[] = [];

const severityLabel = (s: DialogSeverity) => s === "danger" ? t("Hiba") : s === "warning" ? t("Figyelmeztetés") : t("Információ");

/**
 * Modal alert/confirm dialog for every 61ade caller. Resolves `true` for OK/Confirm and `false` for Cancel.
 * Keyboard: Tab/Shift+Tab stay inside the dialog; Enter activates only the focused button;
 * Escape = OK in acknowledgement mode and always Cancel (false) in confirm mode; a backdrop click does nothing.
 * Danger confirmations start on Cancel, so a stray Enter never confirms.
 */
export function showDialog(options: DialogOptions, signal?: AbortSignal): Promise<boolean> {
  return present(options, undefined, undefined, signal) as Promise<boolean>;
}

/** Choice mode: the given answers plus Cancel; Escape and Cancel resolve `null`, focus starts on Cancel. */
export function requestChoice(options: Omit<DialogOptions, "mode" | "confirmLabel" | "initialFocus"> & { choices: DialogChoice[] }): Promise<string | null> {
  return present({ ...options, mode: "confirm", initialFocus: "cancel" }, options.choices).then(value => typeof value === "string" ? value : null);
}

/**
 * Choice mode with an "apply to all" checkbox between the message and the buttons (for example one
 * conflict decision for the rest of a batch). Resolves `{value, all}`, or `null` for Cancel/Escape;
 * focus starts on Cancel and the checkbox joins the Tab cycle. Space toggles it; Enter does nothing there.
 */
export function requestChoiceAll(options: Omit<DialogOptions, "mode" | "confirmLabel" | "initialFocus"> & { choices: DialogChoice[]; applyToAll: string }): Promise<{ value: string; all: boolean } | null> {
  const all = { label: options.applyToAll, checked: false };
  return present({ ...options, mode: "confirm", initialFocus: "cancel" }, options.choices, all).then(value => typeof value === "string" ? { value, all: all.checked } : null);
}

/** `signal` (framework-internal) closes the dialog as dismissed, like `closeDialogs`, when its owner goes away. */
function present(options: DialogOptions, choices?: DialogChoice[], applyAll?: { label: string; checked: boolean }, signal?: AbortSignal): Promise<boolean | string> {
  const severity = options.severity ?? "neutral", confirmMode = options.mode === "confirm";
  const title = options.title || (severity === "danger" ? (confirmMode ? t("Veszélyes művelet") : t("Hiba")) : severity === "warning" ? t("Figyelmeztetés") : confirmMode ? t("Megerősítés") : t("Információ"));
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const id = `blade-dialog-${Math.random().toString(36).slice(2)}`;

  const overlay = document.createElement("div");
  overlay.className = "blade-dialog-overlay";
  const box = document.createElement("div");
  box.className = `dhx_widget blade-dialog blade-dialog--${severity} blade-dialog--${options.mode ?? "acknowledge"}`;
  box.setAttribute("role", "alertdialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", `${id}-title`);
  box.setAttribute("aria-describedby", `${id}-message`);
  box.tabIndex = -1;

  const header = document.createElement("div");
  header.className = "blade-dialog__header";
  const icon = document.createElement("span");
  icon.setAttribute("class", "blade-dialog__icon");
  icon.setAttribute("role", "img");
  icon.setAttribute("aria-label", severityLabel(severity));
  icon.innerHTML = `<span class="${ICONS[severity]}" aria-hidden="true"></span>`;
  const heading = document.createElement("h2");
  heading.className = "blade-dialog__title";
  heading.id = `${id}-title`;
  heading.textContent = title;
  header.append(icon, heading);

  const body = document.createElement("div");
  body.className = "blade-dialog__body";
  body.id = `${id}-message`;
  body.textContent = options.message;
  body.hidden = !options.message;

  const footer = document.createElement("div");
  footer.className = "blade-dialog__footer";
  const button = (label: string, kind: "primary" | "cancel" | "choice") => {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.className = `dhx_button dhx_button--size_medium blade-dialog__button blade-dialog__button--${kind} ` +
      (kind === "cancel" ? "dhx_button--view_link dhx_button--color_primary" : kind === "choice" ? "dhx_button--view_flat dhx_button--color_secondary" : `dhx_button--view_flat dhx_button--color_${severity === "danger" ? "danger" : "primary"}`);
    return node;
  };
  const primary = button(confirmMode ? (options.confirmLabel || t("Megerősítés")) : (options.okLabel || t("Rendben")), "primary");
  primary.dataset.bladeDialogAction = confirmMode ? "confirm" : "ok";
  const cancel = confirmMode ? button(options.cancelLabel || t("Mégse"), "cancel") : null;
  if (cancel) cancel.dataset.bladeDialogAction = "cancel";
  const answers = (choices ?? []).map((choice, index) => {
    const node = button(choice.label, index ? "choice" : "primary");
    node.dataset.bladeDialogAction = "choice:" + choice.value;
    return node;
  });
  footer.append(...(choices ? [...answers, cancel!] : cancel ? [primary, cancel] : [primary]));

  // Optional "apply to all" checkbox: a native control between the message and the buttons.
  let checkbox: HTMLInputElement | null = null;
  const extra: HTMLElement[] = [];
  if (applyAll) {
    const label = document.createElement("label");
    label.className = "blade-dialog__all";
    checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "blade-dialog__all-input";
    checkbox.dataset.bladeDialogAll = "";
    const text = document.createElement("span");
    text.textContent = applyAll.label;
    label.append(checkbox, text);
    extra.push(label);
  }
  // Copyable value: a read-only field (selected on open, so Ctrl+C works at once) and its Copy button.
  let copyField: HTMLInputElement | null = null, copyButton: HTMLButtonElement | null = null;
  if (options.copyValue !== undefined && !confirmMode) {
    const row = document.createElement("div");
    row.className = "blade-dialog__copy";
    copyField = document.createElement("input");
    copyField.type = "text";
    copyField.readOnly = true;
    copyField.value = options.copyValue;
    copyField.className = "dhx_input blade-dialog__copy-input";
    copyField.setAttribute("aria-label", title);
    copyField.spellcheck = false;
    copyButton = button(t("Másolás"), "choice");
    copyButton.dataset.bladeDialogAction = "copy";
    const field = copyField, copy = copyButton, label = copy.textContent!;
    field.addEventListener("focus", () => field.select());
    copy.addEventListener("click", async () => {
      copy.textContent = await copyText(field.value) ? t("Másolva.") : t("A másolás nem sikerült.");
      field.focus();
      setTimeout(() => { if (copy.isConnected) copy.textContent = label; }, 2500);
    });
    row.append(copyField, copyButton);
    extra.push(row);
  }
  box.append(header, body, ...extra, footer);
  overlay.append(box);

  return new Promise<boolean | string>(resolve => {
    // Everything behind the dialog becomes inert, counted with the modal windows' holds (any closing order).
    let release = () => {};
    let done = false;
    const entry = {
      node: overlay,
      close: (value: boolean | string) => {
        if (done) return;
        done = true;
        if (applyAll && checkbox) applyAll.checked = checkbox.checked;
        document.removeEventListener("keydown", keydown, true);
        overlay.remove();
        release();
        open.splice(open.indexOf(entry), 1);
        if (previous?.isConnected) previous.focus({ preventScroll: true });
        resolve(value);
      },
    };
    const focusables = () => {
      const list = [...(checkbox ? [checkbox] : []), ...(copyField && copyButton ? [copyField, copyButton] : []), ...Array.from(footer.querySelectorAll<HTMLElement>("button"))];
      return body.scrollHeight > body.clientHeight ? [body, ...list] : list;
    };
    // The key press that opened the dialog (e.g. Enter committing an inline edit) must not
    // also activate its focused button: keyboard clicks count only after a new key press, and the
    // repeats of a key held down since then are not one.
    let pressed = false;
    const activate = (value: boolean | string) => (event: MouseEvent) => { if (event.detail > 0 || pressed) entry.close(value); };
    const keydown = (event: KeyboardEvent) => {
      // Only the top dialog takes keys, and not while a modal window shown later covers it (inert).
      if (open[open.length - 1] !== entry || overlay.hasAttribute("inert")) return;
      if (!event.repeat) pressed = true;
      if (event.key === "Escape" || event.key === "Esc") {
        event.preventDefault();
        event.stopImmediatePropagation();
        entry.close(!confirmMode);
      } else if (event.key === "Tab") {
        const list = focusables(), index = list.indexOf(document.activeElement as HTMLElement);
        if (!list.length) return;
        const next = event.shiftKey ? (index <= 0 ? list.length - 1 : index - 1) : (index < 0 || index === list.length - 1 ? 0 : index + 1);
        event.preventDefault();
        list[next].focus();
      } else if (event.key === "Enter" && !(document.activeElement instanceof HTMLButtonElement)) {
        // Enter never reaches a button the user has not focused.
        event.preventDefault();
      }
    };
    primary.addEventListener("click", activate(true));
    answers.forEach((node, index) => node.addEventListener("click", activate(choices![index].value)));
    cancel?.addEventListener("click", activate(false));
    if (signal?.aborted) { done = true; resolve(false); return; }
    signal?.addEventListener("abort", () => entry.close(false), { once: true });
    open.push(entry);
    release = holdInert(Array.from(document.body.children));
    document.addEventListener("keydown", keydown, true);
    document.body.append(overlay);
    const focusCancel = confirmMode && (severity === "danger" || options.initialFocus === "cancel");
    (copyField ?? (focusCancel && cancel ? cancel : primary)).focus({ preventScroll: true });
    // Long messages scroll inside the body; make that region reachable by keyboard.
    if (body.scrollHeight > body.clientHeight) { body.tabIndex = 0; body.setAttribute("role", "document"); }
  });
}

export const acknowledge = (options: Omit<DialogOptions, "mode">) => showDialog({ ...options, mode: "acknowledge" });

/** Static, non-modal markup with the dialog look (header, glyph, message) for an in-place notice. */
export function noticeMarkup(options: { title: string; message: string; severity?: DialogSeverity }): string {
  const severity = options.severity ?? "neutral", box = document.createElement("div");
  box.className = `dhx_widget blade-dialog blade-dialog--${severity} blade-notice`;
  box.setAttribute("role", "status");
  const header = document.createElement("div"), heading = document.createElement("h2"), body = document.createElement("div");
  header.className = "blade-dialog__header";
  header.innerHTML = `<span class="blade-dialog__icon" role="img"><span class="${ICONS[severity]}" aria-hidden="true"></span></span>`;
  header.firstElementChild!.setAttribute("aria-label", severityLabel(severity));
  heading.className = "blade-dialog__title"; heading.textContent = options.title;
  body.className = "blade-dialog__body"; body.textContent = options.message;
  header.append(heading); box.append(header, body);
  return box.outerHTML;
}
export const requestConfirmation = (options: Omit<DialogOptions, "mode">, signal?: AbortSignal) => showDialog({ ...options, mode: "confirm" }, signal);
/** Closes every open dialog as dismissed (Cancel/OK); used when the owning view is destroyed. */
export const closeDialogs = () => [...open].reverse().forEach(entry => entry.close(false));
