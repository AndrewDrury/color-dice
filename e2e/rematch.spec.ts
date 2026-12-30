import type { Browser, Page } from "@playwright/test";
import {
  codeOf,
  createGame,
  expect,
  joinGame,
  type Player,
  pass,
  queueDice,
  startGame,
  test,
} from "./fixtures";
import { closeAll, expectGameOver, newPlayer, roll, uid, waitForRoller } from "./helpers";

declare const process: { env: Record<string, string | undefined> };

/** The score reveal covers the results until it finishes and "Show full score cards" closes it. */
async function skipCelebration(page: Page): Promise<void> {
  await page.getByTestId("rv-show-cards").click({ timeout: 30_000 });
  await expect(page.getByTestId("celebration")).toHaveCount(0);
  await page.locator(".g-final-cards-dismiss").click({ position: { x: 5, y: 5 } });
}

async function expectRecord(page: Page, name: string, tally: string): Promise<void> {
  const row = page.getByRole("dialog", { name: "Results" }).locator("tbody tr", { hasText: name });
  await expect(row.locator("td[data-record]")).toHaveText(tally);
}

type Table = { a: Player; b: Player; code: string };

/** Two players with a scripted opening (Alma first). */
async function twoPlayers(browser: Browser): Promise<Table> {
  const a = await newPlayer(browser, "Alma");
  const b = await newPlayer(browser, "Boris");
  const code = await createGame(a, {
    roomName: `Rematch ${uid()}`,
    password: "pw-rema",
    max: 2,
  });
  await queueDice(code, [6, 1]);
  await joinGame(b, code, "pw-rema");
  await startGame(a);
  return { a, b, code };
}

/** Taps the one Submit (a pass: nothing staged) on each page that shows it until `done` holds. */
async function passUntil(players: Player[], done: () => Promise<void>): Promise<void> {
  await expect(async () => {
    for (const { page } of players) {
      const btn = page.locator(".g-submit");
      if ((await btn.isVisible()) && (await btn.isEnabled())) {
        await pass(page);
      }
    }
    await done();
  }).toPass({ timeout: 25_000, intervals: [100] });
}

/** Seven turns of passing: Alma takes the 4th penalty on turn 7 and loses; Boris wins. */
async function playToTheEnd({ a, b }: Table): Promise<void> {
  for (let turn = 1; turn <= 7; turn++) {
    const active = turn % 2 === 1 ? a : b;
    const other = active === a ? b : a;
    expect(await waitForRoller([a, b])).toBe(active);
    await roll(active.page);
    // A tap on a socket that is (re)connecting is dropped silently (see `roll`), so keep tapping
    // Pass on whichever page still shows it until the server has moved on.
    const next = turn < 7 ? other.page.locator(".g-primary", { hasText: "Roll" }) : null;
    const done = next ?? active.page.getByRole("dialog", { name: "Results" });
    await passUntil([other, active], () => expect(done).toBeVisible({ timeout: 3000 }));
  }
}

/** Game 1 played out, celebration skipped, Alma asks for the rematch (Alma first again). */
async function startRematch(t: Table): Promise<void> {
  const { a, b, code } = t;
  await playToTheEnd(t);
  for (const p of [a, b]) {
    await expectGameOver(p.page);
    await skipCelebration(p.page);
  }
  await queueDice(code, [6, 1]);
  await a.page.getByRole("button", { name: "Rematch" }).click();
  const popup = b.page.getByRole("dialog", { name: "Rematch" });
  await expect(popup).toContainText("Alma wants a rematch");
  await expect(popup.locator(".rematch-avatar img")).toBeVisible();
  await expect(b.page.locator(".rematch-highlight")).toBeVisible();
  await b.page.getByRole("button", { name: "Accept Rematch" }).click();
}

test("rematch: game over shows the same record and a Rematch button on both screens", async ({
  browser,
}) => {
  const t = await twoPlayers(browser);
  const { a, b } = t;
  try {
    await playToTheEnd(t);
    await expectGameOver(a.page);
    await expectGameOver(b.page);
    for (const p of [a, b]) await skipCelebration(p.page);
    // Record (J5): Alma lost game 1, Boris won it. Same table on both screens.
    for (const p of [a, b]) {
      await expectRecord(p.page, "Alma", "0–0–1");
      await expectRecord(p.page, "Boris", "1–0–0");
    }
  } finally {
    await closeAll([a, b]);
  }
});

