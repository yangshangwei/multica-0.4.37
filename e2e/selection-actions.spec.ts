import { test } from "@playwright/test";
import { p1Failure, p1Session } from "./fixtures/project-p1";
import { selectionChatJourney, selectionTaskJourney } from "./fixtures/selection-actions";

test.use({ viewport: { width: 1440, height: 1000 }, trace: "retain-on-failure" });
test.setTimeout(180_000);
for (const [name, journey] of [["saved descriptions and comments create only and append one note", selectionTaskJourney], ["chat quotation and a fresh question retain original drafts", selectionChatJourney]] as const) {
  test(`selection actions: ${name}`, async ({ page }, info) => {
    const session = await p1Session(page);
    try { await journey(page, session, info); }
    catch (error) { await p1Failure(page, info); throw error; }
    finally { await session.api.deleteFeatureWorkspace(session.workspace.id); }
  });
}
