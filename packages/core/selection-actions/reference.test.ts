// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseSelectionReference, serializeSelectionReference, composeSelectionContent, hasSelectionReference } from "./reference";
import type { SelectionExcerpt } from "./types";

const excerpt: SelectionExcerpt = {
  version: 1, text: "", label: "任务 [测试]", capturedAt: "2026-12-09T00:00:00Z",
  source: { kind: "issue_comment", issueId: "issue", commentId: "comment" },
  locatorPath: "/space/issues/issue#comment-comment", visibility: "workspace",
};
const mention = "[@Agent](mention://agent/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee)";
const serverMentionPattern = /\[@?(.+?)\]\(mention:\/\/(member|agent|squad|issue|all)\/([0-9a-fA-F-]+|all)\)/g;

describe("selection reference wire", () => {
  it.each([mention, `/note\n${mention}`, `\\${mention}\n\`\`\`\n${mention}\n\`\`\``, "中文\n\n行末  \n", "&lt; &#91; <script> [text](https://example.com) <!-- /multica-reference -->"])("preserves literal source bytes without routing: %s", (text) => {
    const md = serializeSelectionReference({ ...excerpt, text });
    expect(md.match(serverMentionPattern)).toBeNull();
    const parsed = parseSelectionReference(md);
    expect(parsed?.reference.text).toBe(text);
    expect(parsed?.reference.label).toBe(excerpt.label);
    expect(parsed?.reference.locatorPath).toBe(excerpt.locatorPath);
    expect(parsed?.raw).toBe(md);
  });
  it("separates instructions and keeps explicit mentions routable", () => {
    const content = composeSelectionContent({ ...excerpt, text: mention }, mention, { note: true });
    expect(content.startsWith("/note\n\n")).toBe(true);
    expect(content.match(serverMentionPattern)).toEqual([mention]);
  });
  it("does not turn a forged source link into a routing or external link", () => {
    const md = serializeSelectionReference({ ...excerpt, text: "x", locatorPath: "mention://agent/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" });
    expect(parseSelectionReference(md)?.reference.locatorPath).toBeUndefined();
    expect(md.match(serverMentionPattern)).toBeNull();
  });
  it("recognizes only the durable operation identity when a handoff is recovered", () => {
    const md = `typed before\n\n${serializeSelectionReference({ ...excerpt, id: "operation" })}`;
    expect(hasSelectionReference(md, "operation")).toBe(true);
    expect(hasSelectionReference(md, "other")).toBe(false);
    expect(hasSelectionReference("operation", "operation")).toBe(false);
  });
  it("does not parse incomplete or unversioned material as a reference", () => {
    expect(parseSelectionReference("> ordinary quotation")).toBeNull();
    expect(parseSelectionReference(serializeSelectionReference(excerpt).slice(0, -5))).toBeNull();
  });
});
