/**
 * Accessibility release gate for the compiled IPA Demo (IPA-D2).
 *
 * Runs axe-core against the production build (dist/, or DEMO_SERVE_DIR for an
 * extracted release archive) for every route at desktop and 320 CSS px widths,
 * and in the states that matter: search results, a generated research brief,
 * an open document and the workspace after research. The assistant page is
 * audited as a route (it needs an in-browser model to answer).
 *
 * Standard: WCAG 2.0, 2.1 and 2.2, levels A and AA. Any violation fails. No
 * rule is excluded; a necessary exclusion would need a justification, narrow
 * selector and evidence here and in the library's docs/accessibility/LEDGER.md.
 * Set A11Y_REPORT=<file> to record results instead of failing.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import * as fs from "node:fs";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const REPORT = process.env.A11Y_REPORT;
// Recording mode never applies in CI or qualification, even if the variable leaks in.
if (REPORT && (process.env.CI || process.env.IPA_QUALIFICATION)) {
  throw new Error("A11Y_REPORT must not be set in CI or qualification: the accessibility gate would stop failing.");
}
const samples: unknown[] = [];

// WCAG 1.4.10: at 320 CSS px nothing outside a managed scroll region or table may force horizontal scrolling.
async function reflowOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // Any page-level horizontal scroll fails: wide content (tables included) must sit in its own scroll container.
    if (document.documentElement.scrollWidth <= window.innerWidth + 1) return [];
    const wide = Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1);
    const escaping = wide.filter((el) => !el.closest("[data-scroll-managed]"));
    const list = (escaping.length ? escaping : wide).slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
    return list.length ? list : [`document scrollWidth ${document.documentElement.scrollWidth}px`];
  });
}

async function audit(page: Page, name: string) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const violations = result.violations.map((v) => ({
    rule: v.id, impact: v.impact, criteria: v.tags.filter((t) => /^wcag\d{3,4}$/.test(t)), count: v.nodes.length,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
    summary: v.nodes[0]?.failureSummary?.split("\n").slice(0, 3).join(" "),
  }));
  const width = page.viewportSize()?.width ?? 0;
  if (width <= 320) {
    const overflow = await reflowOverflow(page);
    if (overflow.length) violations.push({ rule: "reflow-320", impact: "serious", criteria: ["wcag1410"], count: overflow.length,
      targets: overflow, summary: "Page scrolls horizontally" });
  }
  samples.push({ name, width, path: new URL(page.url()).hash || "/", violations });
  if (!REPORT) expect(violations, `${name} at ${width}px:\n${JSON.stringify(violations, null, 2)}`).toEqual([]);
}

async function route(page: Page, hash: string) {
  await page.goto(`./#${hash}`);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await expect(page.locator("main, [role=main]").first()).toBeVisible();
}

test.afterAll(() => {
  // Append: a failure restarts the worker, and each worker writes its own samples.
  if (REPORT) {
    const existing = fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, "utf-8")) : { samples: [] };
    fs.writeFileSync(REPORT, JSON.stringify({ tags: TAGS, samples: [...existing.samples, ...samples] }, null, 2) + "\n");
  }
});

const ROUTES = ["/", "/assistant", "/about", "/library", "/catalogue", "/courses", "/institutions", "/search", "/research",
  "/workspace", "/projects", "/history", "/qualification", "/help", "/help/assistant", "/help/catalogue",
  "/no-such-page"];

for (const width of [1280, 320]) {
  test(`every route at ${width}px`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 900 });
    const manifest = await (await page.request.get("./bundle/manifest.json")).json();
    const doc = manifest.documents?.[0]?.id ?? (await (await page.request.get("./bundle/library/documents.json")).json())[0].id;
    for (const hash of [...ROUTES, `/documents/${doc}`]) {
      await route(page, hash);
      await audit(page, hash);
    }
  });
}

test("interaction states", async ({ page }) => {
  test.setTimeout(180_000);
  await route(page, "/search");
  await page.getByPlaceholder(/Search the public library/).fill("open data");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible();
  await audit(page, "search results");

  await route(page, "/research");
  await page.getByPlaceholder(/Ask a research question/).fill("What are the objectives of open data?");
  await page.getByRole("button", { name: "Create research brief" }).click();
  await expect(page.getByText(/documents ·/)).toBeVisible();
  await audit(page, "research brief");

  await route(page, "/workspace");
  await audit(page, "workspace after research");
});

test("skip link, specific titles, one main heading and route focus", async ({ page }) => {
  for (const hash of ["/", "/library", "/search", "/research", "/workspace", "/help"]) {
    await route(page, hash);
    await expect(page.locator("main h1"), `${hash} has one h1`).toHaveCount(1);
    const heading = (await page.locator("main h1").innerText()).trim();
    await expect(page, `${hash} title follows its heading`).toHaveTitle(`${heading} | IPA Library`);
    await page.reload();  // a fresh load: hash navigation itself moves focus to the heading
    await expect(page.locator("main h1")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  }
  await route(page, "/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.locator("main h1")).toBeFocused();
  await expect(page).toHaveTitle("Library | IPA Library");
});

test("scrolling text blocks are keyboard reachable only while they overflow", async ({ page }) => {
  const doc = (await (await page.request.get("./bundle/library/documents.json")).json())[0].id;
  await page.setViewportSize({ width: 320, height: 900 });
  await route(page, `/documents/${doc}`);
  const blocks = page.locator("pre[data-scroll-managed]");
  await expect(blocks.first(), "an overflowing <pre> becomes a scroll region at 320px").toBeVisible();
  await expect(blocks.first()).toHaveAttribute("tabindex", "0");
  await expect(blocks.first()).toHaveAttribute("role", "region");
  await expect(blocks.first()).toHaveAttribute("aria-label", /.+/);
  // When the content stops overflowing (here: forced to wrap), the region and its tab stop are removed.
  await page.addStyleTag({ content: "pre.export { white-space: pre-wrap; overflow-wrap: anywhere; }" });
  await expect(page.locator("pre[data-scroll-managed]")).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// Keyboard focus and text spacing regression checks (WCAG 2.1.2, 2.4.7,
// 2.4.11, 1.4.12). Deterministic: they walk the real tab order in the browser.
// ---------------------------------------------------------------------------
async function tabWalk(page: Page, max = 300) {
  // Record every control's unfocused rendering first. Comparing against it later avoids
  // blurring and refocusing during the walk, which would itself disturb focus.
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    const look = (el: Element) => { const c = getComputedStyle(el); return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor, c.textDecorationLine].join("|"); };
    const w = window as unknown as { __unfocused?: WeakMap<Element, string>; __look?: (el: Element) => string };
    w.__look = look;
    w.__unfocused = new WeakMap();
    document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]').forEach((el) => w.__unfocused!.set(el, look(el)));
  });
  const stops: { name: string; indicator: boolean; obscured: string | null }[] = [];
  const order: string[] = [];
  let trap: string | null = null;
  let complete = false;
  let repeats = 0;
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      // A visible focus indicator is a difference between the focused and unfocused rendering
      // (outline, box shadow, border, background or underline), not merely the presence of a shadow.
      // Elements rendered after the walk began have no recorded baseline: require an outline then.
      const w = window as unknown as { __unfocused: WeakMap<Element, string>; __look: (el: Element) => string };
      const c = getComputedStyle(el);
      const outlined = c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0;
      const baseline = w.__unfocused.get(el);
      const indicator = outlined || (baseline !== undefined && baseline !== w.__look(el));
      const r = el.getBoundingClientRect();
      const onScreen = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
      const top = onScreen ? document.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1),
        Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1)) : null;
      const obscured = top && top !== el && !el.contains(top) && !top.contains(el) ? `${top.tagName}.${String((top as HTMLElement).className).slice(0, 40)}` : null;
      const name = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40);
      // Identity, not position or name: a stamp on the element itself, so two similar controls never collide.
      const counter = window as unknown as { __walk?: number };
      if (!el.dataset.walkStop) el.dataset.walkStop = String((counter.__walk = (counter.__walk ?? 0) + 1));
      return { name, indicator, obscured, key: el.dataset.walkStop };
    });
    if (!info) { complete = true; break; } // focus left the document: the walk wrapped to the browser
    if (info.key === order[order.length - 1]) {
      // Native date and time inputs take several Tab presses (one per segment) on the same element.
      if (++repeats > 6) { trap = `focus stays on "${info.name}"`; break; }
      continue;
    }
    repeats = 0;
    if (order.includes(info.key)) {
      // Returning to the first stop is a normal wrap; returning anywhere else is a keyboard trap.
      if (info.key === order[0]) complete = true;
      else trap = `focus cycles back to "${info.name}" after ${order.length} stops`;
      break;
    }
    order.push(info.key);
    stops.push({ name: info.name, indicator: info.indicator, obscured: info.obscured });
  }
  return { stops, trap, complete };
}

const TEXT_SPACING = "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }";

async function spacingProblems(page: Page) {
  await page.addStyleTag({ content: TEXT_SPACING });
  await page.waitForTimeout(200);
  return page.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page scrolls horizontally (${document.documentElement.scrollWidth}px)`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      const cs = getComputedStyle(el);
      if ((cs.overflow === "hidden" || cs.overflowY === "hidden") && el.scrollHeight > el.clientHeight + 2 && el.innerText.trim()
        && !el.closest(".sr-only") && cs.textOverflow !== "ellipsis" && !/line-clamp/.test(String(el.className)))
        out.push(`clipped: ${el.tagName}.${String(el.className).slice(0, 50)}`);
    }
    return out.slice(0, 5);
  });
}

test("tab order: every stop shows focus, is not obscured, and there is no keyboard trap", async ({ page }) => {
  for (const hash of ["/", "/library", "/search", "/assistant", "/research", "/workspace", "/documents/32", "/help"]) {
    await page.goto("about:blank");
    await page.goto(`./#${hash}`);
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await expect(page.locator("main h1")).toBeVisible();
    const { stops, trap, complete } = await tabWalk(page);
    expect(trap, `${hash}: keyboard trap`).toBeNull();
    expect(complete, `${hash}: tab walk finished (wrapped or left the page)`).toBe(true);
    expect(stops.length, `${hash}: tab order reaches content`).toBeGreaterThan(3);
    expect(stops[0].name, `${hash}: first stop`).toBe("Skip to main content");
    expect(stops.filter((s) => !s.indicator).map((s) => s.name), `${hash}: stops without a visible focus indicator`).toEqual([]);
    expect(stops.filter((s) => s.obscured).map((s) => `${s.name} under ${s.obscured}`), `${hash}: obscured focus`).toEqual([]);
  }
});

test("text spacing override (1.4.12) causes no loss of content", async ({ page }) => {
  for (const hash of ["/", "/library", "/documents/32", "/qualification", "/help"]) {
    await page.goto("about:blank");
    await page.goto(`./#${hash}`);
    await page.waitForLoadState("networkidle").catch(() => undefined);
    expect(await spacingProblems(page), `${hash} with WCAG text spacing`).toEqual([]);
  }
});
