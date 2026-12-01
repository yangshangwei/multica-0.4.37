import { useT } from "../i18n";

/** Every server enum goes through a `default` branch: an unfamiliar value is shown as unknown, never as a known state. */
export function useCollaborationStageLabels() {
  const { t } = useT("collaboration");
  const refusal = (code: string | null): string => {
    switch (code) {
      case "forbidden": return t(($) => $.stage.refusals.forbidden);
      case "stale_authority": return t(($) => $.stage.refusals.stale_authority);
      case "stale_revision": return t(($) => $.stage.refusals.stale_revision);
      case "stage_policy_disabled": return t(($) => $.stage.refusals.stage_policy_disabled);
      case "stage_policy_changed": return t(($) => $.stage.refusals.stage_policy_changed);
      case "stage_roles_unconfigured": return t(($) => $.stage.refusals.stage_roles_unconfigured);
      case "stage_roles_changed": return t(($) => $.stage.refusals.stage_roles_changed);
      case "stage_role_required": return t(($) => $.stage.refusals.stage_role_required);
      case "issue_closed": return t(($) => $.stage.refusals.issue_closed);
      case "stage_configuration_denied": return t(($) => $.stage.refusals.stage_configuration_denied);
      case "stage_self_review_forbidden": return t(($) => $.stage.refusals.stage_self_review_forbidden);
      case "stage_qa_release_conflict": return t(($) => $.stage.refusals.stage_qa_release_conflict);
      case "stage_role_target_unavailable": return t(($) => $.stage.refusals.stage_role_target_unavailable);
      case "stage_source_unavailable": return t(($) => $.stage.refusals.stage_source_unavailable);
      case "stage_proposal_not_found": return t(($) => $.stage.refusals.stage_proposal_not_found);
      case "stage_candidate_changed": return t(($) => $.stage.refusals.stage_candidate_changed);
      case "stage_proposal_already_materialized": return t(($) => $.stage.refusals.stage_proposal_already_materialized);
      case "stage_proposal_unchanged": return t(($) => $.stage.refusals.stage_proposal_unchanged);
      case "stage_candidate_not_pending": return t(($) => $.stage.refusals.stage_candidate_not_pending);
      case "stage_candidate_stale": return t(($) => $.stage.refusals.stage_candidate_stale);
      case "stage_needs_confirmation": return t(($) => $.stage.refusals.stage_needs_confirmation);
      case "stage_source_creation_denied": return t(($) => $.stage.refusals.stage_source_creation_denied);
      case "stage_child_creation_refused": return t(($) => $.stage.refusals.stage_child_creation_refused);
      case "stage_scope_changed": return t(($) => $.stage.refusals.stage_scope_changed);
      case "stage_scope_child_unavailable": return t(($) => $.stage.refusals.stage_scope_child_unavailable);
      case "stage_child_unconfirmed": return t(($) => $.stage.refusals.stage_child_unconfirmed);
      case "stage_pull_request_unavailable": return t(($) => $.stage.refusals.stage_pull_request_unavailable);
      case "stage_head_changed": return t(($) => $.stage.refusals.stage_head_changed);
      case "stage_trust_changed": return t(($) => $.stage.refusals.stage_trust_changed);
      case "stage_artifact_unavailable": return t(($) => $.stage.refusals.stage_artifact_unavailable);
      case "stage_ci_missing": return t(($) => $.stage.refusals.stage_ci_missing);
      case "stage_ci_failed": return t(($) => $.stage.refusals.stage_ci_failed);
      case "stage_ci_stale": return t(($) => $.stage.refusals.stage_ci_stale);
      case "stage_ci_unsupported": return t(($) => $.stage.refusals.stage_ci_unsupported);
      case "stage_evidence_changed": return t(($) => $.stage.refusals.stage_evidence_changed);
      case "stage_evidence_unavailable": return t(($) => $.stage.refusals.stage_evidence_unavailable);
      case "stage_dependency_invalid": return t(($) => $.stage.refusals.stage_dependency_invalid);
      case "stage_test_report_unusable": return t(($) => $.stage.refusals.stage_test_report_unusable);
      case "stage_execution_fact_missing": return t(($) => $.stage.refusals.stage_execution_fact_missing);
      case "stage_execution_unavailable": return t(($) => $.stage.refusals.stage_execution_unavailable);
      case "stage_execution_target_changed": return t(($) => $.stage.refusals.stage_execution_target_changed);
      case "stage_execution_pending": return t(($) => $.stage.refusals.stage_execution_pending);
      case "stage_execution_conflict": return t(($) => $.stage.refusals.stage_execution_conflict);
      case "stage_rollback_observation_unavailable": return t(($) => $.stage.refusals.stage_rollback_observation_unavailable);
      case "stage_rollback_observation_changed": return t(($) => $.stage.refusals.stage_rollback_observation_changed);
      case "stage_stage_changed": return t(($) => $.stage.refusals.stage_stage_changed);
      case "stage_decision_expired": return t(($) => $.stage.refusals.stage_decision_expired);
      case "stage_signer_changed": return t(($) => $.stage.refusals.stage_signer_changed);
      case "stage_decision_not_found": return t(($) => $.stage.refusals.stage_decision_not_found);
      case "stage_decision_not_revocable": return t(($) => $.stage.refusals.stage_decision_not_revocable);
      case "stage_transition_invalid": return t(($) => $.stage.refusals.stage_transition_invalid);
      case "stage_expiry_exceeds_limit": return t(($) => $.stage.refusals.stage_expiry_exceeds_limit);
      case "stage_incomplete": return t(($) => $.stage.refusals.stage_incomplete);
      case "stage_policy_exit_required": return t(($) => $.stage.refusals.stage_policy_exit_required);
      case "stage_scope_unconfirmed": return t(($) => $.stage.refusals.stage_scope_unconfirmed);
      case "stage_not_reached": return t(($) => $.stage.refusals.stage_not_reached);
      case "stage_code_candidate_missing": return t(($) => $.stage.refusals.stage_code_candidate_missing);
      case "stage_code_review_missing": return t(($) => $.stage.refusals.stage_code_review_missing);
      case "stage_qa_missing": return t(($) => $.stage.refusals.stage_qa_missing);
      case "stage_release_approval_missing": return t(($) => $.stage.refusals.stage_release_approval_missing);
      case "stage_decision_revoked": return t(($) => $.stage.refusals.stage_decision_revoked);
      case "stage_submission_unbound": return t(($) => $.stage.refusals.stage_submission_unbound);
      case "stage_scope_code_unavailable": return t(($) => $.stage.refusals.stage_scope_code_unavailable);
      case "stage_policy_unavailable": return t(($) => $.stage.refusals.stage_policy_unavailable);
      case "stage_policy_denied": return t(($) => $.stage.refusals.stage_policy_denied);
      case "stage_policy_management_denied": return t(($) => $.stage.refusals.stage_policy_management_denied);
      case "stage_policy_project_not_found": return t(($) => $.stage.refusals.stage_policy_project_not_found);
      case "stage_policy_revision_conflict": return t(($) => $.stage.refusals.stage_policy_revision_conflict);
      case "stage_policy_busy": return t(($) => $.stage.refusals.stage_policy_busy);
      case "stage_schema_unavailable": return t(($) => $.stage.refusals.stage_schema_unavailable);
      case "stage_route_unavailable": return t(($) => $.stage.refusals.stage_route_unavailable);
      case "collaboration_busy": return t(($) => $.stage.refusals.collaboration_busy);
      case "idempotency_conflict": return t(($) => $.stage.refusals.idempotency_conflict);
      case "invalid_request": case "invalid_version": case "invalid_request_id": case "invalid_stage_request": case "invalid_stage_policy_request": case "json_required":
        return t(($) => $.stage.refusals.invalid);
      case "request_too_large": return t(($) => $.stage.refusals.request_too_large);
      default: return t(($) => $.stage.refusals.unknown);
    }
  };
  return {
    refusal,
    codeStep: (value: string) => {
      switch (value) {
        case "code_review": return t(($) => $.stage.code.steps.code_review);
        case "qa": return t(($) => $.stage.code.steps.qa);
        case "release": return t(($) => $.stage.code.steps.release);
        case "rollback": return t(($) => $.stage.code.steps.rollback);
        default: return t(($) => $.stage.code.unknown);
      }
    },
    stage: (value: string | null) => {
      switch (value) {
        case "development": return t(($) => $.stage.stages.development);
        case "code_review": return t(($) => $.stage.stages.code_review);
        case "qa": return t(($) => $.stage.stages.qa);
        case "release": return t(($) => $.stage.stages.release);
        case "verification": return t(($) => $.stage.stages.verification);
        default: return t(($) => $.stage.stages.unknown);
      }
    },

  };
}

export type CollaborationStageLabels = ReturnType<typeof useCollaborationStageLabels>;
