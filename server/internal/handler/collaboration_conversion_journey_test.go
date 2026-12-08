package handler

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/middleware"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func conversionJourneyRequest(method, source, issue, actor, key string, body any) *http.Request {
	r := withURLParam(newRequest(method, "/api/issues/"+issue+"/collaboration-conversion", body), "id", issue)
	r.Header.Set("X-Workspace-ID", source)
	r.Header.Set("Idempotency-Key", key)
	return r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: actor, Kind: auth.CredentialJWT}))
}

func TestCollaborationConversionHTTPJourneyPreservesRolesAndProtectedHistory(t *testing.T) {
	var issue string
	// Register before the fixture so this observes its complete teardown.
	t.Cleanup(func() {
		if issue == "" {
			return
		}
		fx := testutil.New(testPool, "", "")
		for _, table := range []string{"issue", "issue_collaboration", "issue_participant", "collaboration_session", "collaboration_event", "collaboration_notification"} {
			column := "issue_id"
			if table == "issue" {
				column = "id"
			}
			if count := fx.Count(t, "SELECT count(*) FROM "+table+" WHERE "+column+"=$1", issue); count != 0 {
				t.Errorf("conversion fixture retained %d %s rows after source cleanup", count, table)
			}
		}
	})
	_, fx, dispatcher, recipient := collaborationCreationHTTPFixture(t)
	h := collaborationFileHandler(t)
	author := fx.User(t, "Original human author", uuid.NewString()+"@example.test")
	fx.Member(t, fx.WorkspaceID, author, "member")
	issue = fx.Issue(t, "Original business task", testutil.Cols{"creator_id": author})
	// This ordinary issue registers its own cleanup after the shared fixture.
	// Capture its ID so collaboration children are removed before that cleanup.
	for _, table := range []string{"issue_collaboration", "issue_participant", "collaboration_session", "collaboration_event", "collaboration_notification"} {
		fx.Cleanup(t, "DELETE FROM "+table+" WHERE issue_id=$1", issue)
	}
	comment := fx.Comment(t, issue, "Old human discussion", testutil.Cols{"author_id": author})
	agent := fx.Agent(t, "Terminal ordinary execution", "", testutil.Cols{"owner_id": author})
	task := fx.Task(t, agent, testutil.Cols{"issue_id": issue, "status": "completed", "completed_at": "2026-12-01T00:00:00Z"})
	url, err := h.Storage.Upload(t.Context(), "old-material.txt", []byte("historical bytes"), "text/plain", "old-material.txt")
	if err != nil {
		t.Fatal(err)
	}
	oldFile := fx.Insert(t, "attachment", testutil.Cols{"workspace_id": fx.WorkspaceID, "issue_id": issue, "comment_id": comment, "uploader_type": "member", "uploader_id": author, "filename": "old-material.txt", "url": url, "content_type": "text/plain", "size_bytes": 16})
	for _, table := range []string{"collaboration_conversion_operation", "collaboration_conversion_preparation", "collaboration_attachment"} {
		fx.Cleanup(t, "DELETE FROM "+table+" WHERE source_workspace_id=$1", fx.WorkspaceID)
	}
	fx.Cleanup(t, `DELETE FROM collaboration_conversion_file WHERE preparation_id IN(SELECT id FROM collaboration_conversion_preparation WHERE source_workspace_id=$1)`, fx.WorkspaceID)
	fx.Cleanup(t, `DELETE FROM collaboration_conversion_object_attempt WHERE preparation_id IN(SELECT id FROM collaboration_conversion_preparation WHERE source_workspace_id=$1)`, fx.WorkspaceID)
	call := func(handler http.HandlerFunc, method, key string, body any, params ...string) *testutil.Response {
		return testutil.Call(t, handler, withURLParams(conversionJourneyRequest(method, fx.WorkspaceID, issue, dispatcher, key, body), params...))
	}
	options := call(h.GetCollaborationConversionOptions, "GET", "", nil).Want(200).Map()
	var prepared service.ConversionReceipt
	call(h.CreateCollaborationConversionPreparation, "POST", uuid.NewString(), map[string]any{"expected_issue_revision": options["expected_issue_revision"], "snapshot_token": options["snapshot_token"]}).Want(201).JSON(&prepared)
	call(h.AdvanceCollaborationConversionPreparation, "POST", uuid.NewString(), map[string]string{"expected_preparation_revision": prepared.PreparationRevision}, "preparationId", uuidToString(*prepared.PreparationID)).Want(200).JSON(&prepared)
	progress := call(h.GetCollaborationConversionPreparation, "GET", "", nil, "preparationId", uuidToString(*prepared.PreparationID)).Want(200).Map()
	input := map[string]any{"protocol_version": 1, "mode": "convert", "expected_issue_revision": options["expected_issue_revision"], "preparation_id": uuidToString(*prepared.PreparationID), "expected_preparation_revision": prepared.PreparationRevision, "confirmed_snapshot_token": progress["confirmed_snapshot_token"], "share_scope": "whole_task", "sharing_confirmed": true, "handler_user_id": recipient}
	key := uuid.NewString()
	converted := call(h.CommitCollaborationConversion, "POST", key, input).Want(200).Map()
	replay := call(h.CommitCollaborationConversion, "POST", key, input).Want(200).Map()
	a, _ := json.Marshal(converted)
	b, _ := json.Marshal(replay)
	if string(a) != string(b) {
		t.Fatal("HTTP replay changed original receipt")
	}
	detail := func(as string) map[string]any {
		r := withURLParam(newRequest("GET", "/api/collaboration/issues/"+issue, nil), "id", issue)
		r = r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: as, Kind: auth.CredentialJWT}))
		return testutil.Call(t, h.GetCollaborationIssue, r).Want(200).Map()
	}
	for _, as := range []string{author, dispatcher, recipient} {
		out := detail(as)
		creator := out["creator"].(map[string]any)
		if creator["user_id"] != dispatcher {
			t.Fatalf("wrong initiator %v", creator)
		}
		caps := out["capabilities"].(map[string]any)
		if caps["complete"] != (as == dispatcher) {
			t.Fatalf("double acceptance authority as=%s caps=%v", as, caps)
		}
	}
	history := testutil.Call(t, h.GetCollaborationComment, collaborationContentRequest("GET", issue, comment, recipient, "", nil)).Want(200).Map()
	if history["content"] != "Old human discussion" || history["author"].(map[string]any)["user_id"] != author {
		t.Fatalf("lost historical attribution %v", history)
	}
	var target string
	fx.QueryRow(t, `SELECT target_attachment_id::text FROM collaboration_conversion_file WHERE source_attachment_id=$1`, oldFile).Scan(&target)
	fx.Cleanup(t, `DELETE FROM collaboration_attachment_reference WHERE attachment_id=$1`, target)
	bytes := testutil.Call(t, h.GetCollaborationAttachmentContent, collaborationFileRequest("GET", issue, "", target, recipient, nil)).Want(200).Text()
	if bytes != "historical bytes" {
		t.Fatal("file bytes changed")
	}
	legacy := func(method, param, id, as string, body any) *http.Request {
		r := withURLParam(newRequest(method, "/api/issues/"+issue, body), param, id)
		r.Header.Set("X-Workspace-ID", fx.WorkspaceID)
		return r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: as, Kind: auth.CredentialJWT}))
	}
	testutil.Call(t, h.UpdateIssue, legacy("PUT", "id", issue, dispatcher, map[string]string{"status": "done"})).Want(409)
	testutil.Call(t, h.CreateComment, legacy("POST", "id", issue, dispatcher, map[string]string{"content": "legacy write"})).Want(409)
	testutil.Call(t, h.UpdateComment, legacy("PUT", "commentId", comment, author, map[string]string{"content": "legacy edit"})).Want(409)
	testutil.Call(t, h.RerunIssue, legacy("POST", "id", issue, dispatcher, nil)).Want(409)
	fx.Insert(t, "task_message", testutil.Cols{"task_id": task, "seq": 1, "type": "text", "content": "PRIVATE-RUN-LOG"})
	logs := middleware.RequireWorkspaceMember(h.Queries)(http.HandlerFunc(h.ListTaskMessagesByUser)).ServeHTTP
	for _, reader := range []struct {
		id     string
		status int
	}{{author, 200}, {recipient, 404}} {
		req := testutil.WithHeaders(testutil.JSONRequest("GET", "/api/tasks/"+task+"/messages", nil), "X-User-ID", reader.id, "X-Workspace-ID", fx.WorkspaceID)
		req = withURLParam(req, "taskId", task)
		req = req.WithContext(auth.WithAuthenticatedPrincipal(req.Context(), auth.AuthenticatedPrincipal{UserID: reader.id, Kind: auth.CredentialJWT}))
		testutil.Call(t, logs, req).Want(reader.status)
	}
	testutil.Call(t, h.GetPersonalWorkIssue, deliveryHTTPRequest("GET", issue, "/my-work-issue", author, "", nil)).Want(404)
	testutil.Call(t, h.DownloadAttachment, legacy("GET", "id", oldFile, recipient, nil)).Want(404)
	fx.Exec(t, `UPDATE issue_participant SET revoked_at=now(),epoch=epoch+1 WHERE issue_id=$1 AND user_id=$2`, issue, recipient)
	testutil.Call(t, h.GetCollaborationAttachmentContent, collaborationFileRequest("GET", issue, "", target, recipient, nil)).Want(404)
	if fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND creator_id=$2`, issue, author) != 1 || fx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE issue_id=$1 AND recipient_user_id=$2`, issue, recipient) != 1 {
		t.Fatal("changed identity or duplicate assignment")
	}
}

