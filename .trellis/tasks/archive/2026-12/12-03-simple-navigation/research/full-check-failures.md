# Research: full check failure classification

- Query: Classify the completed navigation session's full `make check` Go failures without changing code or rerunning the suite.
- Scope: internal; retained execution log, current checked source, baseline dirty-path inventory and filesystem metadata.
- Date: 2026-12-03 (Asia/Shanghai).

## Findings

The literal full check **failed with exit 1 in stage 3**. All recorded Go failures have one common prerequisite signature: the artifact packager rejects its configured roots. This is an environment setup refusal before the intended business assertions, not evidence that the navigation change broke backend behavior.

Raw evidence: `/Users/artisan/.multica/simple-navigation-20261203/make-check-r1.log`. The final lines retain `Checks FAILED (exit 1)` and `make: *** [check] Error 1`; the isolated Go DB was dropped by cleanup. No successful rerun is claimed here.

### Exact failed package inventory

| Package (under github.com/multica-ai/multica/server) | Top-level failing tests | Diagnostic lines | Package terminal log line | Signature |
| --- | ---: | ---: | ---: | --- |
| `cmd/server` | 80 | 156 | 17180 | 155 × expected201/got503 + 1 × expected403/got503; body artifact_execution_unavailable |
| `internal/artifact` | 10 | 32 | 17252 | artifact adapter unavailable |
| `internal/handler` | 101 | 302 | 18117 | artifact adapter unavailable |
| `internal/service` | 34 | 68 | 20155 | artifact adapter unavailable |

Total: **225 top-level failing tests**, with 558 emitted test diagnostic lines. These counts are not a count of independent product bugs. Nested subtest failures are not added again to the top-level count. The run records 72 `ok` package terminals and 9 `[no test files]` package terminals; `ok` includes cached results and is not a named-test count.

### Root mechanism and evidence

- `scripts/dev-env.sh:53` derives `DEV_TMPDIR` from `MULTICA_DEV_TMPDIR`; `scripts/check.sh:180` creates it and line181 exports it as `TMPDIR`, `TMP`, `TEMP` for the check children.
- The inherited value still visible during this audit is `/Volumes/artisan/dev-cache/multica-dev-tmp`; both source/generated check env files contain no `MULTICA_DEV_TMPDIR`/`GOTMPDIR`/`TMPDIR` override. Runtime log paths (for example lines18222–18228) show actual fixtures under that same temporary root. The current local toolchain is Go1.27.0.
- `server/internal/artifact/packager_test.go:35` creates its fixture below `t.TempDir()` (resolving symlinks); lines87–93 construct/prepare the real Packager and abort on error. The first failure is `TestArtifactPackageDeterministic` at log17184–17185, before its `Pack` assertion.
- `server/internal/artifact/files_unix.go:92` rejects any ancestor not owned by the effective user/root, and rejects group/other writable ancestors except root-owned sticky directories. `server/internal/artifact/packager.go:50` maps a root-open error to `ErrDisabled`, defined as `artifact adapter unavailable` in `spec.go:35`.
- Actual read-only filesystem audit: `/Volumes/artisan/dev-cache/multica-dev-tmp` uid501 mode0700; `/Volumes/artisan/dev-cache` uid501 mode0755; **`/Volumes/artisan` uid501 mode0775**; `/Volumes` uid0 mode0755; `/` uid0 mode0755. None of these entries is a symlink. The user-owned0775 mount is a direct violation of the ancestor predicate even with private0700 descendants.
- Router fixture `server/cmd/server/agent_artifact_integration_test.go:101` also uses `t.TempDir()`, then supplies staging/output roots at lines131–133. `server/internal/handler/agent_artifact.go:57` maps unclassified artifact setup errors to503 `artifact_execution_unavailable`. Router log8967–8971 shows the same refusal in both legacy and password branches, and every156 router diagnostic is this response. Handler fixture `server/internal/handler/agent_artifact_test.go:95` directly constructs the real Packager and fails at setup if unavailable.
- This platform is supported: `files_unix.go:1` and `packager_test.go:1` include `linux || darwin`. Do not label this a generic macOS unsupported-feature failure.
- Go1.27's installed `/opt/homebrew/Cellar/go/1.27.0/libexec/src/testing/testing.go:1613` calls `os.MkdirTemp(os.Getenv("GOTMPDIR"), pattern)`. Current `GOTMPDIR` is absent; empty falls back to `os.TempDir()`. A subsequent run should explicitly configure **both** trusted fixture TMPDIR and GOTMPDIR, because changing only TMPDIR would not defeat a later inherited GOTMPDIR.

