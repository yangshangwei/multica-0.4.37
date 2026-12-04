// @vitest-environment node
import { beforeEach, expect, it } from "vitest";
import { openConversion, useConversionOverlayStore } from "./conversion-overlay";
const scope = { server: "server", userId: "actor", apiScope: "session" };
beforeEach(() => useConversionOverlayStore.setState({ target: null, open: false }));
it("retains stable owner on close and reopen independent of source detail identity", () => {
  openConversion(scope, "source", "issue"); const target = useConversionOverlayStore.getState().target;
  useConversionOverlayStore.getState().setOpen(false);
  expect(useConversionOverlayStore.getState().target).toBe(target);
  openConversion(scope, "source", "issue");
  expect(useConversionOverlayStore.getState().target).toBe(target);
  expect(useConversionOverlayStore.getState().open).toBe(true);
});
it("a stale scope dismissal cannot remove a newer user's explicit action", () => {
  openConversion(scope, "source", "issue"); const old = useConversionOverlayStore.getState().target!;
  openConversion({ ...scope, userId: "new" }, "source", "issue");
  useConversionOverlayStore.getState().dismissScope(old);
  expect(useConversionOverlayStore.getState().open).toBe(true);
  expect(useConversionOverlayStore.getState().target?.scope.userId).toBe("new");
});
