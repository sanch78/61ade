import { awaitRedraw } from "@dhtmlx/suite";
import { requestConfirmation } from "../../MessageDialog";
import { isIconClass } from "../../RecordPresentation";
import { signalOf } from "../../api/Events";
import { openWindow } from "../../api/services";
import type { ProgressDialog, ProgressOptions, ProgressStop, StepDefinition, StepState } from "../../api/types";
import { Steps, checkSteps } from "./Steps";

const invalid = (reason: string) => new TypeError("61ade: ui.progress: " + reason + ".");
const plain = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const percentOf = (value: unknown): number | null => {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) throw invalid("percent is a number from 0 to 100 or null");
  return value;
};
const stopOf = (value: unknown): ProgressStop => {
  const stop = (value && typeof value === "object" ? value : {}) as Partial<ProgressStop>, confirm = stop.confirm;
  if (!plain(stop.label)) throw invalid("stop.label is plain text");
  if (stop.icon !== undefined && !isIconClass(stop.icon)) throw invalid("stop.icon is one icon class pair (bi bi-<name>)");
  if (confirm !== undefined && !(confirm && typeof confirm === "object" && plain(confirm.title) && plain(confirm.message) && plain(confirm.confirmLabel))) throw invalid("stop.confirm has a plain-text title, message and confirmLabel");
  return { label: stop.label, icon: stop.icon, confirm: confirm && { title: confirm.title, message: confirm.message, confirmLabel: confirm.confirmLabel } };
};

/**
 * A blocking progress dialog (`app.ui.progress`, docs/dialogs.md#progress): a modal framework window without a close
 * button or Escape, holding the message (`role="status"`), a native `<progress>`, the optional `Steps` (the only part
 * that scrolls) and the optional stop command in a footer. While it is open a `beforeunload` guard asks before the tab
 * is left. The stop command, else the dialog itself, takes the focus; closing it gives the focus back (ModalWindows).
 */
