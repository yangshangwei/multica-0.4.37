package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/spf13/cobra"

	"github.com/multica-ai/multica/server/internal/cli"
)

var issueLifecycleHandoffCmd = &cobra.Command{
	Use:   "lifecycle-handoff <issue-id>",
	Short: "Submit a structured lifecycle handoff (rca, incident-learning, rollout, agent-evaluation, governance)",
	Long: `Submit a structured lifecycle handoff to POST /api/issues/{id}/lifecycle-handoffs.

Pass the JSON payload via --file <path> or --stdin (mutually exclusive).
Requires Contributor autonomy or above; Observer and read-only restricted roles
should post structured evidence in a comment for a coordinator or human to submit.`,
	Args: exactArgs(1),
	RunE: runIssueLifecycleHandoff,
}

func init() {
	issueLifecycleHandoffCmd.Flags().String("file", "", "Path to JSON file containing the lifecycle handoff payload")
	issueLifecycleHandoffCmd.Flags().Bool("stdin", false, "Read the JSON payload from stdin")
	issueLifecycleHandoffCmd.Flags().String("output", "json", "Output format: json or table")

	issueCmd.AddCommand(issueLifecycleHandoffCmd)
}

func runIssueLifecycleHandoff(cmd *cobra.Command, args []string) error {
	filePath, _ := cmd.Flags().GetString("file")
	fromStdin, _ := cmd.Flags().GetBool("stdin")
	output, _ := cmd.Flags().GetString("output")

	if output != "json" && output != "table" {
		return fmt.Errorf("--output must be json or table")
	}
	if filePath != "" && fromStdin {
		return fmt.Errorf("--file and --stdin are mutually exclusive")
	}
	if filePath == "" && !fromStdin {
		return fmt.Errorf("one of --file or --stdin is required")
	}

	var raw []byte
	var err error
	if fromStdin {
		raw, err = io.ReadAll(cmd.InOrStdin())
		if err != nil {
			return fmt.Errorf("read stdin: %w", err)
		}
	} else {
		raw, err = os.ReadFile(filePath)
		if err != nil {
			return fmt.Errorf("read payload file: %w", err)
		}
	}
	if strings.TrimSpace(string(raw)) == "" {
		return fmt.Errorf("lifecycle handoff payload is empty")
	}

	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil || payload == nil {
		if err != nil {
			return fmt.Errorf("payload must be a valid JSON object: %w", err)
		}
		return fmt.Errorf("payload must be a JSON object")
	}

	client, err := newAPIClient(cmd)
	if err != nil {
		return err
	}
	ctx, cancel := cli.APIContext(context.Background())
	defer cancel()

	issueRef, err := resolveIssueRef(ctx, client, args[0])
	if err != nil {
		return fmt.Errorf("resolve issue: %w", err)
	}

	var result map[string]any
	path := "/api/issues/" + issueRef.ID + "/lifecycle-handoffs"
	if err := client.PostJSON(ctx, path, payload, &result); err != nil {
		return fmt.Errorf("submit lifecycle handoff: %w", err)
	}

	if output == "json" {
		return cli.PrintJSON(os.Stdout, result)
	}
	printLifecycleHandoffTable(result)
	return nil
}

func printLifecycleHandoffTable(result map[string]any) {
	headers := []string{"FIELD", "VALUE"}
	fields := []struct {
		label string
		key   string
	}{
		{"kind", "kind"},
		{"decision", "decision"},
		{"source_issue_id", "source_issue_id"},
		{"follow_up_issue_id", "follow_up_issue_id"},
		{"follow_up_created", "follow_up_created"},
		{"follow_up_reused", "follow_up_reused"},
		{"queued_task_id", "queued_task_id"},
		{"audit_comment_id", "audit_comment_id"},
	}
	rows := make([][]string, 0, len(fields))
	for _, f := range fields {
		if v, ok := result[f.key]; ok && v != nil && fmt.Sprint(v) != "" {
			rows = append(rows, []string{f.label, formatMetadataValue(v)})
		}
	}
	cli.PrintTable(os.Stdout, headers, rows)
}