This is a static/source-backed diagnosis aligned with the recorded fixture paths; no syscall trace or corrected runtime replay was performed in this read-only audit. The failure text itself erases the precise root-open reason. The ancestry predicate and observed0775 path establish a concrete rejected precondition, but do not prove that no other failure will appear once setup succeeds.

### Relation to this navigation change

The task's `research/baseline-status.txt` already lists dirty backend files, including `server/cmd/server/agent_artifact_integration_test.go`, collaboration handler/service tests and verification scripts. Navigation implementation owns Core/Views/UI/E2E/docs and makes no backend artifact changes. The identified failure path is filesystem security in the existing artifact fixture and is independent of frontend navigation.

However, the saved baseline is a **dirty-path inventory, not a pre-change full Go execution**. It cannot prove these exact225 tests failed before this task, nor identify which older change introduced the environment configuration. Report **“full-check environment failure outside navigation scope; prior full-Go baseline not measured”**, not “all are proven pre-existing product failures.” Preserve unrelated backend/script changes and raw failure evidence.

### Executed, failed, skipped and not-run distinctions

| Gate | Actual result in this full-check run |
| --- | --- |
| Static lint/type checks | Passed15/15 Turbo tasks, plus UI export check |
| TypeScript/Vitest | Passed1,139 files /14,512 tests: Core4,861; Views7,942; Web324; Desktop1,321; Docs64 |
| Script regressions | `test-go.test.sh`, `dev-env.test.sh`, `check.test.sh` passed |
| Regular Go package command | Executed; failed four packages above; other package terminals must retain cached/no-test distinction |
| Artifact-dependent target behaviors | Failed during fixture prerequisite; intended assertions generally not reached |
| `pkg/agent/...` test command | **NOT_RUN** in this run: `scripts/test-go.sh:54` is reached only after its regular package command succeeds, with `set -e` active |
| `go vet -p 2 ./...` | **NOT_RUN**: after failed `test-go.sh` in `scripts/check.sh:201–203` |
| Full-check stages4–6 (API, builds, entire Playwright) | **NOT_RUN**: stage3 exited before these commands |
| Go skipped tests | **Unknown**, not zero. The command lacks `-v`/`-json`; no `--- SKIP` lines are emitted, so individual skip counts cannot be reconstructed |
| Separate targeted production Web/Electron acceptance | Parent retained `e2e-r3.log` with8 passes; this independent run does not convert full-check downstream stages to passed |

### Recommended next action (no code change required for this diagnosis)

Use a fresh task-owned non-Git fixture directory under a verified user/root ancestry chain, explicitly bind `MULTICA_DEV_TMPDIR`, `TMPDIR`, `TMP`, `TEMP`, `GOTMPDIR` in the actual test child, and retain this failed run. Do not chmod the shared volume, disable artifact protections, add skips or weaken assertions. Allocate a new isolated Go database/run identity before replay because the original fixtures executed and cleanup dropped the old Go DB. First replay the original artifact fixture unchanged, then the affected package inventory or full required gate as the main task decides. A narrow green replay is diagnostic evidence, not completion of the unexecuted full gate.

## Files found and related specs

