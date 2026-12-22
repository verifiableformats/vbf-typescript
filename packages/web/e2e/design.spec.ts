import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

const examples = `${process.env.VBF_RUST ?? new URL("../../../.vbf-rust", import.meta.url).pathname}/examples`;
const styled = readFileSync(`${examples}/app-styled.vbf.json`, "utf8");

test.use({ serviceWorkers: "block" });

/** Opens the styled example and waits for its first screen. */
async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  // Fonts from the web are not part of the test: a font that does not load falls back.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ body: "", contentType: "text/css" }));
  await page.route(
    (url) => url.pathname === "/files/styled.vbf.json",
    (route) => route.fulfill({ body: styled, contentType: "application/json" }),
  );
  await page.goto("/?file=/files/styled.vbf.json");
  await expect(page.getByText("Walk for 20 minutes")).toBeVisible();
  return errors;
}

/** A computed style of an element. */
function css(locator: Locator, name: string): Promise<string> {
  return locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), name);
}

test("each part is drawn with its CSS: named styles, the style of its kind and its own", async ({ page }) => {
  const errors = await open(page);

  const title = page.getByText("Today", { exact: true });
  expect(await css(title, "font-size")).toBe("40px");
  expect(await css(title, "font-family")).toContain("Fraunces");

  const about = page.getByRole("button", { name: "About" });
  expect(await css(about, "background-color")).toBe("rgb(11, 93, 59)");
  expect(await css(about, "border-top-left-radius")).toBe("999px");
  expect(await css(about, "color")).toBe("rgb(243, 239, 228)");
  expect(await css(page.locator("#vbf input[type=range]"), "accent-color")).toBe("rgb(11, 93, 59)");

  const habit = page.locator(".vbf-s-habit");
  await expect(habit).toHaveCount(1);
  expect(await css(habit, "border-top-left-radius")).toBe("24px");
  // The part's own declarations come after its named style, so they win.
  expect(await css(habit, "column-gap")).toBe("16px");

  const app = page.locator("#vbf");
  expect(await css(app, "background-color")).toBe("rgb(243, 239, 228)");

  // An icon of the shared set is drawn with its font, in the colour its style gives it.
  const icon = page.locator("i.material-icons");
  expect(await css(icon, "font-family")).toContain("Material Icons");
  expect(await css(icon, "color")).toBe("rgb(11, 93, 59)");

  // The modal opens from its button.
  await about.click();
  await expect(page.getByText("Small steps, every day.")).toBeVisible();

  expect(errors).toEqual([]);
});

test("the design follows the dark mode through its variables", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  const about = page.getByRole("button", { name: "About" });
  expect(await css(about, "background-color")).toBe("rgb(95, 211, 154)");
  expect(await css(page.locator("#vbf"), "background-color")).toBe("rgb(13, 26, 20)");
});

test("a hidden part leaves no hole: the parts around it sit one gap apart", async ({ page }) => {
  const file = {
    $schema: "vbf/0",
    name: "Gaps",
    uses: ["app@0.1.0"],
    parts: [
      {
        id: "home",
        kind: "app:Screen",
        title: "Gaps",
        start: true,
        children: ["row"],
      },
      {
        id: "row",
        kind: "app:Row",
        children: ["a", "b", "c"],
        style: { gap: 20, justifyContent: "flex-start" },
      },
      { id: "a", kind: "app:Text", text: "Left" },
      { id: "b", kind: "app:Text", text: "Hidden", visible: { expr: "false" } },
      { id: "c", kind: "app:Text", text: "Right" },
    ],
  };
  await page.route(
    (url) => url.pathname === "/files/gaps.vbf.json",
    (route) =>
      route.fulfill({
        body: JSON.stringify(file),
        contentType: "application/json",
      }),
  );
  await page.goto("/?file=/files/gaps.vbf.json");
  const left = await page.getByText("Left", { exact: true }).boundingBox();
  const right = await page.getByText("Right", { exact: true }).boundingBox();
  expect(left && right).toBeTruthy();
  expect(Math.round(right!.x - (left!.x + left!.width))).toBe(20);
});

