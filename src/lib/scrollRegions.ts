/**
 * Keyboard access to horizontally scrolling regions (WCAG 2.1.1, 2.1.3; IPA-D2).
 *
 * Wide tables sit in `overflow-x-auto` wrappers. When such a wrapper actually
 * overflows and contains nothing focusable, keyboard users cannot scroll it.
 * This watcher makes exactly those wrappers focusable (tabindex="0"), gives
 * them role="region" and an accessible name, and removes all three again when
 * the content fits, so non-scrolling wrappers never add an empty tab stop.
 *
 * It applies to every current and future wrapper without per-component code.
 * The same module is used by IPA Library and the compiled IPA Demo.
 * A wrapper can name itself with `data-region-label`; otherwise the name comes
 * from its aria-label, the nearest preceding heading, or a table caption.
 * Attributes the component set itself are never removed.
 */

/** Default candidates: Tailwind overflow wrappers, preformatted blocks and explicit opt-ins. */
export const DEFAULT_CANDIDATES = '[class*="overflow-x-auto"], [class*="overflow-auto"], pre, [data-scroll-region]';
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), summary, [contenteditable="true"]';
const MANAGED = "data-scroll-managed";

function scrollable(element: HTMLElement): boolean {
  const style = getComputedStyle(element);
  const scrollsX = element.scrollWidth > element.clientWidth + 1 && !["visible", "hidden", "clip"].includes(style.overflowX);
  const scrollsY = element.scrollHeight > element.clientHeight + 1 && !["visible", "hidden", "clip"].includes(style.overflowY);
  return scrollsX || scrollsY;
}

function labelFor(element: HTMLElement): string {
  const explicit = element.getAttribute("data-region-label");
  if (explicit) return explicit;
  const caption = element.querySelector("caption")?.textContent?.trim();
  if (caption) return caption;
  let node: Element | null = element;
  while (node && node !== document.body) {
    let sibling = node.previousElementSibling;
    while (sibling) {
      const heading = sibling.matches("h1,h2,h3,h4,h5,h6") ? sibling : sibling.querySelector("h1,h2,h3,h4,h5,h6");
      if (heading?.textContent?.trim()) return `${heading.textContent.trim()} (scrollable)`;
      sibling = sibling.previousElementSibling;
    }
    node = node.parentElement;
  }
  return "Scrollable content";
}

export function updateScrollRegion(element: HTMLElement): void {
  if (element.tagName === "MAIN" || element.tagName === "BODY") return;
  const needs = scrollable(element) && !element.querySelector(FOCUSABLE);
  const managed = element.hasAttribute(MANAGED);
  if (needs && !managed && !element.hasAttribute("tabindex")) {
    element.setAttribute("tabindex", "0");
    const added: string[] = ["tabindex"];
    if (!element.hasAttribute("role")) { element.setAttribute("role", "region"); added.push("role"); }
    if (!element.hasAttribute("aria-label") && !element.hasAttribute("aria-labelledby")) {
      element.setAttribute("aria-label", labelFor(element));
      added.push("aria-label");
    }
    element.setAttribute(MANAGED, added.join(" "));
  } else if (needs && managed) {
    // Keep a label we generated in step with a heading that changed.
    if ((element.getAttribute(MANAGED) ?? "").split(" ").includes("aria-label")) {
      const label = labelFor(element);
      if (element.getAttribute("aria-label") !== label) element.setAttribute("aria-label", label);
    }
  } else if (!needs && managed) {
    // Never pull the tab stop out from under the keyboard user; tidy up once focus has left.
    if (element === document.activeElement) {
      element.addEventListener("blur", () => updateScrollRegion(element), { once: true });
      return;
    }
    for (const name of (element.getAttribute(MANAGED) ?? "").split(" ")) if (name) element.removeAttribute(name);
    element.removeAttribute(MANAGED);
  }
}

export function installScrollRegions(root: HTMLElement = document.body, candidates = DEFAULT_CANDIDATES): () => void {
  const CANDIDATES = candidates;
  let frame = 0;
  let full = true;
  const pending = new Set<HTMLElement>();
  const observed = new Set<Element>();
  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const target = entry.target as HTMLElement;
      const wrapper = target.matches(CANDIDATES) ? target : target.parentElement;
      if (wrapper) updateScrollRegion(wrapper);
    }
  });
  const track = (element: HTMLElement) => {
    if (!observed.has(element)) {
      observed.add(element);
      resize.observe(element);
      if (element.firstElementChild) resize.observe(element.firstElementChild);
    }
    updateScrollRegion(element);
  };
  // Only candidates touched by a mutation are re-measured, so typing in live search does not
  // force a layout of every scroll container on the page.
  const run = () => {
    frame = 0;
    if (full) root.querySelectorAll<HTMLElement>(CANDIDATES).forEach(track);
    else for (const element of pending) if (element.isConnected) track(element);
    full = false;
    pending.clear();
    for (const element of observed) if (!element.isConnected) { resize.unobserve(element); observed.delete(element); }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(run); };
  const mutations = new MutationObserver((records) => {
    for (const record of records) {
      const target = record.target instanceof HTMLElement ? record.target : record.target.parentElement;
      const around = target?.closest<HTMLElement>(CANDIDATES);
      if (around) pending.add(around);
      record.addedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        if (node.matches(CANDIDATES)) pending.add(node);
        node.querySelectorAll<HTMLElement>(CANDIDATES).forEach((element) => pending.add(element));
      });
    }
    if (pending.size) schedule();
  });
  mutations.observe(root, { childList: true, subtree: true });
  const onResize = () => { full = true; schedule(); };
  window.addEventListener("resize", onResize);
  schedule();
  return () => {
    if (frame) cancelAnimationFrame(frame);
    mutations.disconnect();
    resize.disconnect();
    window.removeEventListener("resize", onResize);
  };
}