func TestCollaborationConversionReceiptSurvivesSourceWorkspaceDeletion(t *testing.T) {
	_, fx, dispatcher, _ := collaborationCreationHTTPFixture(t)
	h := collaborationFileHandler(t)
	issue := fx.Issue(t, "Unsubmitted conversion before workspace deletion")
	url, err := h.Storage.Upload(t.Context(), "prepared-before-delete.txt", []byte("private bytes"), "text/plain", "prepared-before-delete.txt")
	if err != nil {
		t.Fatal(err)
	}
	oldFile := fx.Insert(t, "attachment", testutil.Cols{"workspace_id": fx.WorkspaceID, "issue_id": issue, "uploader_type": "member", "uploader_id": dispatcher, "filename": "prepared-before-delete.txt", "url": url, "content_type": "text/plain", "size_bytes": 13})
	for _, table := range []string{"collaboration_conversion_operation", "collaboration_conversion_preparation", "collaboration_attachment"} {
		fx.Cleanup(t, "DELETE FROM "+table+" WHERE source_workspace_id=$1", fx.WorkspaceID)
	}
	fx.Cleanup(t, `DELETE FROM collaboration_conversion_file WHERE preparation_id IN (SELECT id FROM collaboration_conversion_preparation WHERE source_workspace_id=$1)`, fx.WorkspaceID)
	fx.Cleanup(t, `DELETE FROM collaboration_conversion_object_attempt WHERE preparation_id IN (SELECT id FROM collaboration_conversion_preparation WHERE source_workspace_id=$1)`, fx.WorkspaceID)
	request := func(method, key string, body any, params ...string) *http.Request {
		return withURLParams(conversionJourneyRequest(method, fx.WorkspaceID, issue, dispatcher, key, body), params...)
	}
	options := testutil.Call(t, h.GetCollaborationConversionOptions, request("GET", "", nil)).Want(200).Map()
	key := uuid.NewString()
	var prepared service.ConversionReceipt
	testutil.Call(t, h.CreateCollaborationConversionPreparation, request("POST", key, map[string]any{"expected_issue_revision": options["expected_issue_revision"], "snapshot_token": options["snapshot_token"]})).Want(201).JSON(&prepared)
	var advanced service.ConversionReceipt
	testutil.Call(t, h.AdvanceCollaborationConversionPreparation, request("POST", uuid.NewString(), map[string]string{"expected_preparation_revision": prepared.PreparationRevision}, "preparationId", uuidToString(*prepared.PreparationID))).Want(200).JSON(&advanced)
	var storageKey string
	fx.QueryRow(t, `SELECT storage_key FROM collaboration_conversion_file WHERE preparation_id=$1 AND source_attachment_id=$2`, *prepared.PreparationID, oldFile).Scan(&storageKey)
	reader, err := h.Storage.GetReader(t.Context(), storageKey)
	if err != nil {
		t.Fatal("prepared private bytes missing before deletion", err)
	}
	if err = reader.Close(); err != nil {
		t.Fatal(err)
	}
	deletion := testutil.JSONRequest("DELETE", "/api/workspaces/"+fx.WorkspaceID, nil)
	deletion.Header.Set("X-Workspace-ID", fx.WorkspaceID)
	deletion.Header.Set("X-User-ID", dispatcher)
	deletion = withURLParam(deletion, "id", fx.WorkspaceID)
	deletion = deletion.WithContext(auth.WithAuthenticatedPrincipal(deletion.Context(), auth.AuthenticatedPrincipal{UserID: dispatcher, Kind: auth.CredentialJWT}))
	testutil.Call(t, h.DeleteWorkspace, deletion).Want(204)
	var recovered service.ConversionReceipt
	testutil.Call(t, h.GetCollaborationConversionResult, request("GET", "", nil, "requestId", key)).Want(200).JSON(&recovered)
	originalJSON, _ := json.Marshal(prepared)
	recoveredJSON, _ := json.Marshal(recovered)
	if string(originalJSON) != string(recoveredJSON) {
		t.Fatal("source deletion changed the original preparation receipt")
	}
	testutil.Call(t, h.GetCollaborationConversionPreparation, request("GET", "", nil, "preparationId", uuidToString(*prepared.PreparationID))).Want(404)
	testutil.Call(t, h.GetCollaborationConversionPreparationContent, request("GET", "", nil, "preparationId", uuidToString(*prepared.PreparationID), "sourceAttachmentId", oldFile)).Want(404)
	if fx.Count(t, `SELECT count(*) FROM workspace WHERE id=$1`, fx.WorkspaceID) != 0 || fx.Count(t, `SELECT count(*) FROM collaboration_conversion_preparation WHERE id=$1`, *prepared.PreparationID) != 1 {
		t.Fatal("source deletion did not preserve preparation recovery ownership")
	}
	fx.Exec(t, `UPDATE collaboration_conversion_preparation SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1`, *prepared.PreparationID)
	if err := h.conversionService().CleanupConversionPreparation(t.Context()); err != nil {
		t.Fatal("deleted-source cleanup failed", err)
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_conversion_file WHERE preparation_id=$1 AND state='cleaned'`, *prepared.PreparationID) != 1 {
		t.Fatal("deleted source orphaned its private preparation bytes")
	}
	if reader, err := h.Storage.GetReader(t.Context(), storageKey); err == nil {
		_ = reader.Close()
		t.Fatal("cleaned private bytes are still present")
	}
}
