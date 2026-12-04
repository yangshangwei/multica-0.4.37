import { create } from "zustand";
import type { CollaborationScope } from "./access";

export interface ConversionOverlayTarget { scope: CollaborationScope; sourceId: string; issueId: string }
interface ConversionOverlayState {
  target: ConversionOverlayTarget | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  dismissScope: (target: ConversionOverlayTarget) => void;
}
/** View identity only. Durable operation/receipt data stays in conversion.ts. */
export const useConversionOverlayStore = create<ConversionOverlayState>((set, get) => ({
  target: null, open: false,
  setOpen: open => set({ open }),
  dismissScope: target => { if (get().target === target) set({ target: null, open: false }); },
}));
export function openConversion(scope: CollaborationScope, sourceId: string, issueId: string) {
  const current = useConversionOverlayStore.getState().target;
  if (current && current.scope.server === scope.server && current.scope.userId === scope.userId && current.scope.apiScope === scope.apiScope && current.sourceId === sourceId && current.issueId === issueId) {
    useConversionOverlayStore.setState({ open: true });
  } else useConversionOverlayStore.setState({ target: { scope, sourceId, issueId }, open: true });
}