- `scripts/check.sh`: ordered six-stage gate and early-exit boundary.
- `scripts/test-go.sh`: serialized regular packages; separate later Agent test command.
- `scripts/dev-env.sh`: inherited durable temporary-root selection.
- `server/internal/artifact/files_unix.go`: Unix root-chain ownership/mode validation.
- `server/internal/artifact/packager.go`: root rejection maps to unavailable adapter.
- `server/internal/artifact/packager_test.go`: deterministic real filesystem fixture.
- `server/internal/handler/agent_artifact.go`: HTTP503 projection of unavailable artifact machinery.
- `server/cmd/server/agent_artifact_integration_test.go`: actual router fixture roots.
- `.trellis/spec/server/database-test-isolation.md:450`: existing exact contract for trusted Go fixture/compiler scratch,0775 mount rejection, Go1.27 GOTMPDIR behavior and honest run classification.
- `.trellis/spec/server/verification-environment.md`: preserve source/configuration identity, isolate deployment/test settings, retain failures.

External references: none needed; installed Go1.27.0 source and repository contracts were inspected directly.

## Exact top-level failing test names

Each line below identifies the original log line. Subtest details remain in the unchanged raw log.

### github.com/multica-ai/multica/server/cmd/server

- L8967: `TestControlledArtifactRouterTaskIdentityAndHumanDecision`
- L8989: `TestControlledArtifactRouterScopeAndHeaders`
- L9025: `TestControlledArtifactRouterRestrictedCapabilities`
- L9047: `TestControlledArtifactRouterPasswordRevocationAndExpiry`
- L9082: `TestControlledArtifactRouterCloudIdentityCannotBecomeHuman`
- L9101: `TestControlledArtifactRouterPATRevocationAfterAuthentication`
- L9120: `TestControlledArtifactRouterPrivateSpecStaysOutOfWorkspaceQueue`
- L9224: `TestControlledArtifactRouterManagedBindingLiveFences`
- L9495: `TestCompletionAuthorizationProtectedThroughClaimedTaskRouter`
- L9524: `TestCollaborationCompletionProtectedThroughClaimedTaskRouter`
- L9718: `TestCollaborationStageCompletionPreviewRouterReadOnlyAndConsumedBinding`
- L9779: `TestCollaborationStageCompletionPreviewRouterCurrentConsumerObservations`
- L9865: `TestCollaborationStageCompletionPreviewIgnoresRetiredStage`
- L9926: `TestCollaborationStageCompletionPreviewRouterAuthentication`
- L9985: `TestCollaborationStageCompletionPreviewRouterStrictTransport`
- L10125: `TestCollaborationStageCompletionPreviewRouterCurrentSourceAndVersions`
- L10163: `TestCollaborationStageCompletionPreviewRouterPaginationAndOldRoute`
- L10192: `TestCollaborationStageCompletionPreviewRouterR38Scope`
- L10410: `TestCollaborationStageCompletionPreviewRouterReadRevocationOrders`
- L10589: `TestCollaborationStageCompletionPreviewRouterCurrentPasswordAndOrganization`
- L10635: `TestStageExecutionRouterPrivateControlAndActualArtifact`
- L10712: `TestCollaborationStagePolicyActivationPreservesConsumedCompletionHistory`
- L13181: `TestDeliveryCompletionAuthorizationRouterRealArtifactAndRestart`
- L13203: `TestDeliveryCompletionAuthorizationRouterRejectsMachineAndSpoofedIdentity`
- L13222: `TestDeliveryCompletionAuthorizationRouterDesignatedHumanKeepsEvaluationPrivate`
- L13241: `TestDeliveryCompletionAuthorizationRouterDesignatedTaskReadsOriginalGrant`
- L13260: `TestDeliveryCompletionAuthorizationRouterConflictingWorkspaceSelectors`
- L13279: `TestDeliveryCompletionAuthorizationRouterCurrentCredentialRecheck`
- L13298: `TestDeliveryCompletionAuthorizationRouterExpiryBounds`
- L13317: `TestDeliveryCompletionAuthorizationRouterSkipAndAmbiguousJSON`
- L13336: `TestDeliveryCompletionAuthorizationRouterRevocationRecovery`
- L13419: `TestDeliveryCompletionCollaborationRouterActualSourceAndRecovery`
- L13453: `TestDeliveryCompletionCollaborationRouterPrivateEvaluationAndAuthentication`
- L13563: `TestDeliveryCompletionCollaborationRouterCurrentIdentityAndChild`
- L13599: `TestDeliveryCompletionCollaborationRouterSelfAttachmentRemainsUnboundUntilAccepted`
- L13635: `TestDeliveryCompletionEnforcementRouterPublicActivation`
- L13691: `TestDeliveryCompletionEnforcementRouterOrdinaryAndMove`
- L13715: `TestDeliveryCompletionEnforcementRouterBatchCommittedPrefix`
- L13734: `TestDeliveryCompletionEnforcementRouterCreateAndCommentChild`
- L13753: `TestDeliveryCompletionEnforcementRouterPrivateObservationAndABA`
- L13772: `TestDeliveryCompletionEnforcementRouterRevokedGrantAndRollback`
- L13808: `TestDeliveryCompletionHintRouterRealPackageAndRestart`
- L13830: `TestDeliveryCompletionHintRouterTargetAndPolicyBranches`
- L13849: `TestDeliveryCompletionHintRouterIdentityAndPrivateKeyBoundaries`
- L13902: `TestDeliveryCompletionHintRouterRechecksCredentialAfterAuthentication`
- L13977: `TestDeliveryCompletionHintRouterStaleAndOriginalUnknown`
- L14003: `TestDeliveryCompletionHintRouterActualExpiryDoesNotRenewEvidence`
- L14022: `TestDeliveryCompletionHintRouterPolicyAndStatusLockContention`
- L14041: `TestDeliveryCompletionHintRouterLegacyCompletionsRemainIndependent`
- L14060: `TestDeliveryCompletionHintRouterRejectsIndependentCollaboration`
- L14079: `TestDeliveryCompletionManagedRouterDistinctIssuerAndContributor`
- L14200: `TestDeliveryCompletionManagedRouterLiveFences`
- L14232: `TestDeliveryCompletionManagedRouterBindingAbsenceCannotUpgrade`
- L14268: `TestDeliveryCompletionPreviewRouterAuthorizeCompleteRecover`
- L14290: `TestDeliveryCompletionPreviewRouterHumanAndWorkspaceBoundaries`
- L14343: `TestDeliveryCompletionWebhookRouterRequiresExplicitAuthorization`
- L14401: `TestDeliveryCompletionWebhookRouterExactGrantConsumesWithState`
- L14493: `TestDeliveryCompletionWebhookRouterTrustChangeRefuses`
- L14538: `TestDeliveryCompletionWebhookRouterAmbiguousGrantAndOpenSibling`
- L14560: `TestDeliveryCompletionWebhookRouterRejectsWrongProviderBinding`
- L14596: `TestDeliveryEvidenceRouterActualPackageObservation`
- L14618: `TestDeliveryEvidenceRouterCurrentCandidateAndLegacyUpdate`
- L14637: `TestDeliveryEvidenceRouterProjectAndIssueRevisionBinding`
- L14656: `TestDeliveryEvidenceRouterRejectsMachineAndForgedIdentity`
- L14709: `TestDeliveryEvidenceRouterCredentialRevocationAfterAuthentication`
- L14733: `TestDeliveryEvidenceRouterMissingEvidenceAndMalformedContract`
- L14752: `TestDeliveryPolicyRouterManagementAndHistory`
- L14771: `TestDeliveryPolicyRouterRefusesMalformedAndNonhumanWrites`
- L14807: `TestDeliveryEvaluationRouterRealPackageRestartAndLegacyCompatibility`
- L14829: `TestDeliveryEvaluationRouterIdentityAndRequestConflicts`
- L14848: `TestDeliveryEvaluationRouterAdmissionAndMalformedContract`
- L15003: `TestDeliveryEvaluationRouterCurrentApplicabilityAndPolicyRecovery`
- L15056: `TestDeliveryEvaluationRouterNonpassIsNeverPromoted`
- L15078: `TestDeliveryPolicyRouterRoleRevocationAfterAuthentication`
- L15097: `TestDeliveryEvaluationRouterStaleVersionStillChecksApproverAuthority`
- L15150: `TestDeliveryEvaluationRouterCredentialRevocationAfterAuthentication`
- L15174: `TestDeliveryEvaluationRouterProjectDeletionRetainsHistory`
- L15193: `TestDeliveryEvaluationRouterConcurrentKeyHasOneCommittedObservation`
- L15212: `TestDeliveryEvaluationRouterOriginalPassExpiresWithoutRenewal`
- L15231: `TestDeliveryEvaluationRouterMissingRetainedBindingRefusesHistory`

