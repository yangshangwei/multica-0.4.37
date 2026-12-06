"use client";

import { useMemo, useRef } from "react";
import { getApi, type ApiClient } from "@multica/core/api";
import { useAuthStore, type AuthStatus } from "@multica/core/auth";

export interface PersonalSettingsOwner {
  api: ApiClient;
  sessionScope: string;
  userId: string | null;
  status: AuthStatus;
}

/** A personal edit belongs to the credential that opened it, even on same-user login. */
export function isPersonalSettingsOwnerCurrent(owner: PersonalSettingsOwner): boolean {
  const auth = useAuthStore.getState();
  return getApi() === owner.api && owner.api.getSessionScope() === owner.sessionScope &&
    (auth.user?.id ?? null) === owner.userId && auth.status === owner.status;
}

export function usePersonalSettingsOwner(): PersonalSettingsOwner & { generation: number } {
  // Observe the user object too: accepting a new credential may retain both ID and status.
  useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const api = getApi();
  const sessionScope = api.getSessionScope();
  const userId = useAuthStore.getState().user?.id ?? null;
  const generation = useRef(0);
  return useMemo(() => ({ api, sessionScope, userId, status, generation: ++generation.current }),
    [api, sessionScope, userId, status]);
}
