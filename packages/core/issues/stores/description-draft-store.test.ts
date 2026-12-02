// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  clearIssueDescriptionDrafts, getIssueDescriptionDraft, issueDescriptionDraftKey,
  saveIssueDescriptionDraft, setIssueDescriptionDraft,
} from "./description-draft-store";

afterEach(() => clearIssueDescriptionDrafts());

const key = issueDescriptionDraftKey("server", "viewer", "workspace", "issue");
const next = { markdown: "my edits", baseMarkdown: "", attachments: [] };

it("preserves an unrelated window's draft through writes and acknowledgements", async () => {
  const other = issueDescriptionDraftKey("server", "viewer", "workspace", "another-issue");
  localStorage.setItem(other, JSON.stringify({ ...next, markdown: "typed in another window" }));
  setIssueDescriptionDraft(key, next);
  await saveIssueDescriptionDraft(key, async () => {});
  expect(getIssueDescriptionDraft(key)).toBeNull();
  expect(getIssueDescriptionDraft(other)?.markdown).toBe("typed in another window");
});

it("ignores an old acknowledgement after session cleanup and a fresh login", async () => {
  setIssueDescriptionDraft(key, next);
  let acknowledge!: () => void;
  const send = vi.fn(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
  const saving = saveIssueDescriptionDraft(key, send);
  clearIssueDescriptionDrafts();
  expect(getIssueDescriptionDraft(key)).toBeNull();
  setIssueDescriptionDraft(key, { ...next, markdown: "new session" });
  acknowledge();
  await saving;
  expect(send).toHaveBeenCalledTimes(1);
  expect(getIssueDescriptionDraft(key)?.markdown).toBe("new session");
});