export function openProgress(options: ProgressOptions): ProgressDialog {
  if (!options || typeof options !== "object") throw invalid("needs options");
  for (const key of ["title", "message"] as const) if (!plain(options[key])) throw invalid(key + " is plain text");
  const initial = options.steps === undefined ? undefined : checkSteps(options.steps, "ui.progress");
  const start = options.percent === undefined ? null : percentOf(options.percent);
  if (start === null && options.percent === null) throw invalid("percent is a number from 0 to 100");
  if (options.signal !== undefined && !(options.signal instanceof AbortSignal)) throw invalid("signal is an AbortSignal");
  const stop = options.stop === undefined ? undefined : stopOf(options.stop);

  const root = document.createElement("div"), body = document.createElement("div"), text = document.createElement("p"), bar = document.createElement("progress");
  root.className = "blade-progress";
  root.tabIndex = -1;
  body.className = "blade-progress__body";
  text.className = "blade-progress__message";
  text.setAttribute("role", "status");
  text.setAttribute("aria-live", "polite");
  text.textContent = options.message;
  bar.className = "blade-progress__bar";
  bar.max = 100;
  bar.setAttribute("aria-label", options.title);
  const percent = (value: number | null) => { if (value === null) bar.removeAttribute("value"); else bar.value = value; };
  percent(start);
  body.append(text, bar);
  root.append(body);

  const win = openWindow({ title: options.title, modal: true, closable: false, fit: true, width: 420, height: 200, resizable: false });
  let list: Steps | undefined;
  const showSteps = (steps: StepDefinition[], current: string) => {
    if (list) { list.steps(steps, current); return; }
    const place = document.createElement("div");
    place.className = "blade-progress__steps";
    body.append(place);
    list = new Steps({ steps, label: options.title, current, signal: win.signal });
    list.mount(place);
  };
  if (initial) showSteps(initial, initial[0].id);

  // The stop command: one footer button, disabled (still focusable) for good once it asked to stop.
  const handlers = new Set<(payload: Record<string, never>) => void>();
  const footer = document.createElement("div"), button = document.createElement("button");
  let offered = !!stop, stopping = false, asking: AbortController | undefined;
  const paintStop = () => {
    footer.hidden = !offered;
    button.classList.toggle("dhx_button--disabled", stopping);
    if (stopping) button.setAttribute("aria-disabled", "true"); else button.removeAttribute("aria-disabled");
  };
  if (stop) {
    footer.className = "blade-progress__footer";
    button.type = "button";
    button.className = "dhx_button dhx_button--size_medium dhx_button--view_flat dhx_button--color_secondary blade-progress__stop";
    if (stop.icon) { const icon = document.createElement("span"); icon.className = "dhx_button__icon " + stop.icon; icon.setAttribute("aria-hidden", "true"); button.append(icon); }
    const label = document.createElement("span");
    label.className = "dhx_button__text";
    label.textContent = stop.label;
    button.append(label);
    footer.append(button);
    root.append(footer);
    paintStop();
    // A held Enter or Space (the key that started the operation) does not repeat into the command.
    button.addEventListener("keydown", event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); });
    button.addEventListener("click", async () => {
      if (stopping || asking || win.signal.aborted) return;
      if (stop.confirm) {
        const ask = asking = new AbortController();
        const yes = await requestConfirmation({ severity: "warning", ...stop.confirm }, ask.signal);
        if (asking === ask) asking = undefined;
        if (!yes || ask.signal.aborted || !offered || win.signal.aborted) return;
      }
      stopping = true;
      paintStop();
      for (const handler of [...handlers]) {
        if (win.signal.aborted) break;
        try { handler({}); } catch (error) { console.error(error); }
      }
    });
  }

  win.attach(root);
  void awaitRedraw().then(() => { if (!win.signal.aborted) { void win.fit(); (offered ? button : root).focus({ preventScroll: true }); } });
  // The browser's leave confirmation, as the uploader's while it sends files; one handler per dialog, so closing one
  // dialog keeps the guard of another that is still open.
  const leaving = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
  addEventListener("beforeunload", leaving);
  win.signal.addEventListener("abort", () => { removeEventListener("beforeunload", leaving); asking?.abort(); handlers.clear(); }, { once: true });
  if (options.signal?.aborted) win.close();
  else options.signal?.addEventListener("abort", () => win.close(), { once: true, signal: win.signal });

  const step = (id: string, state?: StepState) => {
    if (!list) throw new Error(`61ade: ui.progress has no step "${id}".`);
    if (state === undefined) list.current(id); else list.state(id, state);
  };
  return {
    signal: win.signal,
    // A message of another height (one more wrapped line) refits the window; the same height keeps it where it is.
    message(value) {
      if (win.signal.aborted) return;
      const before = text.offsetHeight;
      text.textContent = String(value);
      if (text.offsetHeight !== before) void win.fit();
    },
    percent(value) { if (!win.signal.aborted) percent(percentOf(value)); },
    step: id => step(id),
    state: (id, state) => step(id, state),
    steps(steps, current) {
      const next = checkSteps(steps, "ui.progress");
      if (current !== undefined && !next.some(item => item.id === current)) throw invalid("current names a declared step");
      if (win.signal.aborted) return;
      const now = list?.states().find(item => item.state === "current")?.id;
      showSteps(next, current ?? (next.some(item => item.id === now) ? now! : next[0].id));
      void win.fit();
    },
    stoppable(on) {
      if (typeof on !== "boolean") throw invalid("stoppable takes a boolean");
      if (!stop) throw new Error("61ade: ui.progress has no stop command.");
      if (win.signal.aborted) return;
      const shown = offered;
      if (!on) asking?.abort();
      const focused = footer.contains(document.activeElement);
      offered = on;
      paintStop();
      if (!on && focused) root.focus({ preventScroll: true });
      if (on !== shown) void win.fit();
    },
    on(event, handler, onOptions) {
      if (event !== "stop") throw invalid(`there is no "${String(event)}" event`);
      if (typeof handler !== "function") throw invalid("an event handler is a function");
      const signal = signalOf(onOptions, "ui.progress on");
      const release = () => { handlers.delete(handler); };
      if (win.signal.aborted || signal?.aborted) return release;
      handlers.add(handler);
      signal?.addEventListener("abort", release, { once: true, signal: win.signal });
      return release;
    },
    close: () => win.close(),
  };
}