### github.com/multica-ai/multica/server/internal/artifact

- L17184: `TestArtifactPackageDeterministic`
- L17186: `TestArtifactPackageInputBoundaries`
- L17209: `TestArtifactPackageMutationDuringCapture`
- L17211: `TestArtifactPackageRootAndOutputBoundary`
- L17226: `TestArtifactPackageIOUncertainty`
- L17241: `TestArtifactPackageFrozenBinding`
- L17243: `TestArtifactPackageRejectsReplacedOutputWithSameBytes`
- L17245: `TestArtifactPackageConcurrentOutputCreation`
- L17247: `TestArtifactPackageParentReplacedWhileReading`
- L17249: `TestArtifactPackageCleanupDoesNotDeleteReplacedPartial`

### github.com/multica-ai/multica/server/internal/handler

- L17295: `TestControlledArtifactTaskCancellationBeforeClaim`
- L17297: `TestControlledArtifactTaskCancellationAfterClaim`
- L17299: `TestControlledArtifactLifecycle`
- L17301: `TestControlledArtifactRejections`
- L17326: `TestControlledArtifactOnePhysicalInvocation`
- L17328: `TestControlledArtifactUnknownNeverRetries`
- L17330: `TestControlledArtifactAuthorityLocks`
- L17341: `TestControlledArtifactWorkspaceDeletion`
- L17358: `TestControlledArtifactStoredBindingDrift`
- L17369: `TestControlledArtifactJWTExpiredAtWrite`
- L17371: `TestControlledArtifactCommitUncertainty`
- L17382: `TestControlledArtifactSameKeyConcurrency`
- L17384: `TestControlledArtifactSeparateApproverRevocation`
- L17386: `TestControlledArtifactCredentialRevocation`
- L17393: `TestControlledArtifactAdmissionFencesLaterRevocation`
- L17400: `TestControlledArtifactAgentReadRechecksInvocation`
- L17402: `TestControlledArtifactFinalizationLockConflict`
- L17404: `TestControlledArtifactActualAdmissionBeforeRevocation`
- L17423: `TestControlledArtifactCreateBeforeWorkspaceDelete`
- L17582: `TestStageWriterContinuationOrdinaryCompletionAndMoveM1Modes`
- L17595: `TestStageWriterContinuationBatchCommittedPrefix`
- L17597: `TestStageWriterContinuationDuplicateBatchBindingsBeforeEffects`
- L17602: `TestStageWriterContinuationChildSemanticEditsPreserveHistoricalMapping`
- L17613: `TestDeliveryCompletionActivationExplicitCASAndCapabilities`
- L17615: `TestDeliveryCompletionActivationEnforceEvaluationAndHintRemainObservations`
- L17617: `TestDeliveryCompletionActivationRejectsPartialSchemaAllowsOff`
- L17628: `TestDeliveryCompletionActivationExpiryAndOffRetention`
- L17630: `TestDeliveryCompletionActivationDependencyReadinessBeforePublicEnable`
- L17632: `TestDeliveryCompletionR38BindsActualPendingSubmission`
- L17634: `TestDeliveryCompletionAuthorizationActualArtifactAtomicConsumeAndReplay`
- L17636: `TestDeliveryCompletionAuthorizationRefusalsPreserveStatusAndGrant`
- L17651: `TestDeliveryCompletionAuthorizationRollbackRevokeAndTransactionIdentity`
- L17653: `TestDeliveryCompletionAuthorizationMissingBindingAndCreatePolicy`
- L17655: `TestDeliveryCompletionAuthorizationNoGateForArchivedDoneEditing`
- L17657: `TestDeliveryCompletionAuthorizationTaskAndConsumerIsolation`
- L17659: `TestDeliveryCompletionAuthorizationConsumeRevokeAndEvidenceLocks`
- L17661: `TestDeliveryCompletionAuthorizationTerminalInsertRechecksExpiry`
- L17666: `TestOrdinaryDeliveryBatchZeroRevisionConsumesExactGrant`
- L17668: `TestOrdinaryDeliveryBatchDuplicateAuthorizationOrOperationRefusesBeforeWrites`
- L17673: `TestDeliveryCompletionCollaborationActualSourceAndOriginalRecovery`
- L17680: `TestDeliveryCompletionCollaborationGrantAndRefusalDoNotBindAttachments`
- L17682: `TestDeliveryCompletionCollaborationCurrentBindingsRefuse`
- L17697: `TestDeliveryCompletionCollaborationSourceProjectMove`
- L17699: `TestDeliveryCompletionCollaborationChildLockAndRollback`
- L17704: `TestDeliveryCompletionR38AuthorizationHonorsCurrentConfiguration`
- L17706: `TestDeliveryCompletionConsumerDistinctContributor`
- L17708: `TestDeliveryCompletionHintMatchingPreservesPersistedFacts`
- L17710: `TestDeliveryCompletionHintApplicabilityBranchesDoNotReadKeys`
- L17721: `TestDeliveryCompletionHintStrictRequestAndStatus`
- L17723: `TestDeliveryCompletionHintKeyIsolationAndCurrentIdentity`
- L17725: `TestDeliveryCompletionHintOldNegativeNeverUpgrades`
- L17730: `TestDeliveryCompletionHintNonEvaluatingBranchesRequireCurrentAuthority`
- L17755: `TestDeliveryCompletionHintLiveInvalidationAndRefusal`
- L17774: `TestDeliveryCompletionHintCommitFailureHasNoSuccessOrWrites`
- L17779: `TestDeliveryCompletionHintConcurrentWriterFirst`
- L17786: `TestDeliveryCompletionHintFencesPolicyAndStatusUntilCommit`
- L17795: `TestDeliveryCompletionHintRejectsUnreadySchemaEvenWhenOff`
- L17800: `TestDeliveryCompletionHintErrorBodyDoesNotContainEvaluation`
- L17802: `TestDeliveryCompletionPreviewCurrentBindingsWithoutWrites`
- L17804: `TestDeliveryCompletionPreviewBranchesAndCurrentRefusal`
- L17831: `TestDeliveryCompletionPreviewCredentialHorizon`
- L17833: `TestDeliveryCompletionCandidatesPaginationAndAuthority`
- L17835: `TestDeliveryCompletionPreviewStrictInputsAndReadCommitFailure`
- L17837: `TestDeliveryCompletionPreviewIncompletePackageIsNotAuthorization`
- L17839: `TestDeliveryCompletionCandidatesBoundedHiddenScan`
- L17841: `TestDeliveryCompletionResourceDeletionRetainsOriginalAuthorizationAndTerminal`
- L17848: `TestDeliveryCompletionWebhookSignatureRecheckedInStatusTransaction`
- L17853: `TestDeliveryEvidenceActualPackageSnapshot`
- L17855: `TestDeliveryEvidenceNoFalseGreen`
- L17888: `TestDeliveryEvidenceWriterFirst`
- L17907: `TestDeliveryEvidenceObservationFencesWriters`
- L17922: `TestDeliveryEvidenceProjectBinding`
- L17924: `TestDeliveryEvidenceDistinctHistoricalPrincipals`
- L17937: `TestDeliveryEvidenceVCSSelection`
- L17939: `TestDeliveryEvidenceReceiptBindingSurvivesRehash`
- L17950: `TestDeliveryEvidenceCommitFailure`
- L17955: `TestDeliveryPolicyProjectWaitShortReader`
- L17958: `TestDeliveryPolicyProjectWaitBoundaries`
- L17965: `TestDeliveryPolicyRuntimeSchemaRefusesPartialAndWrongIndexes`
- L17976: `TestDeliveryPolicyDefaultAppendAndCAS`
- L17978: `TestDeliveryPolicyManagementAuthority`
- L17985: `TestDeliveryPolicyStrictRequests`
- L17987: `TestDeliveryEvaluationPersistentIdentityAndRestart`
- L17989: `TestDeliveryEvaluationInvalidationAndImmutableRecovery`
- L18014: `TestDeliveryEvaluationUnknownAndHoldNeverUpgrade`
- L18021: `TestDeliveryEvaluationActorIsolationAndStrictBody`
- L18023: `TestDeliveryEvaluationCommitUncertainty`
- L18028: `TestDeliveryPolicyCommitUncertainty`
- L18033: `TestDeliveryEvaluationConcurrentSingleRow`
- L18035: `TestDeliveryPolicyEvaluationFencesChanges`
- L18044: `TestDeliveryEvaluationDeletionRetention`
- L18051: `TestDeliveryEvaluationRevocationEvenAfterVersionDrift`
- L18058: `TestDeliveryEvaluationCurrentCredentialBackstop`
- L18060: `TestDeliveryEvaluationNoProjectAndVersionConflict`
- L18062: `TestDeliveryPolicyConcurrentCAS`
- L18064: `TestDeliveryPolicyWriterFirstRefuses`
- L18069: `TestDeliveryEvaluationWriterFirstRefuses`
- L18082: `TestDeliveryEvaluationDistinctHistoricalPrincipals`
- L18104: `TestOrdinaryDeliveryActualConsumptionAndReplay`
- L18106: `TestOrdinaryDeliveryMixedCompletionRefusesActualChanges`
- L18111: `TestOrdinaryDeliveryBatchUnknownCommitRecovery`

