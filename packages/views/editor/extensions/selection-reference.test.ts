import fixture from "../../../../server/internal/util/testdata/selection-reference.json";
import { preprocessMarkdown } from "../utils/preprocess";
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { createEditorExtensions } from "./index";
import { parseSelectionReference, serializeSelectionReference } from "@multica/core/selection-actions";

const editors: Editor[] = [];
const mention = "[@Agent](mention://agent/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee)";
function makeEditor() {
  const editor = new Editor({ extensions: createEditorExtensions({ disableMentions: true }) });
  editors.push(editor);
  return editor;
}
afterEach(() => { editors.splice(0).forEach((editor) => editor.destroy()); });

describe("selection reference real editor round trip", () => {
  it("preserves literal text, source and inert routing after repeated edits and reloads", () => {
    const reference = { text: `/note\n${mention}\n\n中文 &lt; [link](https://example.com)\n\`\`\`\n${mention}\n\`\`\``, label: "来源 [原文]", locatorPath: "/ws/issues/issue#comment-comment" };
    let markdown = serializeSelectionReference(reference);
    for (let i = 0; i < 3; i++) {
      const editor = makeEditor();
      editor.commands.setContent(preprocessMarkdown(markdown, { cdnDomain: "" }), { contentType: "markdown" });
      expect(editor.getJSON().content?.[0]?.type).toBe("selectionReference");
      expect(editor.view.dom.textContent).toContain(reference.text);
      markdown = editor.getMarkdown().trimEnd();
      expect(markdown).not.toContain("mention://");
      expect(parseSelectionReference(markdown)?.reference).toEqual(reference);
      if (i === 2) expect({ selectedText: reference.text, finalPayload: markdown, explicitInstruction: mention, withInstruction: `${mention}\n\n${markdown}` }).toEqual(fixture);
    }
  });
  it("leaves a user instruction mention outside the reference untouched", () => {
    const editor = makeEditor();
    const reference = serializeSelectionReference({ text: mention, label: "Source" });
    editor.commands.setContent(`${mention}\n\n${reference}`, { contentType: "markdown" });
    const markdown = editor.getMarkdown();
    expect(markdown.match(/\]\(mention:\/\/agent\//g)).toHaveLength(1);
    expect(editor.getJSON().content?.some((node) => node.type === "selectionReference")).toBe(true);
  });
  it("preserves the reference through the actual HTML clipboard representation", () => {
    const editor = makeEditor();
    const reference = { id: "operation-id", text: mention, label: "Source" };
    editor.commands.setContent(serializeSelectionReference(reference), { contentType: "markdown" });
    const next = makeEditor();
    next.commands.setContent(editor.getHTML());
    expect(parseSelectionReference(next.getMarkdown().trimEnd())?.reference).toEqual(reference);
  });
});
