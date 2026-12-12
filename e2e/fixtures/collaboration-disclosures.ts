import { expect, type Locator, type Page } from "@playwright/test";

type CollaborationDisclosure = "Attachments" | "Sub-issues" | "Handoff notes" | "Task learnings" | "AI execution" | "Activity" | "More actions";

// Use only for ordinary discovery. Anchors and pending requests must reveal
// their own sections without this helper so those recovery assertions stay real.
export async function revealCollaborationDisclosure(page: Page, name: CollaborationDisclosure) {
  if (name === "More actions") {
    const trigger = page.getByRole("button", { name, exact: true });
    if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    return menu;
  }
  if (name !== "AI execution") {
    const drawer = page.getByRole("dialog").filter({ has: page.getByRole("group", { name: "Browse issue resources", exact: true }) });
    const controls = await drawer.isVisible() ? drawer.getByRole("group", { name: "Browse issue resources", exact: true }) : page.getByRole("group", { name: "Issue resources", exact: true });
    await controls.getByRole("button", { name: new RegExp(`^${name}(?: \\d+)?$`) }).click();
    await expect(drawer).toHaveAccessibleName(name);
    return drawer;
  }
  const exactName = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  const summary = page.locator("details > summary:visible").filter({ hasText: exactName });
  await expect(summary).toBeVisible();
  const disclosure = summary.locator("..");
  if (await disclosure.getAttribute("open") === null) await summary.click();
  await expect(disclosure).toHaveAttribute("open", "");
  return disclosure;
}

export async function revealCollaborationMentions(form: Locator) {
  const trigger = form.getByRole("button", { name: "Mention", exact: true });
  if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(form.getByRole("group", { name: "Issue participants", exact: true })).toBeVisible();
}

// These journeys use unresolved ordinary discussions. Reveal the client-side
// batches before requesting a server cursor, including after an automatic refetch.
export async function revealLoadedCollaborationThreads(discussion: Locator, loadedComments: number) {
  const rows = discussion.locator('li[id^="comment-"]:visible');
  const earlier = discussion.getByRole("button", { name: /^Show \d+ earlier threads?$/ });
  const last = rows.nth(loadedComments - 1);
  await expect(earlier.or(last).first()).toBeVisible();
  for (let batch = 0; batch < Math.ceil(loadedComments / 10); batch++) {
    const shown = await rows.count();
    if (shown >= loadedComments) return;
    await earlier.click();
    await expect(rows.nth(shown)).toBeVisible();
  }
  await expect(last).toBeVisible();
}
