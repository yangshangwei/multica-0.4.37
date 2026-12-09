// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createIssueDraftStore } from "./draft-store";

describe("isolated issue form draft ownership", () => {
  it("preserves the ordinary form while an isolated form and late upload update their own slot", () => {
    const records = new Map<string, string>();
    const storage = { getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, value: string) => { records.set(key, value); }, removeItem: (key: string) => { records.delete(key); } };
    const ordinary = createIssueDraftStore("ordinary", storage);
    const selected = createIssueDraftStore("selection-a", storage);
    ordinary.getState().setManual({ title: "Existing draft", description: "Live ordinary text" });
    selected.getState().setManual({ title: "Selected task", description: "Question" });
    selected.getState().setSelectionIntent("create_and_start");
    const lateUpload = () => selected.getState().setManual({ description: "Question\n\n[file](upload)" });
    ordinary.getState().setManual({ description: "More ordinary text" });
    lateUpload();
    expect(ordinary.getState().draft.manual).toMatchObject({ title: "Existing draft", description: "More ordinary text" });
    const reopened = createIssueDraftStore("selection-a", storage);
    expect(reopened.getState().draft).toMatchObject({ selectionIntent: "create_and_start", manual: { title: "Selected task", description: "Question\n\n[file](upload)" } });
    reopened.getState().clearDraft();
    expect(ordinary.getState().draft.manual.description).toBe("More ordinary text");
  });
});
