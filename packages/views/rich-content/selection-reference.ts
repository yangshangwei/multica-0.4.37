import { parseSelectionReference, SELECTION_REFERENCE_PREFIX, type SelectionReference } from "@multica/core/selection-actions/reference";

/** The source offset binds only a complete, valid reference to its quote node. */
export function selectionReferencesByQuoteOffset(markdown: string): ReadonlyMap<number, SelectionReference> {
  const references = new Map<number, SelectionReference>();
  let start = markdown.indexOf(SELECTION_REFERENCE_PREFIX);
  while (start >= 0) {
    const parsed = parseSelectionReference(markdown.slice(start));
    if (parsed) references.set(start + parsed.raw.indexOf("\n> ") + 1, parsed.reference);
    start = markdown.indexOf(SELECTION_REFERENCE_PREFIX, start + (parsed?.raw.length ?? SELECTION_REFERENCE_PREFIX.length));
  }
  return references;
}