test("name and avatar can change between games, on the results and in the rematch popup", async ({
  browser,
}) => {
  const t = await twoPlayers(browser);
  const { a, b, code } = t;
  try {
    await playToTheEnd(t);
    for (const p of [a, b]) await skipCelebration(p.page);
    // Alma renames herself on the results card; Boris sees it at once.
    await a.page.getByRole("button", { name: "Change name or avatar" }).click();
    await a.page.getByLabel("Your name").fill("Almira");
    await expect(b.page.getByRole("dialog", { name: "Results" })).toContainText("Almira");
    if (process.env.REMATCH_SHOTS)
      await a.page.screenshot({ path: `${process.env.REMATCH_SHOTS}/results.png` });
    await queueDice(code, [6, 1]);
    await a.page.getByRole("button", { name: "Rematch" }).click();
    // Boris changes both in the popup, then accepts.
    const popup = b.page.getByRole("dialog", { name: "Rematch" });
    await expect(popup).toContainText("Almira wants a rematch");
    await b.page.setViewportSize({ width: 360, height: 640 });
    await popup.getByRole("button", { name: "Change name or avatar" }).click();
    await popup.getByLabel("Your name").fill("Boz");
    await popup
      .locator("label", { has: b.page.getByRole("radio", { name: /dancing cat/ }) })
      .click();
    await expect(popup.getByRole("radio", { name: /dancing cat/ })).toBeChecked();
    await expect(popup.getByRole("button", { name: "Accept Rematch" })).toBeInViewport({
      ratio: 1,
    });
    await b.page.waitForTimeout(process.env.REMATCH_SHOTS ? 4000 : 0);
    if (process.env.REMATCH_SHOTS)
      await b.page.screenshot({ path: `${process.env.REMATCH_SHOTS}/popup.png` });
    await popup.getByLabel("Your name").scrollIntoViewIfNeeded();
    if (process.env.REMATCH_SHOTS)
      await b.page.screenshot({ path: `${process.env.REMATCH_SHOTS}/popup2.png` });
    await popup.getByRole("button", { name: "Accept Rematch" }).click();
    await expect(a.page.locator(".g-code")).toContainText("Turn 1");
    await expect(a.page.getByText("Boz").first()).toBeVisible();
    await expect(b.page.getByText("Almira").first()).toBeVisible();
    // Remembered for the next room.
    await b.page.goto("/");
    await b.page.getByRole("button", { name: "Setup Game" }).first().click();
    await expect(b.page.getByLabel("Your name")).toHaveValue("Boz");
  } finally {
    await closeAll([a, b]);
  }
});

test("the table can move to another game from the rematch popup", async ({ browser }) => {
  const t = await twoPlayers(browser);
  const { a, b, code } = t;
  try {
    await playToTheEnd(t);
    for (const p of [a, b]) await skipCelebration(p.page);
    await b.page.setViewportSize({ width: 360, height: 640 });
    // Alma asks for a rematch, Boris counters with the other game, Alma accepts.
    await a.page.getByRole("button", { name: "Rematch" }).click();
    const popupB = b.page.getByRole("dialog", { name: "Rematch" });
    await expect(popupB).toContainText("Alma wants a rematch");
    if (process.env.REMATCH_SHOTS)
      await b.page.screenshot({ path: `${process.env.REMATCH_SHOTS}/switch.png` });
    await popupB.getByRole("button", { name: "Play Twin Dice instead" }).click();
    const popupA = a.page.getByRole("dialog", { name: "Rematch" });
    await expect(popupA).toContainText("Boris wants to play Twin Dice next");
    if (process.env.REMATCH_SHOTS)
      await a.page.screenshot({ path: `${process.env.REMATCH_SHOTS}/switch2.png` });
    await popupA.getByRole("button", { name: "Let's play" }).click();
    // Both land in the same new room with their names, and it starts by itself.
    for (const p of [a, b]) {
      await expect(p.page).not.toHaveURL(new RegExp(`game=${code}`), { timeout: 20_000 });
      await expect(
        p.page.locator(".g-main").or(p.page.getByTestId("rolloff-roll")).first(),
      ).toBeVisible({
        timeout: 30_000,
      });
      await expect(p.page.getByText("Alma").first()).toBeVisible();
      await expect(p.page.getByText("Boris").first()).toBeVisible();
    }
    expect(codeOf(a.page)).toBe(codeOf(b.page));
  } finally {
    await closeAll([a, b]);
  }
});

test("rematch keeps names, restarts at turn 1 with zero scores", async ({ browser }) => {
  const t = await twoPlayers(browser);
  const { a, b } = t;
  try {
    await startRematch(t);
    for (const p of [a, b]) {
      await expect(p.page.getByRole("dialog", { name: "Results" })).toHaveCount(0);
      await expect(p.page.locator(".g-code")).toContainText("Turn 1");
      // Scores are back to 0 (the opponent chip / sheet total).
      await expect(
        p.page.locator(".g-chip .num[data-total], [data-total]").first(),
      ).toHaveAttribute("data-total", "0");
      await expect(p.page.getByText("Alma").first()).toBeVisible();
      await expect(p.page.getByText("Boris").first()).toBeVisible();
    }
  } finally {
    await closeAll([a, b]);
  }
});

test("rematch: a second game (same scripted outcome) accumulates the record to 0–2 / 2–0", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const t = await twoPlayers(browser);
  const { a, b } = t;
  try {
    await startRematch(t);
    for (const p of [a, b]) await expect(p.page.locator(".g-code")).toContainText("Turn 1");
    await playToTheEnd(t);
    for (const p of [a, b]) {
      await expectGameOver(p.page);
      await skipCelebration(p.page);
      await expectRecord(p.page, "Alma", "0–0–2");
      await expectRecord(p.page, "Boris", "2–0–0");
    }
  } finally {
    await closeAll([a, b]);
  }
});
