import { expect, test } from "@playwright/test";
import { p1Session } from "./fixtures/project-p1";
import { openQuickConfirm, quickConfirmCopy, quickConfirmJourney, readQuickConfirmReceipt, seedQuickConfirm } from "./fixtures/triage-quick-confirm";

for (const locale of ["en","zh-Hans"] as const) {
  test(`quick confirmation selects real executors and submits exactly once (${locale})`,async ({page},info)=>{
    test.setTimeout(180_000);
    const session = await p1Session(page,locale);
    try { await quickConfirmJourney(page,session,info,locale); }
    finally { await session.api.deleteFeatureWorkspace(session.workspace.id); }
  });
}

test("quick confirmation recovers a lost real response with the frozen original request",async ({page},info)=>{
  test.setTimeout(120_000);
  const session = await p1Session(page);
  try {
    const fixture = await seedQuickConfirm(session);
    const item = await fixture.pending("Quick confirmation response was lost");
    const dialog = await openQuickConfirm(page,session,item,"en");
    const copy = quickConfirmCopy("en");
    const execute = dialog.getByRole("button",{name:copy.execute,exact:true});
    await expect(execute).toBeEnabled();
    const commands: unknown[] = [];
    await page.route(`**/api/triage/items/${item.issue.id}/actions`,async route=>{
      commands.push(route.request().postDataJSON());
      if (commands.length===1) {
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        await route.abort("failed");
      } else await route.continue();
    });
    await execute.click();
    await expect(dialog.getByRole("button",{name:copy.retryOriginal,exact:true})).toBeVisible();
    await expect(dialog.getByRole("button",{name:copy.acceptOnly,exact:true})).toBeDisabled();
    await expect(dialog.getByRole("button",{name:copy.executor,exact:true})).toBeDisabled();
    await expect.poll(()=>session.api.countIssueDispatches(item.issue.id)).toBe(1);
    const before = await readQuickConfirmReceipt(session.api,item);
    await dialog.getByRole("button",{name:copy.retryOriginal,exact:true}).click();
    await expect(dialog).toHaveCount(0);
    expect(commands).toHaveLength(2);
    expect(commands[1]).toEqual(commands[0]);
    const after = await readQuickConfirmReceipt(session.api,item);
    expect(after.history.events).toEqual(before.history.events);
    expect(after.current.issue.admission_status).toBe("accepted");
    expect(after.history.events).toHaveLength(1);
    expect(await session.api.countIssueDispatches(item.issue.id)).toBe(1);
    await info.attach("lost response durable replay",{body:JSON.stringify({commands,before,after},null,2),contentType:"application/json"});
  } finally { await session.api.deleteFeatureWorkspace(session.workspace.id); }
});
