/** Source containers are explicit; selections never scrape the whole page. */
export const SELECTION_SOURCE_ATTRIBUTE = "data-selection-source";
const EXCLUDED = '[hidden], [inert], [aria-hidden="true"], [data-selection-exclude], button, input, textarea, select, svg, img, video, audio, iframe, script, style, [role="button"], [data-type="fileCard"], .file-card, .image-node, .select-none';
const BLOCKS = new Set(["P", "DIV", "LI", "PRE", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6", "TR"]);

function elementFor(node: Node): Element | null {
  return node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
}

export function isSelectionSourceVisible(root: HTMLElement): boolean {
  if (!root.isConnected) return false;
  for (let node: HTMLElement | null = root; node; node = node.parentElement) {
    if (node.matches('[hidden], [inert], [aria-hidden="true"]')) return false;
    const style = node.ownerDocument.defaultView?.getComputedStyle(node);
    if (style?.display === "none" || style?.visibility === "hidden") return false;
  }
  return true;
}

/** Keeps only selected visible text, including line boundaries, never link URLs. */
function visibleRangeText(root: HTMLElement, range: Range): string {
  const parts: { text: string; structural: boolean }[] = [];
  const boundary = () => {
    const last = parts.at(-1);
    if (last && !last.text.endsWith("\n")) parts.push({ text: "\n", structural: true });
  };
  const visit = (node: Node): void => {
    if (!range.intersectsNode(node)) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const selected = root.ownerDocument.createRange();
      selected.selectNodeContents(node);
      if (range.compareBoundaryPoints(Range.START_TO_START, selected) > 0) {
        selected.setStart(range.startContainer, range.startOffset);
      }
      if (range.compareBoundaryPoints(Range.END_TO_END, selected) < 0) {
        selected.setEnd(range.endContainer, range.endOffset);
      }
      const text = selected.toString();
      if (text) parts.push({ text, structural: false });
      return;
    }
    if (!(node instanceof Element)) return;
    if (node !== root && (node.matches(EXCLUDED) || node.hasAttribute(SELECTION_SOURCE_ATTRIBUTE))) return;
    const style = node.ownerDocument.defaultView?.getComputedStyle(node);
    if (style?.display === "none" || style?.visibility === "hidden") return;
    if (node.tagName === "BR") { parts.push({ text: "\n", structural: false }); return; }
    const block = BLOCKS.has(node.tagName) && node !== root;
    if (block) boundary();
    node.childNodes.forEach(visit);
    if (block) boundary();
  };
  visit(root);
  // Remove layout separators only; selected whitespace inside code remains exact.
  if (parts.at(-1)?.structural) parts.pop();
  return parts.map((part) => part.text).join("");
}

export function captureSourceSelection(root: HTMLElement, selection: Selection | null): { text: string; range: Range } | null {
  if (!selection || selection.rangeCount !== 1 || selection.isCollapsed || !isSelectionSourceVisible(root)) return null;
  const range = selection.getRangeAt(0);
  const start = elementFor(range.startContainer);
  const end = elementFor(range.endContainer);
  if (!start || !end || !root.contains(start) || !root.contains(end)) return null;
  if (start.closest(`[${SELECTION_SOURCE_ATTRIBUTE}]`) !== root || end.closest(`[${SELECTION_SOURCE_ATTRIBUTE}]`) !== root) return null;
  if (Array.from(root.querySelectorAll(`[${SELECTION_SOURCE_ATTRIBUTE}]`)).some((source) => range.intersectsNode(source))) return null;
  if (start.closest(EXCLUDED) || end.closest(EXCLUDED)) return null;
  const text = visibleRangeText(root, range);
  return text.trim() ? { text, range: range.cloneRange() } : null;
}
