import { queryOptions, useQuery } from "@tanstack/react-query";
import { ApiError, getApi } from "../api";
import { useAuthStore } from "../auth";

export const failureDiagnosticKeys = {
  all: ["failure-diagnostic"] as const,
  detail: (server: string, session: string, viewer: string, wsId: string, taskId: string) =>
    ["failure-diagnostic", server, session, viewer, wsId, taskId] as const,
};
export function failureDiagnosticOptions(viewer: string, wsId: string, taskId: string) {
  const api = getApi();
  const session = api.getSessionScope();
  return queryOptions({
    queryKey: failureDiagnosticKeys.detail(api.getBaseUrl(), session, viewer, wsId, taskId),
    queryFn: async (context) => {
      try {
        const result = await api.getFailureDiagnostic(taskId, wsId, context.signal);
        if (api.getSessionScope() !== session) throw new DOMException("Session changed", "AbortError");
        return result;
      } catch (error) {
        // setData replaces the cancellation rollback snapshot, so a later abort
        // cannot restore sensitive data after denial (including hidden 404s).
        if (!context.signal.aborted && error instanceof ApiError && !error.isStaleAuthResponse && [401, 403, 404].includes(error.status)) {
          context.client.getQueryCache().find({ queryKey: context.queryKey, exact: true })?.setData(undefined, { manual: true, updatedAt: 0 });
        }
        throw error;
      }
    },
    staleTime: 0, gcTime: 0, retry: false,
    refetchOnMount: "always", refetchOnWindowFocus: "always", refetchOnReconnect: "always",
    refetchInterval: 15_000,
    enabled: !!viewer && !!wsId && !!taskId,
  });
}
export function useFailureDiagnostic(wsId: string, taskId: string) {
  const viewer = useAuthStore((state) => state.user?.id ?? "");
  return useQuery(failureDiagnosticOptions(viewer, wsId, taskId));
}