### github.com/multica-ai/multica/server/internal/service

- L18229: `TestCollaborationCompletionCandidatesR4Coexistence`
- L18234: `TestCollaborationCompletionCandidatesSiblingReads`
- L18239: `TestCollaborationCompletionCandidatesWriterFences`
- L18244: `TestCollaborationCompletionCandidatesCurrentAuthority`
- L18255: `TestCollaborationCompletionPreviewAdminCurrentSubmission`
- L18258: `TestCollaborationCompletionPreviewManagedSubmission`
- L18269: `TestCollaborationCompletionPreviewRetainedEvidenceIsolation`
- L18271: `TestCollaborationCompletionPreviewManagedSubmissionR4Coexistence`
- L18276: `TestCollaborationCompletionPreviewManagedSubmissionSiblingReads`
- L18279: `TestCollaborationCompletionPreviewManagedSubmissionWriterFences`
- L18284: `TestCollaborationCompletionPreviewManagedSubmissionCurrentAuthority`
- L18303: `TestCollaborationRetiredStageHistoryOffersNoActions`
- L18316: `TestStageCompletionIndependentConsumerAuthorityAndMinimalReceipt`
- L18325: `TestStageArtifactReadProjectionConcurrentR4`
- L18327: `TestStageArtifactReadProjectionConcurrentR4T4`
- L18329: `TestStageArtifactReadProjectionWriterFences`
- L18334: `TestStageArtifactReadProjectionRevocation`
- L18339: `TestStageExitContinuationPolicyCompletionCommitOrders`
- L18344: `TestStageExitContinuationRootMoveCompletionCommitOrders`
- L18349: `TestStageArtifactReportReadAuthorityMatchesR4`
- L18351: `TestStageArtifactReportAuthorityLocksAcrossReadAndQA`
- L18358: `TestStageArtifactReportRevocationBeforeAuthorityLockDiscardsSnapshot`
- L18363: `TestStageArtifactReportCachedCursorDoesNotRestoreAuthority`
- L18365: `TestStageArtifactReportEmptyListStillChecksFrozenSource`
- L18367: `TestStageTestReportUnboundRunKeepsAuthorizedEmptyList`
- L18370: `TestCollaborationWorkflowReceiptReadThenStageEvidence`
- L18372: `TestCollaborationWorkflowStageEvidenceThenReceiptRead`
- L18402: `TestDeliveryCompletionConsumedGetReadCoexistence`
- L18413: `TestDeliveryCompletionConsumedGetWriterFences`
- L18418: `TestDeliveryCompletionConsumedGetCurrentAuthority`
- L19992: `TestOrdinaryIdlePreflightFailureDoesNotAuthorizeClaim`
- L19994: `TestOrdinaryIdleClaimAndR4Coexistence`
- L19999: `TestOrdinaryReclaimPreservesAuthorityFences`
- L20152: `TestStageArtifactReportHTTPReadAuthorityEnvelope`

