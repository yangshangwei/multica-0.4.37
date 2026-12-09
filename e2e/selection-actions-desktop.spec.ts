import { test } from "./fixtures/project-p1-desktop";
import { selectionChatJourney, selectionTaskJourney } from "./fixtures/selection-actions";

test.setTimeout(180_000);
test("native selection actions create only and append without dispatch", async ({ native }, info) => {
  await selectionTaskJourney(native.page, native, info);
});
test("native selection actions preserve chat drafts and disclose private sharing", async ({ native }, info) => {
  await selectionChatJourney(native.page, native, info);
});
