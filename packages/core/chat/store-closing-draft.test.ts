// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { createChatStore } from "./store";
import { setCurrentWorkspace } from "../platform/workspace-storage";
import { resetAllRegisteredDrafts } from "../drafts/cleanup-registry";

function setup() {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); } };
  setCurrentWorkspace("alpha", "alpha-id");
  const store = createChatStore({ storage });
  return { store, data };
}
afterEach(() => { setCurrentWorkspace(null, null); });

describe("chat closing draft writer", () => {
  it("preserves pending text in its original workspace after navigation changed the mirror", async () => {
    const { store, data } = setup();
    store.getState().setInputDraft("existing", "Earlier Alpha draft");
    const closeAlpha = store.getState().captureInputDraftWriter("alpha");
    setCurrentWorkspace("beta", "beta-id");
    await Promise.resolve();
    store.getState().setInputDraft("existing", "Unrelated Beta draft");
    closeAlpha("existing", "Latest Alpha keystroke");
    expect(JSON.parse(data.get("multica:chat:drafts:alpha")!)).toEqual({ existing: "Latest Alpha keystroke" });
    expect(JSON.parse(data.get("multica:chat:drafts:beta")!)).toEqual({ existing: "Unrelated Beta draft" });
    expect(store.getState().inputDrafts.existing).toBe("Unrelated Beta draft");
  });

  it("cannot recreate a previous viewer's draft after logout cleanup", () => {
    const { store, data } = setup();
    const close = store.getState().captureInputDraftWriter("alpha");
    resetAllRegisteredDrafts();
    close("existing", "Previous viewer's private text");
    expect(store.getState().inputDrafts).toEqual({});
    expect(data.has("multica:chat:drafts:alpha")).toBe(false);
  });

  it("keeps a cleared sent draft absent when the empty editor closes", () => {
    const { store } = setup();
    const close = store.getState().captureInputDraftWriter("alpha");
    store.getState().setInputDraft("existing", "Sent text");
    store.getState().clearInputDraft("existing");
    close("existing", "");
    expect(store.getState().inputDrafts).toEqual({});
  });
});
