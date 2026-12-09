import {
  useMutation,
  type DefaultError,
  type MutationFunctionContext,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { useRef } from "react";
import { getApi } from "../api";
import { useAuthStore } from "../auth";

function captureSession() {
  const client = getApi();
  return {
    client,
    scope: client.getSessionScope?.(),
    userId: useAuthStore.getState?.()?.user?.id,
  };
}

type Session = ReturnType<typeof captureSession>;
const sessions = new WeakMap<MutationFunctionContext, Session>();

function isSessionCurrent(context: MutationFunctionContext) {
  const captured = sessions.get(context);
  const current = captureSession();
  return captured !== undefined && captured.client === current.client &&
    captured.scope === current.scope && captured.userId === current.userId;
}

/** Recheck after an awaited cancellation, before touching this session's cache. */
export function assertMutationSession(context: MutationFunctionContext): void {
  if (!isSessionCurrent(context)) {
    throw new DOMException("Mutation session changed", "AbortError");
  }
}

/** Prevent a previous Server/viewer's response from patching a reused QueryClient. */
export function useSessionMutation<TData = unknown, TError = DefaultError, TVariables = void, TContext = unknown>(
  options: UseMutationOptions<TData, TError, TVariables, TContext> & {
    mutationFn: NonNullable<UseMutationOptions<TData, TError, TVariables, TContext>["mutationFn"]>;
    /** Preserve a confirmed server response as settled without running cache callbacks for a newer session. */
    settleOnSessionChange?: boolean;
  },
) {
  const session = captureSession();
  const calls = useRef(new WeakMap<MutationFunctionContext, typeof options>());
  return useMutation<TData, TError, TVariables, TContext>({
    ...options,
    onMutate: async (variables, context) => {
      sessions.set(context, session);
      calls.current.set(context, options);
      assertMutationSession(context);
      const result = await options.onMutate?.(variables, context);
      assertMutationSession(context);
      return result as TContext;
    },
    mutationFn: async (variables, context) => {
      assertMutationSession(context);
      const result = await calls.current.get(context)!.mutationFn(variables, context);
      if (!calls.current.get(context)?.settleOnSessionChange) assertMutationSession(context);
      return result;
    },
    onSuccess: (data, variables, result, context) => {
      if (isSessionCurrent(context)) return calls.current.get(context)?.onSuccess?.(data, variables, result, context);
      return undefined;
    },
    onError: (error, variables, result, context) => {
      if (isSessionCurrent(context)) return calls.current.get(context)?.onError?.(error, variables, result, context);
      return undefined;
    },
    onSettled: (data, error, variables, result, context) => {
      if (isSessionCurrent(context)) return calls.current.get(context)?.onSettled?.(data, error, variables, result, context);
      return undefined;
    },
  });
}
