import { queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import { getApi } from "../api";
import type { CollaborationScope } from "../collaboration/access";
import { knowledgeScopeKey, readKnowledgeProjection } from "../collaboration/knowledge-cache";
import { knowledgeQueryFreshness, useKnowledgeLifecycle } from "../collaboration/knowledge-queries";

export const taskKnowledgeKey = (scope: CollaborationScope, workspaceId: string, issueId: string, taskId: string) =>
  [...knowledgeScopeKey(scope), "ordinary-task", workspaceId.toLowerCase(), issueId.toLowerCase(), taskId.toLowerCase()] as const;
export function taskKnowledgePreparationOptions(client: QueryClient, scope: CollaborationScope, workspaceId: string, issueId: string, taskId: string) {
  const key = taskKnowledgeKey(scope, workspaceId, issueId, taskId);
  return queryOptions({ queryKey: key, ...knowledgeQueryFreshness,
    queryFn: ({ signal }) => readKnowledgeProjection(client, scope, key, key,
      () => getApi().getTaskKnowledgePreparation(workspaceId, issueId, taskId, { signal })),
  });
}
export function useTaskKnowledgePreparation(scope: CollaborationScope, workspaceId: string, issueId: string, taskId: string, enabled = true) {
  const client = useKnowledgeLifecycle(scope);
  return useQuery({ ...taskKnowledgePreparationOptions(client, scope, workspaceId, issueId, taskId), enabled: enabled && !!scope.userId && !!workspaceId });
}
