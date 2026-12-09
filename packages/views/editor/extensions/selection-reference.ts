import { Node, mergeAttributes } from "@tiptap/core";
import {
  parseSelectionReference,
  serializeSelectionReference,
  SELECTION_REFERENCE_PREFIX,
  type SelectionReference,
} from "@multica/core/selection-actions/reference";

/** A reference is a snapshot, not an editable instruction or mention node. */
export const SelectionReferenceExtension = Node.create({
  name: "selectionReference",
  group: "block",
  atom: true,
  defining: true,
  isolating: true,
  selectable: true,
  addAttributes() {
    return {
      id: { default: null, rendered: false },
      text: { default: "", rendered: false },
      label: { default: "", rendered: false },
      locatorPath: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [{
      tag: 'blockquote[data-selection-reference]',
      getAttrs: (element) => {
        const wire = element.getAttribute("data-selection-reference");
        const parsed = wire ? parseSelectionReference(wire) : null;
        return parsed ? parsed.reference : false;
      },
    }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const reference: SelectionReference = {
      ...(node.attrs.id ? { id: String(node.attrs.id) } : {}),
      text: String(node.attrs.text ?? ""), label: String(node.attrs.label ?? ""),
      ...(node.attrs.locatorPath ? { locatorPath: String(node.attrs.locatorPath) } : {}),
    };
    return ["blockquote", mergeAttributes(HTMLAttributes, {
      "data-selection-reference": serializeSelectionReference(reference),
      contenteditable: "false",
      class: "whitespace-pre-wrap break-words",
    }), ["p", reference.label], ["div", reference.text]];
  },
  markdownTokenizer: {
    name: "selectionReference",
    level: "block",
    start: (source) => source.indexOf(SELECTION_REFERENCE_PREFIX),
    tokenize: (source) => {
      const parsed = parseSelectionReference(source);
      return parsed ? { type: "selectionReference", raw: parsed.raw, attributes: parsed.reference } : undefined;
    },
  },
  parseMarkdown: (token, helpers) => helpers.createNode("selectionReference", token.attributes),
  renderMarkdown: (node) => serializeSelectionReference({
    ...(node.attrs?.id ? { id: String(node.attrs.id) } : {}),
    text: String(node.attrs?.text ?? ""), label: String(node.attrs?.label ?? ""),
    ...(node.attrs?.locatorPath ? { locatorPath: String(node.attrs.locatorPath) } : {}),
  }),
});
