import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

/**
 * Shared page structure for single-page navigation (IPA-D2). Same behaviour as IPA Library's
 * components/PageChrome.tsx; the skip link is styled by .skip-link in styles.css.
 *
 * - SkipLink: first focusable element, visible on focus (WCAG 2.4.1).
 * - usePageTitle: document.title follows the page's main heading,
 *   "Heading | IPA Library", and updates when the heading loads later (2.4.2).
 * - On client-side route changes (pathname only, not query strings such as
 *   live search), focus moves to the new page's heading so screen readers
 *   announce the page and keyboard users start at its content (2.4.3).
 *   The first load keeps the browser's normal focus.
 */
export const MAIN_ID = "main-content";
export const SITE_NAME = "IPA Library";

export function SkipLink() {
  return <a href={`#${MAIN_ID}`} className="skip-link" onClick={(event) => {
    // HashRouter owns the URL fragment, so move focus without changing the route.
    event.preventDefault();
    document.getElementById(MAIN_ID)?.focus();
  }}>Skip to main content</a>;
}

function heading(main: HTMLElement): HTMLElement | null {
  return main.querySelector<HTMLElement>("h1") ?? main.querySelector<HTMLElement>("h2");
}

export function titleFor(text: string | null | undefined, suffix = SITE_NAME): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  return clean ? `${clean} | ${suffix}` : suffix;
}

// The pathname whose focus was last handled. Module level, so it survives a layout remounting when
// navigation crosses from the public pages into administration (or back) and is not reset by
// effects running twice in development. null until the first page has loaded.
let lastHandledPath: string | null = null;

/** Returns a ref callback for the layout's <main>. A callback (not a RefObject) so the title
 *  observer attaches when <main> first mounts, even if the layout renders a loading state first. */
export function usePageChrome(suffix = SITE_NAME): (element: HTMLElement | null) => void {
  const { pathname } = useLocation();
  const [main, setMain] = useState<HTMLElement | null>(null);

  // Keep the title in step with the heading, including headings that render after data loads.
  useEffect(() => {
    if (!main) return;
    const update = () => { document.title = titleFor(heading(main)?.textContent, suffix); };
    update();
    const observer = new MutationObserver(update);
    observer.observe(main, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [main, suffix]);

  // Move focus to the new page's heading after client-side navigation.
  useEffect(() => {
    if (!main) return;
    if (lastHandledPath === null) { lastHandledPath = pathname; return; } // first load: browser default
    if (lastHandledPath === pathname) return;
    lastHandledPath = pathname;
    // If the user moves focus themselves while the page loads, leave it where they put it.
    const start = document.activeElement;
    const userMoved = () => document.activeElement !== start && document.activeElement !== document.body;
    let tries = 0;
    let timer = 0;
    const focus = () => {
      if (userMoved()) return;
      const target = heading(main);
      if (target) {
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: false });
      } else if (tries++ < 20) {
        timer = window.setTimeout(focus, 100);
      } else {
        main.focus();
      }
    };
    timer = window.setTimeout(focus, 0);
    return () => window.clearTimeout(timer);
  }, [pathname, main]);

  return setMain;
}
