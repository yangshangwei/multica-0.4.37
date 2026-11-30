package service

import (
	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func stageRuntimeReport(subject protocol.CollaborationTestSubject, identity protocol.CollaborationRunIdentity) protocol.CollaborationTestReportRequest {
	return protocol.CollaborationTestReportRequest{Version: 1, Identity: identity, RequestID: uuid.NewString(), Report: protocol.CollaborationTestReport{Subject: subject, SuiteID: "synthetic regression", Cases: []protocol.CollaborationTestCase{{ID: "callback", Outcome: "failed", LogIndex: 0}}, Logs: []protocol.CollaborationTestLog{{Kind: "inline", Body: "actual synthetic failure"}}}}
}
