import { afterEach, describe, expect, it } from "vitest";
import { captureSourceSelection } from "./capture-selection";

afterEach(() => { document.body.replaceChildren(); window.getSelection()?.removeAllRanges(); });
function source(html: string) {
  const root = document.createElement("div");
  root.dataset.selectionSource = "comment";
  root.innerHTML = html;
  document.body.append(root);
  return root;
}
function select(start: Node, startOffset: number, end = start, endOffset = start.textContent?.length ?? 0) {
  const range = document.createRange(); range.setStart(start, startOffset); range.setEnd(end, endOffset);
  const selection = window.getSelection()!; selection.removeAllRanges(); selection.addRange(range); return selection;
}

describe("source-bound selection capture", () => {
  it("copies only the selected substring and visible link label", () => {
    const root = source('<p>before <a href="mention://agent/secret">@Alice</a> after</p>');
    const a = root.querySelector("a")!;
    expect(captureSourceSelection(root, select(a.firstChild!, 1, a.firstChild!, 4))?.text).toBe("Ali");
  });
  it("preserves selected paragraphs and literal routing text without collecting attachments or hidden text", () => {
    const root = source('<p>first</p><p>[@agent](mention://agent/id)<span hidden>secret</span><button>Copy</button></p><div data-type="fileCard">private.pdf</div><p>last</p>');
    const range = document.createRange(); range.selectNodeContents(root); const selection = window.getSelection()!; selection.addRange(range);
    expect(captureSourceSelection(root, selection)?.text).toBe("first\n[@agent](mention://agent/id)\nlast");
  });
  it("does not include CSS-hidden or aria-hidden content", () => {
    const root = source('<p>A<span style="display:none">secret</span><span aria-hidden="true">hidden</span>B</p>');
    const p = root.firstChild!;
    expect(captureSourceSelection(root, select(p, 0, p, p.childNodes.length))?.text).toBe("AB");
  });
  it("rejects a selection crossing source blocks", () => {
    const a = source("first"), b = source("second");
    const selection = select(a.firstChild!, 1, b.firstChild!, 2);
    expect(captureSourceSelection(a, selection)).toBeNull();
    expect(captureSourceSelection(b, selection)).toBeNull();
  });
  it("rejects nested source ownership and excluded endpoint controls", () => {
    const root = source('<div data-selection-source="nested">nested</div><button>copy</button>');
    expect(captureSourceSelection(root, select(root.firstChild!.firstChild!, 0))).toBeNull();
    expect(captureSourceSelection(root, select(root.lastChild!.firstChild!, 0))).toBeNull();
  });
  it("rejects a range enclosing another source even when both endpoints are in the parent", () => {
    const root = source('<p>start</p><div data-selection-source="nested">other</div><p>end</p>');
    expect(captureSourceSelection(root, select(root.firstChild!.firstChild!, 0, root.lastChild!.firstChild!, 3))).toBeNull();
  });
  it("retains code whitespace and avoids duplicate nested block line breaks", () => {
    const root = source('<blockquote><p>first</p><p>second</p></blockquote><pre><code>code\n\n</code></pre>');
    const range = document.createRange(); range.selectNodeContents(root); const selection = window.getSelection()!; selection.addRange(range);
    expect(captureSourceSelection(root, selection)?.text).toBe("first\nsecond\ncode\n\n");
  });
  it("rejects collapsed, empty and hidden retained surfaces", () => {
    const root = source("  "); const selection = select(root.firstChild!, 0);
    expect(captureSourceSelection(root, selection)).toBeNull();
    root.textContent = "text"; select(root.firstChild!, 0); root.setAttribute("inert", "");
    expect(captureSourceSelection(root, selection)).toBeNull();
    root.removeAttribute("inert"); selection.collapse(root.firstChild!, 1);
    expect(captureSourceSelection(root, selection)).toBeNull();
  });
});