test("a list draws a card for each record, filtered, sorted, side by side and empty in words", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const file = JSON.parse(readFileSync(`${examples}/app-cards.vbf.json`, "utf8"));
  file.parts[0].children.push("picked");
  file.parts.push({
    id: "picked",
    kind: "app:Text",
    value: { expr: "'Picked ' + state.picked" },
  });
  await page.route(
    (url) => url.pathname === "/files/cards.vbf.json",
    (route) =>
      route.fulfill({
        body: JSON.stringify(file),
        contentType: "application/json",
      }),
  );
  await page.goto("/?file=/files/cards.vbf.json");

  const risotto = page.getByText("Risotto", { exact: true });
  const tart = page.getByText("Tart", { exact: true });
  const soup = page.getByText("Soup", { exact: true });
  await expect(risotto).toBeVisible();
  const [first, second, third] = await Promise.all([risotto, tart, soup].map((name) => name.boundingBox()));
  // Sorted by price from the largest, in a grid: the first two side by side.
  expect(Math.round(first!.y)).toBe(Math.round(second!.y));
  expect(first!.x).toBeLessThan(second!.x);
  expect(third).toBeTruthy();

  // Each card's button acts on its own record.
  await page.getByRole("button", { name: "Pick" }).nth(1).click();
  await expect(page.getByText("Picked d3", { exact: true })).toBeVisible();
  // Only the chosen card takes the style that holds while it is chosen, and the next choice moves it.
  const card = (name: string) => page.locator(".a2ui-card").filter({ hasText: name });
  await expect(card("Tart")).toHaveCSS("outline-style", "solid");
  await expect(card("Risotto")).toHaveCSS("outline-style", "none");
  await page.getByRole("button", { name: "Pick" }).first().click();
  await expect(card("Risotto")).toHaveCSS("outline-style", "solid");
  await expect(card("Tart")).toHaveCSS("outline-style", "none");

  const search = page.getByLabel("Search");
  // A search box: words inside, and a label kept for assistive technology only.
  await expect(search).toHaveAttribute("placeholder", "Search the menu");
  const label = await page.locator("label", { hasText: "Search" }).boundingBox();
  expect(label!.width).toBeLessThanOrEqual(1);
  await search.fill("o");
  await expect(tart).toHaveCount(0);
  await expect(risotto).toBeVisible();
  await search.fill("zzz");
  await expect(page.getByText("No dish has that name.", { exact: true })).toBeVisible();
  await expect(risotto).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a padded screen stays as wide as the phone, and its buttons are written in the app's font", async ({ page }) => {
  const file = {
    $schema: "vbf/0",
    name: "Barber",
    uses: ["app@0.1.0"],
    parts: [
      { id: "look", kind: "app:Design", app: { fontFamily: "Georgia, serif" } },
      { id: "home", kind: "app:Screen", title: "Book", start: true, children: ["go"], style: { padding: "24px 20px" } },
      { id: "go", kind: "app:Button", label: "Book", style: { width: "100%", padding: "16px 20px" }, on: { go: "home" } },
    ],
  };
  await page.route(
    (url) => url.pathname === "/files/padded.vbf.json",
    (route) => route.fulfill({ body: JSON.stringify(file), contentType: "application/json" }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?file=/files/padded.vbf.json");

  const button = page.getByRole("button", { name: "Book" });
  await expect(button).toHaveCSS("font-family", "Georgia, serif");
  expect((await button.boundingBox())!.width).toBe(390 - 2 * 20);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("a screen has a space around it, which its style may take away", async ({ page }) => {
  const file = (style?: object) => ({
    $schema: "vbf/0",
    name: "Barber",
    uses: ["app@0.1.0"],
    parts: [
      { id: "home", kind: "app:Screen", title: "Book", start: true, children: ["go"], ...(style && { style }) },
      { id: "go", kind: "app:Button", label: "Book", style: { width: "100%" }, on: { go: "home" } },
    ],
  });
  await page.route(
    (url) => url.pathname.startsWith("/files/edge-"),
    (route) => {
      const styled = route.request().url().includes("edge-none");
      return route.fulfill({ body: JSON.stringify(file(styled ? { padding: 0 } : undefined)), contentType: "application/json" });
    },
  );
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, width] of [["edge-plain", 390 - 2 * 16], ["edge-none", 390]] as const) {
    await page.goto(`/?file=/files/${name}.vbf.json`);
    const button = page.getByRole("button", { name: "Book" });
    await expect(button).toBeVisible();
    expect((await button.boundingBox())!.width).toBe(width);
  }
});

test("rows chosen as a whole fill their list, in a column and in a grid", async ({ page }) => {
  const records = [
    { id: "s1", name: "Cut" },
    { id: "s2", name: "Hot towel shave" },
  ];
  const file = {
    $schema: "vbf/0",
    name: "Barber",
    uses: ["app@0.1.0"],
    needs: ["data"],
    data: { Service: { fields: { name: { type: "string" } }, access: { read: ["anyone"], write: ["anyone"] } } },
    records: { Service: records },
    parts: [
      { id: "look", kind: "app:Design", app: { color: "#10261d", fontFamily: "Georgia, serif" } },
      { id: "home", kind: "app:Screen", title: "Book", start: true, children: ["rows", "grid", "picked"], state: { picked: { type: "string" } } },
      ...["rows", "grid"].flatMap((id) => [
        { id, kind: "app:List", source: "Service", template: `${id}-row`, on_select: { set: "/picked", to: { expr: "item.id" } } },
        { id: `${id}-row`, kind: "app:Row", children: [`${id}-name`], style: { justifyContent: "space-between", backgroundColor: "#eee" } },
        { id: `${id}-name`, kind: "app:Text", value: { expr: "item.name" } },
      ]),
      { id: "picked", kind: "app:Text", value: { expr: "'Picked ' + state.picked" } },
    ],
  };
  Object.assign(file.parts.find((part) => part.id === "grid")!, {
    style: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 },
  });
  await page.route(
    (url) => url.pathname === "/files/barber.vbf.json",
    (route) => route.fulfill({ body: JSON.stringify(file), contentType: "application/json" }),
  );
  await page.goto("/?file=/files/barber.vbf.json");

  const [rows, grid] = [page.locator(".a2ui-list").nth(0), page.locator(".a2ui-list").nth(1)];
  await expect(grid.locator("a2ui-basic-row")).toHaveCount(2);
  const widths = (list: typeof rows) =>
    list.evaluate((element) => ({
      list: element.clientWidth,
      rows: [...element.querySelectorAll("a2ui-basic-row")].map((row) => Math.round(row.getBoundingClientRect().width)),
    }));
  const column = await widths(rows);
  expect(column.rows).toEqual([column.list, column.list]);
  const halves = await widths(grid);
  expect(halves.rows).toEqual([Math.round((halves.list - 10) / 2), Math.round((halves.list - 10) / 2)]);
  // The button around a row lends it neither its color nor its type.
  const name = rows.getByText("Cut", { exact: true });
  await expect(name).toHaveCSS("color", "rgb(16, 38, 29)");
  await expect(name).toHaveCSS("font-family", "Georgia, serif");
  await expect(name).toHaveCSS("font-weight", "400");
  await expect(name).toHaveCSS("font-size", "16px");
  await grid.locator("a2ui-basic-row").nth(1).click();
  await expect(page.getByText("Picked s2", { exact: true })).toBeVisible();
});

