package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/spf13/cobra"
)

func newIssueLifecycleHandoffTestCmd() *cobra.Command {
	c := &cobra.Command{Use: "lifecycle-handoff"}
	c.Flags().String("file", "", "")
	c.Flags().Bool("stdin", false, "")
	c.Flags().String("output", "json", "")
	return c
}

func lifecycleHandoffTestServer(t *testing.T, handler http.HandlerFunc) (*httptest.Server, *[]string) {
	t.Helper()
	var paths []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		paths = append(paths, r.Method+" "+r.URL.Path)
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/api/issues/"+testIssueUUID:
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id":         testIssueUUID,
				"identifier": "MUL-1",
				"title":      "test issue",
			})
		case r.Method == http.MethodPost && r.URL.Path == "/api/issues/"+testIssueUUID+"/lifecycle-handoffs":
			handler(w, r)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	t.Setenv("MULTICA_SERVER_URL", srv.URL)
	t.Setenv("MULTICA_WORKSPACE_ID", "ws-1")
	t.Setenv("MULTICA_TOKEN", "test-token")
	return srv, &paths
}

func TestRunIssueLifecycleHandoff_FromFileJSON(t *testing.T) {
	var gotBody map[string]any
	_, paths := lifecycleHandoffTestServer(t, func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &gotBody)
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"kind":             "rollout",
			"decision":         "continue",
			"source_issue_id":  testIssueUUID,
			"audit_comment_id": "22222222-2222-2222-2222-222222222222",
		})
	})

	payloadPath := filepath.Join(t.TempDir(), "handoff.json")
	if err := os.WriteFile(payloadPath, []byte(`{"kind":"rollout","rollout":{"approved_digest":"sha256:abc","artifact_digest":"sha256:abc"}}`), 0600); err != nil {
		t.Fatal(err)
	}

	cmd := newIssueLifecycleHandoffTestCmd()
	_ = cmd.Flags().Set("file", payloadPath)
	_ = cmd.Flags().Set("output", "json")

	out, err := captureStdout(t, func() error {
		return runIssueLifecycleHandoff(cmd, []string{testIssueUUID})
	})
	if err != nil {
		t.Fatalf("runIssueLifecycleHandoff returned error: %v", err)
	}
	if gotBody["kind"] != "rollout" {
		t.Fatalf("sent kind = %v, want rollout", gotBody["kind"])
	}
	if !strings.Contains(out, `"decision": "continue"`) {
		t.Fatalf("stdout missing decision: %s", out)
	}
	if len(*paths) == 0 || (*paths)[len(*paths)-1] != "POST /api/issues/"+testIssueUUID+"/lifecycle-handoffs" {
		t.Fatalf("unexpected request paths: %v", *paths)
	}
}

func TestRunIssueLifecycleHandoff_FromStdinTable(t *testing.T) {
	_, _ = lifecycleHandoffTestServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"kind":             "governance",
			"decision":         "pass",
			"source_issue_id":  testIssueUUID,
			"audit_comment_id": "22222222-2222-2222-2222-222222222222",
		})
	})

	cmd := newIssueLifecycleHandoffTestCmd()
	_ = cmd.Flags().Set("stdin", "true")
	_ = cmd.Flags().Set("output", "table")
	cmd.SetIn(strings.NewReader(`{"kind":"governance","governance":{"capability":"supply-chain","signals":[]}}`))

	out, err := captureStdout(t, func() error {
		return runIssueLifecycleHandoff(cmd, []string{testIssueUUID})
	})
	if err != nil {
		t.Fatalf("runIssueLifecycleHandoff returned error: %v", err)
	}
	if !strings.Contains(out, "governance") || !strings.Contains(out, "pass") {
		t.Fatalf("table output missing fields: %s", out)
	}
}

func TestRunIssueLifecycleHandoff_ValidationErrors(t *testing.T) {
	cases := []struct {
		name    string
		setup   func(t *testing.T, cmd *cobra.Command)
		wantErr string
	}{
		{
			name:    "neither file nor stdin",
			setup:   func(t *testing.T, cmd *cobra.Command) {},
			wantErr: "one of --file or --stdin is required",
		},
		{
			name: "both file and stdin",
			setup: func(t *testing.T, cmd *cobra.Command) {
				_ = cmd.Flags().Set("file", "/tmp/a.json")
				_ = cmd.Flags().Set("stdin", "true")
			},
			wantErr: "mutually exclusive",
		},
		{
			name: "empty stdin",
			setup: func(t *testing.T, cmd *cobra.Command) {
				_ = cmd.Flags().Set("stdin", "true")
				cmd.SetIn(strings.NewReader("   "))
			},
			wantErr: "payload is empty",
		},
		{
			name: "non-object JSON",
			setup: func(t *testing.T, cmd *cobra.Command) {
				_ = cmd.Flags().Set("stdin", "true")
				cmd.SetIn(strings.NewReader(`["not","an","object"]`))
			},
			wantErr: "valid JSON object",
		},
		{
			name: "invalid output format",
			setup: func(t *testing.T, cmd *cobra.Command) {
				_ = cmd.Flags().Set("output", "yaml")
			},
			wantErr: "--output must be json or table",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			cmd := newIssueLifecycleHandoffTestCmd()
			tc.setup(t, cmd)
			err := runIssueLifecycleHandoff(cmd, []string{testIssueUUID})
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("err = %v, want substring %q", err, tc.wantErr)
			}
		})
	}
}

func TestRunIssueLifecycleHandoff_PropagatesServerError(t *testing.T) {
	_, _ = lifecycleHandoffTestServer(t, func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, `{"error":"incident-learning requires prevention task evidence"}`, http.StatusBadRequest)
	})

	cmd := newIssueLifecycleHandoffTestCmd()
	_ = cmd.Flags().Set("stdin", "true")
	cmd.SetIn(strings.NewReader(`{"kind":"incident-learning"}`))

	err := runIssueLifecycleHandoff(cmd, []string{testIssueUUID})
	if err == nil || !strings.Contains(err.Error(), "submit lifecycle handoff") {
		t.Fatalf("err = %v, want server error propagation", err)
	}
}
