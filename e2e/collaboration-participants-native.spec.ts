import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { AppearanceAPI } from "../apps/desktop/src/shared/appearance";
import { deepLink, nativeScreenshot, openDesktop, type NativeHarness } from "./fixtures/collaboration-native";
import { createParticipantIssue, openParticipants, participantCopy, participantContrast, participantGeometry, participantsDirectory, participantsFixture, selectParticipantRemoval, settleParticipantPaint } from "./fixtures/collaboration-participants";

type AppearanceWindow = Window & { desktopAPI: { appearance: AppearanceAPI } };
test.use({ actionTimeout: 15_000, trace: "off", screenshot: "off" });
// The controlled Main uses actual renderer/preload/appearance/routing. OS cursor
// delivery is a separate, optional root-driven CUA handoff, never a DOM claim.
// eslint-disable-next-line no-empty-pattern -- Electron owns its renderer page.
test("Participants A real Electron matrix and native pointer handoff", async ({}, info) => {
  const hold = process.env.PARTICIPANTS_NATIVE_HOLD === "1";
  test.setTimeout(hold ? 900_000 : 180_000);
  test.skip(process.env.E2E_PASSWORD_AUTH !== "1" || !process.env.COLLABORATION_ELECTRON_RENDERER_URL, "Requires task-owned password API and current built renderer/preload");
  const fixture = await participantsFixture();
  const profile = mkdtempSync(join(tmpdir(), "multica-participants-a-"));
  const native = await openDesktop(profile, { token: fixture.client.getToken()!, executablePath: process.env.PARTICIPANTS_ELECTRON_EXECUTABLE });
  const evidence: Record<string, unknown> = { platform: process.platform, scope: "Actual Electron renderer/preload and controlled Main, not installed Main or other operating systems", mode: hold ? "root OS-pointer handoff" : "automated native matrix" };
  try {
    await native.start(); const { page, app } = native;
    const nativeWindow = await app.browserWindow(page);
    await nativeWindow.evaluate(target => { target.webContents.setZoomFactor(1); target.setContentSize(1360, 900); target.show(); target.focus(); });
    if (hold) {
      const issue = await createParticipantIssue(fixture, "native pointer");
      await deepLink(app, `/account?view=participating&issue=${issue.id}`);
      await expect(page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
      await page.evaluate(async () => (window as unknown as AppearanceWindow).desktopAPI.appearance.set({ skin: "paper", colorMode: "light" }));
      await nativeWindow.evaluate((target, title) => { target.setTitle(title); target.focus(); }, issue.title);
      const release = join(participantsDirectory(), "native-release");
      if (existsSync(release)) rmSync(release);
      const ready = { ready: true, executablePath: process.env.PARTICIPANTS_ELECTRON_EXECUTABLE ?? "repository-installed Electron", issueId: issue.id, title: issue.title, profile, pid: app.process().pid, release, output: info.outputPath("native-os-pointer-final.png") };
      writeFileSync(join(participantsDirectory(), "native-ready.json"), JSON.stringify(ready, null, 2));
      await nativeScreenshot(app, page, info.outputPath("native-os-pointer-ready.png"));
      await expect.poll(() => existsSync(release), { timeout: 840_000, intervals: [1000] }).toBe(true);
      await nativeScreenshot(app, page, info.outputPath("native-os-pointer-final.png"));
      evidence.handoff = { ...ready, rootReleased: true }; evidence.osPointerClaim = "See separate root CUA evidence; this test only held and captured the actual window";
    } else {
      const matrix: unknown[] = [];
      for (const locale of ["en", "zh-Hans"] as const) for (const colorMode of ["light", "dark"] as const) {
        const copy = participantCopy(locale);
        await page.evaluate(locale => { localStorage.setItem("multica-locale", locale); document.cookie = `multica-locale=${locale}; path=/; SameSite=Lax`; }, locale);
        await page.reload();
        await page.evaluate(async colorMode => (window as unknown as AppearanceWindow).desktopAPI.appearance.set({ skin: "paper", colorMode }), colorMode);
        await expect(page.locator("html")).toHaveAttribute("data-desktop-skin", "paper"); await expect(page.locator("html")).toHaveClass(new RegExp(colorMode));
        await deepLink(app, `/account?view=participating&issue=${fixture.roster.id}`);
        await expect(page.getByRole("heading", { name: fixture.roster.title, exact: true })).toBeVisible();
        const { trigger, list } = await openParticipants(page, locale); await expect(list.locator("[data-participant-id]")).toHaveCount(20);
        const popup = page.getByRole("dialog", { name: copy.participants.title, exact: true });
        await settleParticipantPaint(page);
        const geometry = await participantGeometry(page, popup); expect(geometry.documentOverflow).toBe(false); expect(geometry.popupOverflow).toBe(false);
        expect(await popup.evaluate(element => getComputedStyle(element).getPropertyValue("-webkit-app-region"))).toBe("no-drag");
        const contrast = { normal: await participantContrast(list.locator(`[data-participant-id="${fixture.owner.id}"] p`).first()), muted: await participantContrast(list.locator(`[data-participant-id="${fixture.owner.id}"]`).getByText(copy.participants.creator, { exact: true })) };
        expect(contrast.normal.ratio).toBeGreaterThanOrEqual(4.5); expect(contrast.muted.ratio).toBeGreaterThanOrEqual(4.5);
        await nativeScreenshot(app, page, info.outputPath(`electron-1360-${locale}-${colorMode}.png`));
        await page.keyboard.press("Escape"); await expect(popup).toHaveCount(0); await expect(trigger).toBeFocused();
        const selected = await selectParticipantRemoval(page, fixture.accounts[2]!, locale, "keyboard");
        await page.keyboard.press("Escape"); await expect(selected.dialog).toHaveCount(0); await expect(trigger).toBeFocused();
        matrix.push({ locale, colorMode, width: 1360, geometry, contrast, keyboardMenuCancelFocus: "passed" });
      }
      await page.evaluate(() => { localStorage.setItem("multica-locale", "en"); }); await page.reload();
      await deepLink(app, `/account?view=participating&issue=${fixture.roster.id}`);
      evidence.matrix = matrix;
      await nativeWindow.evaluate(target => { target.setContentSize(1280, 900); target.webContents.setZoomFactor(2); });
      const zoom = await nativeWindow.evaluate(target => ({ zoom: target.webContents.getZoomFactor(), contentSize: target.getContentSize() })); expect(zoom.zoom).toBe(2);
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(zoom.contentSize[0] / 2);
      const opened = await openParticipants(page); const panel = page.getByRole("dialog", { name: "Participants", exact: true });
      await expect(panel).toHaveAttribute("data-side", "bottom"); await settleParticipantPaint(page);
      const enlarged = await participantGeometry(page, panel); expect(enlarged.documentOverflow).toBe(false); expect(enlarged.popupOverflow).toBe(false);
      await nativeScreenshot(app, page, info.outputPath("electron-200-percent.png"));
      await panel.getByRole("button", { name: "Close participants", exact: true }).click(); await expect(opened.trigger).toBeFocused();
      await nativeWindow.evaluate(target => { target.webContents.setZoomFactor(1); target.setContentSize(1360, 900); });
      await page.emulateMedia({ reducedMotion: "reduce" }); await openParticipants(page); await settleParticipantPaint(page);
      const reduced = await participantGeometry(page, page.getByRole("dialog", { name: "Participants", exact: true })); evidence.reducedMotion = reduced.motion; writeFileSync(info.outputPath("reduced-motion.json"), JSON.stringify(reduced.motion, null, 2));
      expect(reduced.motion.reduced).toBe(true); expect(reduced.motion.animation).toBe("none");
      const motion = (selector: string) => page.locator(selector).evaluate(element => { const style = getComputedStyle(element); return { reduced: matchMedia("(prefers-reduced-motion: reduce)").matches, animation: style.animationName, animationDuration: style.animationDuration, transitionDuration: style.transitionDuration, transitionProperty: style.transitionProperty }; });
      const reducedEvidence: Record<string, unknown> = { popup: reduced.motion };
      const target = fixture.accounts[2]!;
      const rowMenu = page.locator(`[data-participant-id="${target.id}"]`).getByRole("button", { name: `Actions for ${target.name}`, exact: true });
      await expect(rowMenu).toBeEnabled(); await rowMenu.click();
      const item = page.getByRole("menuitem", { name: `Remove ${target.name}`, exact: true }); await expect(item).toBeVisible();
      reducedEvidence.menu = await motion('[data-slot="dropdown-menu-content"]');
      expect((reducedEvidence.menu as { animation: string }).animation).toBe("none");
      await item.click(); const confirmation = page.getByRole("alertdialog"); await expect(confirmation).toBeVisible();
      reducedEvidence.confirmation = await motion('[data-slot="alert-dialog-content"]');
      reducedEvidence.confirmationBackdrop = await motion('[data-slot="alert-dialog-overlay"]');
      expect((reducedEvidence.confirmation as { animation: string }).animation).toBe("none");
      await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
      await nativeWindow.evaluate(target => target.setContentSize(640, 900));
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(640);
      await openParticipants(page); const sheet = page.getByRole("dialog", { name: "Participants", exact: true }); await expect(sheet).toHaveAttribute("data-side", "bottom");
      reducedEvidence.sheet = await motion('[data-slot="sheet-content"]');
      reducedEvidence.sheetBackdrop = await motion('[data-slot="sheet-overlay"]');
      expect((reducedEvidence.sheet as { transitionProperty: string }).transitionProperty).toBe("none");
      writeFileSync(info.outputPath("reduced-motion-surfaces.json"), JSON.stringify(reducedEvidence, null, 2));
      evidence.reducedMotionSurfaces = reducedEvidence;
      await sheet.getByRole("button", { name: "Close participants", exact: true }).click();
      await nativeWindow.evaluate(target => target.setContentSize(1360, 900));
      await openParticipants(page);
      const second = await createParticipantIssue(fixture, "native identity isolation", []);
      await deepLink(app, `/account?view=participating&issue=${second.id}`); await expect(page.getByRole("heading", { name: second.title, exact: true })).toBeVisible();
      await expect(page.getByRole("dialog", { name: "Participants", exact: true })).toHaveCount(0);
      await deepLink(app, `/account?view=participating&issue=${fixture.roster.id}`);
      await expect(page.getByRole("button", { name: "Participants", exact: true })).toHaveAttribute("aria-expanded", "false");
      evidence.matrix = matrix; evidence.zoom = { ...zoom, geometry: enlarged }; evidence.reducedMotion = reduced.motion; evidence.issueSwitchDoesNotRevive = true;
    }
    expect(native.errors).toEqual([]);
    expect(await app.evaluate(() => (globalThis as unknown as { desktopAccountAcceptance: NativeHarness }).desktopAccountAcceptance.evidence.daemonStarts)).toBe(0);
    evidence.result = "passed"; await nativeWindow.dispose();
  } finally { writeFileSync(info.outputPath("native-participants-evidence.json"), JSON.stringify(evidence, null, 2)); await native.app.close(); rmSync(profile, { recursive: true, force: true }); }
});