## Caveats / Not Found

- No full-suite rerun, fixture mutation, product change, Git operation or credential disclosure was performed by this audit.
- The current environment/path observation supports the recorded failure but is not a frozen process environment captured at the failing syscall.
- Exact passing/skipped Go test counts are unavailable from this nonverbose log. Runtime warning messages containing “skipped” are not Go test skip events.
- A future trusted-root replay may expose independent backend issues; no claim that every test will then pass is made.


## Bounded replay preparation (follow-up)

The parent requested a secure-temporary-root replay of only `./internal/artifact`.
Read-only inspection found no `TestMain`, database client/configuration, network
client or external command invocation in this package; its15 top-level tests
are10 real local-filesystem Packager tests and5 pure Spec tests. Existing
`scripts/go-test-with-agent-cli-guard.sh` wraps the command with sentinel agent
executables and fails any accidental user-installed Agent CLI invocation.

The proposed root `/Users/artisan/.multica/simple-navigation-20261203/go-temp`
was absent at inspection. Existing ancestry is valid: task root UID5010700,
`.multica` UID5010755, user directory UID5010750, `/Users` and `/` UID00755,
without symlinks. The main/implement session must create the new0700 root and
run the bounded test because this research role only writes inside task/research.
No test runtime pass is claimed by this preparation. Leave HOME and the running
API database unchanged; bind both TMPDIR and GOTMPDIR for the command.

## Executed secure-directory follow-up

Main session ran `go test -count=1 -timeout=2m -json ./internal/artifact` through the repository ambient-agent guard with TMPDIR/TMP/TEMP/GOTMPDIR set to private `/Users/artisan/.multica/simple-navigation-20261203/go-temp` (0700). Exit 0: 15 top-level tests passed, 78 pass events including subtests, zero failures/skips. All ten previously failing artifact top-level cases passed. Evidence: `artifact-secure-temp.jsonl` and stderr. No database/server was touched. This verifies the fixture-path diagnosis for this package only; the other three packages and full Go race pipeline were not rerun. The original make-check remains FAILED.
