# Original Go skip audit

Exact non-Agent baseline skip events: 104. These are the original final 85-package run, not current rerun results.

| Category | Count |
|---|---|
| pg_bigm | 1 |
| linux-namespace | 1 |
| redis | 92 |
| m1-fixture | 1 |
| unconditional-todo | 2 |
| windows | 1 |
| iteration-p95 | 2 |
| live-skills-github | 1 |
| triage-perf | 1 |
| triage-wire-export | 1 |
| no-http-recipes | 1 |

| ID | Package / test | Original reason | Current evidence |
|---|---|---|---|
| G001 | `github.com/multica-ai/multica/server/cmd/migrate` / `TestCommentContentBigramRequirementMatchesRealPGBigm` | migrate_comment_search_index_strategy_test.go:156: Postgres does not provide pg_bigm; install it to run the real-opclass integration test | Not run in this inventory lane |
| G002 | `github.com/multica-ai/multica/server/cmd/server` / `TestCollaborationSquadCLIAndDaemonCapacityOneRoutesLinux` | collaboration_daemon_cli_routes_test.go:27: requires explicit Linux namespace integration environment | Not run in this inventory lane |
| G003 | `github.com/multica-ai/multica/server/cmd/server` / `TestKnowledgeQueuedFrameRejectsStalePATCacheAfterRevocationOrExpiry` | collaboration_knowledge_realtime_test.go:125: requires isolated REDIS_TEST_URL | Not run in this inventory lane |
| G004 | `github.com/multica-ai/multica/server/cmd/server` / `TestDeliveryCompletionM1BrowserFixture` | delivery_completion_preview_integration_test.go:103: opt-in M1 browser fixture | Not run in this inventory lane |
| G005 | `github.com/multica-ai/multica/server/internal/auth` / `TestCloudPATVerifier_CacheHitSkipsHTTP` | cloud_pat_test.go:290: REDIS_TEST_URL not set | Not run in this inventory lane |
| G006 | `github.com/multica-ai/multica/server/internal/auth` / `TestCloudPATVerifier_NegativesNotCached` | cloud_pat_test.go:324: REDIS_TEST_URL not set | Not run in this inventory lane |
| G007 | `github.com/multica-ai/multica/server/internal/auth` / `TestCloudPATVerifier_LookupRejectsUnknownOwner` | cloud_pat_test.go:356: REDIS_TEST_URL not set | Not run in this inventory lane |
| G008 | `github.com/multica-ai/multica/server/internal/auth` / `TestCloudPATVerifier_LookupSuccessIsCached` | cloud_pat_test.go:435: REDIS_TEST_URL not set | Not run in this inventory lane |
| G009 | `github.com/multica-ai/multica/server/internal/auth` / `TestDaemonTokenCache_SetGetInvalidate` | daemon_token_cache_test.go:27: REDIS_TEST_URL not set | Not run in this inventory lane |
| G010 | `github.com/multica-ai/multica/server/internal/auth` / `TestDaemonTokenCache_TTL` | daemon_token_cache_test.go:51: REDIS_TEST_URL not set | Not run in this inventory lane |
| G011 | `github.com/multica-ai/multica/server/internal/auth` / `TestDaemonTokenCache_Set_RespectsClampedTTL` | daemon_token_cache_test.go:69: REDIS_TEST_URL not set | Not run in this inventory lane |
| G012 | `github.com/multica-ai/multica/server/internal/auth` / `TestMembershipCache_SetGetInvalidate` | membership_cache_test.go:27: REDIS_TEST_URL not set | Not run in this inventory lane |
| G013 | `github.com/multica-ai/multica/server/internal/auth` / `TestMembershipCache_TTL` | membership_cache_test.go:50: REDIS_TEST_URL not set | Not run in this inventory lane |
| G014 | `github.com/multica-ai/multica/server/internal/auth` / `TestMembershipCache_IsolatesKeysByUser` | membership_cache_test.go:68: REDIS_TEST_URL not set | Not run in this inventory lane |
| G015 | `github.com/multica-ai/multica/server/internal/auth` / `TestPasswordLimiterSharedAtomicAdmission` | password_limiter_integration_test.go:20: MULTICA_TEST_REDIS_URL not configured | Not run in this inventory lane |
| G016 | `github.com/multica-ai/multica/server/internal/auth` / `TestPATCache_SetGetInvalidate` | pat_cache_test.go:61: REDIS_TEST_URL not set | Not run in this inventory lane |
| G017 | `github.com/multica-ai/multica/server/internal/auth` / `TestPATCache_TTL` | pat_cache_test.go:90: REDIS_TEST_URL not set | Not run in this inventory lane |
| G018 | `github.com/multica-ai/multica/server/internal/auth` / `TestPATCache_Set_RespectsClampedTTL` | pat_cache_test.go:142: REDIS_TEST_URL not set | Not run in this inventory lane |
| G019 | `github.com/multica-ai/multica/server/internal/cli` / `TestCLIConfig_UnknownFieldsArePreserved` | config_test.go:265: documenting known limitation: encoding/json drops unknown fields on round-trip; future PR can switch to a preserving encoder | Not run in this inventory lane |
| G020 | `github.com/multica-ai/multica/server/internal/daemon` / `TestIsDriveRoot` | local_directory_test.go:383: windows-only behaviour | Not run in this inventory lane |
| G021 | `github.com/multica-ai/multica/server/internal/handler` / `TestWebhookHandler_DBErrorOnTokenLookupReturns500` | autopilot_webhook_handler_test.go:971: 500-branch requires injecting a stub Queries; left as a code-review-protected invariant | Not run in this inventory lane |
| G022 | `github.com/multica-ai/multica/server/internal/handler` / `TestRequireDaemonWorkspaceAccess_CacheHit` | daemon_test.go:3836: REDIS_TEST_URL not set | Not run in this inventory lane |
| G023 | `github.com/multica-ai/multica/server/internal/handler` / `TestRequireDaemonWorkspaceAccess_CacheMissBackfills` | daemon_test.go:3863: REDIS_TEST_URL not set | Not run in this inventory lane |
| G024 | `github.com/multica-ai/multica/server/internal/handler` / `TestMembershipCache_InvalidatedOnDeleteMember` | daemon_test.go:3893: REDIS_TEST_URL not set | Not run in this inventory lane |
| G025 | `github.com/multica-ai/multica/server/internal/handler` / `TestMembershipCache_InvalidatedOnUpdateMember` | daemon_test.go:3920: REDIS_TEST_URL not set | Not run in this inventory lane |
| G026 | `github.com/multica-ai/multica/server/internal/handler` / `TestMembershipCache_InvalidatedOnLeaveWorkspace` | daemon_test.go:3945: REDIS_TEST_URL not set | Not run in this inventory lane |
| G027 | `github.com/multica-ai/multica/server/internal/handler` / `TestMembershipCache_InvalidatedOnDeleteWorkspace` | daemon_test.go:3968: REDIS_TEST_URL not set | Not run in this inventory lane |
| G028 | `github.com/multica-ai/multica/server/internal/handler` / `TestIterationI1P95` | iteration_i1_p95_test.go:25: opt-in: MULTICA_RUN_I1_P95=1 with an exclusive DATABASE_URL | Not run in this inventory lane |
| G029 | `github.com/multica-ai/multica/server/internal/handler` / `TestIterationI1DisableP95` | iteration_i1_p95_test.go:160: opt-in: MULTICA_RUN_I1_P95=1 with an exclusive DATABASE_URL | Not run in this inventory lane |
| G030 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLivenessStore_TouchAndIsAlive` | runtime_liveness_store_test.go:26: REDIS_TEST_URL not set | Not run in this inventory lane |
| G031 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLivenessStore_TTLExpiry` | runtime_liveness_store_test.go:51: REDIS_TEST_URL not set | Not run in this inventory lane |
| G032 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLivenessStore_Forget` | runtime_liveness_store_test.go:78: REDIS_TEST_URL not set | Not run in this inventory lane |
| G033 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLivenessStore_BatchEmptyInput` | runtime_liveness_store_test.go:97: REDIS_TEST_URL not set | Not run in this inventory lane |
| G034 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillListStore_CreateGetComplete` | runtime_local_skills_redis_store_test.go:82: REDIS_TEST_URL not set | Not run in this inventory lane |
| G035 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillListStore_CreateWithoutMultiPermission` | runtime_local_skills_redis_store_test.go:135: REDIS_TEST_URL not set | Not run in this inventory lane |
| G036 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillListStore_PopPendingAcrossInstances` | runtime_local_skills_redis_store_test.go:165: REDIS_TEST_URL not set | Not run in this inventory lane |
| G037 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillListStore_PopPendingConcurrent` | runtime_local_skills_redis_store_test.go:207: REDIS_TEST_URL not set | Not run in this inventory lane |
| G038 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillListStore_PendingTimeout` | runtime_local_skills_redis_store_test.go:255: REDIS_TEST_URL not set | Not run in this inventory lane |
| G039 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillImportStore_PreservesCreatorID` | runtime_local_skills_redis_store_test.go:290: REDIS_TEST_URL not set | Not run in this inventory lane |
| G040 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillImportStore_CreateWithoutMultiPermission` | runtime_local_skills_redis_store_test.go:339: REDIS_TEST_URL not set | Not run in this inventory lane |
| G041 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillImportStore_CompletePreservesFiles` | runtime_local_skills_redis_store_test.go:368: REDIS_TEST_URL not set | Not run in this inventory lane |
| G042 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillImportStore_PreservesConflict` | runtime_local_skills_redis_store_test.go:426: REDIS_TEST_URL not set | Not run in this inventory lane |
| G043 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillImportStore_PopPendingAcrossInstances` | runtime_local_skills_redis_store_test.go:459: REDIS_TEST_URL not set | Not run in this inventory lane |
| G044 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillListStore_PerRuntimeIsolation` | runtime_local_skills_redis_store_test.go:492: REDIS_TEST_URL not set | Not run in this inventory lane |
| G045 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillListStore_PopPendingAtomicClaim` | runtime_local_skills_redis_store_test.go:532: REDIS_TEST_URL not set | Not run in this inventory lane |
| G046 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisLocalSkillImportStore_PopPendingBatch` | runtime_local_skills_redis_store_test.go:569: REDIS_TEST_URL not set | Not run in this inventory lane |
| G047 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelCatalogCache_RoundTrip` | runtime_model_catalog_redis_cache_test.go:16: REDIS_TEST_URL not set | Not run in this inventory lane |
| G048 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelCatalogCache_SkipsUncacheableResults` | runtime_model_catalog_redis_cache_test.go:57: REDIS_TEST_URL not set | Not run in this inventory lane |
| G049 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelCatalogCache_InvalidateAndExpiry` | runtime_model_catalog_redis_cache_test.go:77: REDIS_TEST_URL not set | Not run in this inventory lane |
| G050 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelCatalogCache_DropsUndecodableSnapshot` | runtime_model_catalog_redis_cache_test.go:114: REDIS_TEST_URL not set | Not run in this inventory lane |
| G051 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelListStore_CreateGetComplete` | runtime_models_redis_store_test.go:55: REDIS_TEST_URL not set | Not run in this inventory lane |
| G052 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelListStore_CreateWithoutMultiPermission` | runtime_models_redis_store_test.go:102: REDIS_TEST_URL not set | Not run in this inventory lane |
| G053 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelListStore_PopPendingAcrossInstances` | runtime_models_redis_store_test.go:133: REDIS_TEST_URL not set | Not run in this inventory lane |
| G054 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelListStore_PopPendingConcurrent` | runtime_models_redis_store_test.go:175: REDIS_TEST_URL not set | Not run in this inventory lane |
| G055 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelListStore_PendingTimeout` | runtime_models_redis_store_test.go:227: REDIS_TEST_URL not set | Not run in this inventory lane |
| G056 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelListStore_RunningTimeout` | runtime_models_redis_store_test.go:266: REDIS_TEST_URL not set | Not run in this inventory lane |
| G057 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisModelListStore_HasPending` | runtime_models_redis_store_test.go:301: REDIS_TEST_URL not set | Not run in this inventory lane |
| G058 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_CreateGetComplete` | runtime_update_redis_store_test.go:47: REDIS_TEST_URL not set | Not run in this inventory lane |
| G059 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_CreateWithoutMultiPermission` | runtime_update_redis_store_test.go:84: REDIS_TEST_URL not set | Not run in this inventory lane |
| G060 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_PopPendingAcrossInstances` | runtime_update_redis_store_test.go:112: REDIS_TEST_URL not set | Not run in this inventory lane |
| G061 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_ReportAndPollAcrossInstances` | runtime_update_redis_store_test.go:147: REDIS_TEST_URL not set | Not run in this inventory lane |
| G062 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_FailAcrossInstances` | runtime_update_redis_store_test.go:176: REDIS_TEST_URL not set | Not run in this inventory lane |
| G063 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_RejectsConcurrentActive` | runtime_update_redis_store_test.go:204: REDIS_TEST_URL not set | Not run in this inventory lane |
| G064 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_RunningTimeoutClearsActive` | runtime_update_redis_store_test.go:224: REDIS_TEST_URL not set | Not run in this inventory lane |
| G065 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisUpdateStore_PopPendingConcurrent` | runtime_update_redis_store_test.go:259: REDIS_TEST_URL not set | Not run in this inventory lane |
| G066 | `github.com/multica-ai/multica/server/internal/handler` / `TestFetchFromSkillsSh_AnthropicPptxIntegration` | skill_test.go:989: set MULTICA_RUN_SKILLS_SH_INTEGRATION=1 to run live GitHub integration test | Not run in this inventory lane |
| G067 | `github.com/multica-ai/multica/server/internal/handler` / `TestTriageQueueScaleBaseline` | triage_performance_test.go:20: set MULTICA_TRIAGE_PERF=1 to measure 10k formal/2k pending | Not run in this inventory lane |
| G068 | `github.com/multica-ai/multica/server/internal/handler` / `TestTriageWireFixtures` | triage_test.go:566: wire fixture export requested only by cross-package verification | Not run in this inventory lane |
| G069 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisWebhookRateLimiter_RejectsAboveLimit` | webhook_rate_limiter_test.go:132: REDIS_TEST_URL not set | Not run in this inventory lane |
| G070 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisWebhookIPRateLimiter_HasSeparateBudgetFromTokenLimiter` | webhook_rate_limiter_test.go:156: REDIS_TEST_URL not set | Not run in this inventory lane |
| G071 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisSlidingWindowRateLimiter_SeparatesInvitationNamespaces` | webhook_rate_limiter_test.go:181: REDIS_TEST_URL not set | Not run in this inventory lane |
| G072 | `github.com/multica-ai/multica/server/internal/handler` / `TestRedisSlidingWindowRateLimiter_PreservesWebhookFailOpenAndExposesErrors` | webhook_rate_limiter_test.go:202: REDIS_TEST_URL not set | Not run in this inventory lane |
| G073 | `github.com/multica-ai/multica/server/internal/handler` / `TestMcpMarketPublicHTTPRecipeLifecycle` | workspace_mcp_template_test.go:228: the catalog ships no HTTP recipes | Not run in this inventory lane |
| G074 | `github.com/multica-ai/multica/server/internal/integrations/wecom` / `TestRelay_ARetriedReplyKeepsItsPlaceInLine` | relay_ordering_db_test.go:202: REDIS_TEST_URL not set | Not run in this inventory lane |
| G075 | `github.com/multica-ai/multica/server/internal/integrations/wecom` / `TestRelay_AReplyNoReplicaCouldSendIsCountedOnce` | relay_ordering_db_test.go:336: REDIS_TEST_URL not set | Not run in this inventory lane |
| G076 | `github.com/multica-ai/multica/server/internal/integrations/wecom` / `TestRelay_ADeliveredReplyIsCountedOnceAndNotAlsoLost` | relay_ordering_db_test.go:374: REDIS_TEST_URL not set | Not run in this inventory lane |
| G077 | `github.com/multica-ai/multica/server/internal/middleware` / `TestAuth_PATCacheHit` | auth_test.go:315: REDIS_TEST_URL not set | Not run in this inventory lane |
| G078 | `github.com/multica-ai/multica/server/internal/middleware` / `TestDaemonAuth_DaemonTokenCacheHit` | daemon_auth_test.go:17: REDIS_TEST_URL not set | Not run in this inventory lane |
| G079 | `github.com/multica-ai/multica/server/internal/middleware` / `TestDaemonAuth_PATCacheHit` | daemon_auth_test.go:59: REDIS_TEST_URL not set | Not run in this inventory lane |
| G080 | `github.com/multica-ai/multica/server/internal/middleware` / `TestDaemonAuth_StripsClientSuppliedActorSource` | daemon_auth_test.go:121: REDIS_TEST_URL not set | Not run in this inventory lane |
| G081 | `github.com/multica-ai/multica/server/internal/middleware` / `TestPluginRateLimitIsPerCredentialAndUsesStableProblem` | plugin_ratelimit_test.go:16: REDIS_TEST_URL not set | Not run in this inventory lane |
| G082 | `github.com/multica-ai/multica/server/internal/middleware` / `TestRateLimit_AllowsUnderLimit` | ratelimit_test.go:31: REDIS_TEST_URL not set | Not run in this inventory lane |
| G083 | `github.com/multica-ai/multica/server/internal/middleware` / `TestRateLimit_BlocksOverLimit` | ratelimit_test.go:47: REDIS_TEST_URL not set | Not run in this inventory lane |
| G084 | `github.com/multica-ai/multica/server/internal/middleware` / `TestRateLimit_RetryAfterHeader` | ratelimit_test.go:80: REDIS_TEST_URL not set | Not run in this inventory lane |
| G085 | `github.com/multica-ai/multica/server/internal/middleware` / `TestRateLimit_DifferentIPs` | ratelimit_test.go:104: REDIS_TEST_URL not set | Not run in this inventory lane |
| G086 | `github.com/multica-ai/multica/server/internal/middleware` / `TestRateLimit_LuaScript_SetsTTL` | ratelimit_test.go:201: REDIS_TEST_URL not set | Not run in this inventory lane |
| G087 | `github.com/multica-ai/multica/server/internal/service` / `TestEmptyClaimCache_EmptyRuntimeIDIsNoOp` | empty_claim_cache_test.go:64: REDIS_TEST_URL not set | Not run in this inventory lane |
| G088 | `github.com/multica-ai/multica/server/internal/service` / `TestEmptyClaimCache_MarkAndIsEmptyVersionMatched` | empty_claim_cache_test.go:76: REDIS_TEST_URL not set | Not run in this inventory lane |
| G089 | `github.com/multica-ai/multica/server/internal/service` / `TestEmptyClaimCache_BumpInvalidatesPriorMark` | empty_claim_cache_test.go:95: REDIS_TEST_URL not set | Not run in this inventory lane |
| G090 | `github.com/multica-ai/multica/server/internal/service` / `TestEmptyClaimCache_StaleMarkRejected` | empty_claim_cache_test.go:116: REDIS_TEST_URL not set | Not run in this inventory lane |
| G091 | `github.com/multica-ai/multica/server/internal/service` / `TestEmptyClaimCache_TTL` | empty_claim_cache_test.go:135: REDIS_TEST_URL not set | Not run in this inventory lane |
| G092 | `github.com/multica-ai/multica/server/internal/service` / `TestEmptyClaimCache_RuntimeIsolation` | empty_claim_cache_test.go:150: REDIS_TEST_URL not set | Not run in this inventory lane |
| G093 | `github.com/multica-ai/multica/server/internal/service` / `TestReclaimCheckCache_ProductionWindowHintOutlivesDeadline` | reclaim_check_cache_test.go:46: REDIS_TEST_URL not set | Not run in this inventory lane |
| G094 | `github.com/multica-ai/multica/server/internal/service` / `TestReclaimCheckCache_CheckedHintIsDeferredAndRetriggers` | reclaim_check_cache_test.go:80: REDIS_TEST_URL not set | Not run in this inventory lane |
| G095 | `github.com/multica-ai/multica/server/internal/service` / `TestReclaimCheckCache_TrackLaterAndForget` | reclaim_check_cache_test.go:133: REDIS_TEST_URL not set | Not run in this inventory lane |
| G096 | `github.com/multica-ai/multica/server/internal/service` / `TestReclaimCheckCache_CollectionCheckAlignsBackstops` | reclaim_check_cache_test.go:169: REDIS_TEST_URL not set | Not run in this inventory lane |
| G097 | `github.com/multica-ai/multica/server/internal/service` / `TestReclaimCheckCache_DueRuntimeIDsPreservesInputOrder` | reclaim_check_cache_test.go:203: REDIS_TEST_URL not set | Not run in this inventory lane |
| G098 | `github.com/multica-ai/multica/server/internal/service` / `TestReclaimCheckCache_MarkCheckedBatchLimitFailsOpen` | reclaim_check_cache_test.go:224: REDIS_TEST_URL not set | Not run in this inventory lane |
| G099 | `github.com/multica-ai/multica/server/internal/service` / `TestClaimTasksForRuntimes_AnyDueRuntimeChecksTheCompleteSet` | task_batch_claim_test.go:175: REDIS_TEST_URL not set | Not run in this inventory lane |
| G100 | `github.com/multica-ai/multica/server/internal/service` / `TestClaimTasksForRuntimes_EmptyReclaimDefersHintForRetry` | task_batch_claim_test.go:234: REDIS_TEST_URL not set | Not run in this inventory lane |
| G101 | `github.com/multica-ai/multica/server/internal/service` / `TestNotifyTaskAvailable_BumpsBeforeWakeup` | task_notify_test.go:32: REDIS_TEST_URL not set | Not run in this inventory lane |
| G102 | `github.com/multica-ai/multica/server/internal/service` / `TestNotifyTaskAvailable_InvalidWithoutRuntimeIsNoOp` | task_notify_test.go:79: REDIS_TEST_URL not set | Not run in this inventory lane |
| G103 | `github.com/multica-ai/multica/server/internal/service` / `TestNotifyTaskFinished_BumpsBeforeRuntimeWakeup` | task_notify_test.go:110: REDIS_TEST_URL not set | Not run in this inventory lane |
| G104 | `github.com/multica-ai/multica/server/internal/service` / `TestNotifyTaskEnqueued_UnwiredServiceCannotInvalidateClaimVerdict` | task_notify_test.go:183: REDIS_TEST_URL not set | Not run in this inventory lane |
