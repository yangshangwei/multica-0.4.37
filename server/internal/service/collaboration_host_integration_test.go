package service

import (
	"testing"
)

func hostExecutionView(t *testing.T, f *managedCollaborationFixture, version int) (CollaborationExecutionView, error) {
	t.Helper()
	ctx := WithCollaborationExecutionViewVersion(f.ctx, version)
	access, err := f.svc.ResolveIssueAccess(ctx, f.svc.Queries, f.issue.Issue.ID)
	if err != nil {
		return CollaborationExecutionView{}, err
	}
	return f.svc.ExecutionView(ctx, access)
}