test("a part shown on a condition inside a card still reads its card's record", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const file = JSON.parse(readFileSync(`${examples}/app-cards.vbf.json`, "utf8"));
  file.parts[0].children.push("picked");
  file.parts.push({ id: "picked", kind: "app:Text", value: { expr: "'Picked ' + state.picked" } });
  const card = file.parts.find((part: { id: string }) => part.id === "dish");
  card.children = ["dish-name", "dish-price", "dish-actions"];
  // Only dishes over 20 can be picked, and the button says which.
  file.parts.push({
    id: "dish-actions",
    kind: "app:Column",
    children: ["dish-what", "dish-add"],
    visible: { expr: "item.price > 2000" },
  });
  file.parts.push({ id: "dish-what", kind: "app:Text", value: { expr: "'Pick the ' + item.name" } });
  await page.route(
    (url) => url.pathname === "/files/shown.vbf.json",
    (route) => route.fulfill({ body: JSON.stringify(file), contentType: "application/json" }),
  );
  await page.goto("/?file=/files/shown.vbf.json");

  await expect(page.getByText("Pick the Risotto", { exact: true })).toBeVisible();
  await expect(page.getByText("Pick the Tart", { exact: true })).toBeVisible();
  await expect(page.getByText("Pick the Soup", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pick" })).toHaveCount(2);
  await page.getByRole("button", { name: "Pick" }).nth(1).click();
  await expect(page.getByText("Picked d3", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a button shows an icon before words it computes, or its icon alone, and prices read as money", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(
    (url) => url.pathname === "/files/shop.vbf.json",
    (route) => route.fulfill({ body: readFileSync(`${examples}/app-shop.vbf.json`), contentType: "application/json" }),
  );
  await page.goto("/?file=/files/shop.vbf.json");

  const cart = page.getByRole("button", { name: "Cart (0)" });
  await expect(cart).toBeVisible();
  // The icon drawn as a path sits before the words, on one line, in the color of the words.
  const bag = cart.locator("svg path");
  await expect(bag).toHaveAttribute("d", "M6 7h12l-1 13H7L6 7zm3 0a3 3 0 0 1 6 0");
  const [icon, words] = await Promise.all([
    cart.locator("svg").boundingBox(),
    cart.getByText("Cart (0)").boundingBox(),
  ]);
  expect(icon!.x + icon!.width).toBeLessThanOrEqual(words!.x);
  expect(Math.abs(icon!.y + icon!.height / 2 - (words!.y + words!.height / 2))).toBeLessThan(4);

  // The icon alone, named for assistive technology.
  const saved = page.getByRole("button", { name: "Saved" });
  await expect(saved).toBeVisible();
  await expect(saved.getByText("Saved")).toHaveCount(0);

  await expect(page.getByText("$89.90", { exact: true })).toBeVisible();
  // On a primary button the icon takes the button's own words color, so it reads on the accent.
  const add = page.getByRole("button", { name: "Add" }).first();
  const [iconColor, wordsColor] = await Promise.all([
    add.locator(".a2ui-icon").evaluate((el) => getComputedStyle(el).color),
    add.locator(".a2ui-text").evaluate((el) => getComputedStyle(el).color),
  ]);
  expect(iconColor).toBe(wordsColor);
  await add.click();
  await expect(page.getByRole("button", { name: "Cart (1)" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a button's words take the size and weight of its style", async ({ page }) => {
  const file = {
    $schema: "vbf/0",
    name: "Big",
    uses: ["app@0.1.0"],
    parts: [
      {
        id: "home",
        kind: "app:Screen",
        title: "Big",
        hide_title: true,
        start: true,
        children: ["go"],
      },
      {
        id: "go",
        kind: "app:Button",
        label: "Buy now",
        on: { back: true },
        style: { fontSize: 22, fontWeight: 700 },
      },
    ],
  };
  await page.route(
    (url) => url.pathname === "/files/big.vbf.json",
    (route) =>
      route.fulfill({
        body: JSON.stringify(file),
        contentType: "application/json",
      }),
  );
  await page.goto("/?file=/files/big.vbf.json");
  const words = page.getByText("Buy now", { exact: true });
  await expect(words).toHaveCSS("font-size", "22px");
  await expect(words).toHaveCSS("font-weight", "700");
  // The screen leaves its title out.
  await expect(page.getByRole("heading", { name: "Big" })).toHaveCount(0);
});

test("a button set in a column puts its icon above its words, as a tab of a tab bar does", async ({ page }) => {
  const file = {
    $schema: "vbf/0",
    name: "Tabs",
    uses: ["app@0.1.0"],
    parts: [
      { id: "home", kind: "app:Screen", title: "Tabs", start: true, children: ["bar"] },
      { id: "bar", kind: "app:Row", children: ["shop", "saved"] },
      {
        id: "shop",
        kind: "app:Button",
        label: "Shop",
        icon: "home",
        variant: "plain",
        on: { back: true },
        style: { flexDirection: "column", fontSize: 12 },
      },
      { id: "saved", kind: "app:Button", label: "Saved", icon: "favorite", variant: "plain", on: { back: true } },
    ],
  };
  await page.route(
    (url) => url.pathname === "/files/tabs.vbf.json",
    (route) => route.fulfill({ body: JSON.stringify(file), contentType: "application/json" }),
  );
  await page.goto("/?file=/files/tabs.vbf.json");
  const above = async (name: string) => {
    const button = page.getByRole("button", { name });
    const [icon, words] = await Promise.all([
      button.locator(".a2ui-icon").boundingBox(),
      button.getByText(name, { exact: true }).boundingBox(),
    ]);
    return (
      icon!.y + icon!.height <= words!.y + 1 && Math.abs(icon!.x + icon!.width / 2 - (words!.x + words!.width / 2)) < 3
    );
  };
  expect(await above("Shop")).toBe(true);
  // A button with no such style keeps its icon before its words, on one line.
  expect(await above("Saved")).toBe(false);
});

test("a file without a design looks finished, and a design retunes it through a few tokens", async ({ page }) => {
  const file = JSON.parse(readFileSync(`${examples}/app-cards.vbf.json`, "utf8"));
  const open = async (name: string, body: unknown) => {
    await page.route(
      (url) => url.pathname === `/files/${name}.vbf.json`,
      (route) => route.fulfill({ body: JSON.stringify(body), contentType: "application/json" }),
    );
    await page.goto(`/?file=/files/${name}.vbf.json`);
    await expect(page.getByText("Risotto", { exact: true })).toBeVisible();
  };
  await open("plain", file);
  await expect(page.locator("#vbf")).toHaveCSS("background-color", "rgb(247, 247, 244)");
  await expect(page.locator("#vbf")).toHaveCSS("accent-color", "rgb(47, 84, 235)");
  const card = page.locator(".a2ui-card").first();
  await expect(card).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(card).toHaveCSS("border-top-left-radius", "14px");
  const pick = page.getByRole("button", { name: "Pick" }).first();
  await expect(pick).toHaveCSS("background-color", "rgb(47, 84, 235)");
  // Every pressable part and every field is at least 44 by 44 pixels, so a finger finds it.
  for (const target of [pick, page.getByRole("textbox").first()]) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
  }

  await expect(page.getByRole("heading", { name: "Menu" })).toHaveCSS("font-family", /system-ui/);

  file.parts.push({
    id: "look",
    kind: "app:Design",
    variables: { "--vbf-accent": "#c2410c", "--vbf-radius": "4px", "--vbf-title-font": "Georgia, serif" },
  });
  await open("tuned", file);
  await expect(page.getByRole("heading", { name: "Menu" })).toHaveCSS("font-family", "Georgia, serif");
  await expect(page.getByRole("button", { name: "Pick" }).first()).toHaveCSS("background-color", "rgb(194, 65, 12)");
  await expect(page.locator(".a2ui-card").first()).toHaveCSS("border-top-left-radius", "4px");
});

test("a file written again takes the place of the one shown, with no empty moment and at the same scroll", async ({ page }) => {
  const file = (title: string, color: string) => ({
    $schema: "vbf/0",
    name: "Barber",
    uses: ["app@0.1.0"],
    parts: [
      { id: "home", kind: "app:Screen", title: "Book", hide_title: true, start: true, children: ["title", "tall"] },
      { id: "title", kind: "app:Text", text: title, style: { color, position: "sticky", top: 0 } },
      { id: "tall", kind: "app:Text", text: "Hours", style: { height: 2400 } },
    ],
  });
  await page.route(
    (url) => url.pathname === "/files/again.vbf.json",
    (route) => route.fulfill({ body: JSON.stringify(file("First words", "rgb(10, 20, 30)")), contentType: "application/json" }),
  );
  await page.goto("/?file=/files/again.vbf.json");
  await expect(page.getByText("First words")).toBeVisible();
  await page.evaluate(() => scrollTo(0, 600));

  const seen = await page.evaluate(async (next) => {
    const frames: { words: string; height: number; scroll: number }[] = [];
    let watching = true;
    const watch = () => {
      const words = (document.querySelector("main")?.textContent ?? "").replace(/\s+/g, " ").trim();
      frames.push({ words, height: document.documentElement.scrollHeight, scroll: scrollY });
      if (watching) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    await window.vbf!.open(next);
    await new Promise((done) => setTimeout(done, 300));
    watching = false;
    return frames;
  }, JSON.stringify(file("Second words", "rgb(200, 20, 30)")));
  expect(seen.length).toBeGreaterThan(3);
  for (const frame of seen) {
    expect(frame.words).toMatch(/^(First|Second) words Hours$/);
    expect(frame.height).toBeGreaterThan(2400);
    expect(frame.scroll).toBe(600);
  }
  await expect(page.getByText("Second words")).toHaveCSS("color", "rgb(200, 20, 30)");
  await expect(page.getByText("First words")).toHaveCount(0);

  // One that does not read leaves what is shown.
  expect(await page.evaluate(() => window.vbf!.open("{ half").then(() => "opened", () => "kept"))).toBe("kept");
  await expect(page.getByText("Second words")).toBeVisible();
});
