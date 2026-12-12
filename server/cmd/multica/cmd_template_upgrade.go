package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/spf13/cobra"

	"github.com/multica-ai/multica/server/internal/cli"
	"github.com/multica-ai/multica/server/internal/iteration"
)

const templateUpgradePath = "/api/template-upgrades"

func init() {
	rootCmd.AddCommand(newTemplateUpgradeCommand())
}

func newTemplateUpgradeCommand() *cobra.Command {
	command := &cobra.Command{Use: "template", GroupID: groupCore, Short: "Review and update built-in templates as a workspace owner or admin"}
	check := &cobra.Command{Use: "check", Short: "Compare saved instructions and skills with the built-in versions", Args: cobra.NoArgs, RunE: runTemplateUpgrade}
	check.Flags().Bool("diff", false, "Show changed instructions, descriptions and supporting files")
	apply := &cobra.Command{Use: "apply <plan.json>", Short: "Apply up to 50 reviewed changes together", Args: exactArgs(1), RunE: runTemplateUpgrade,
		Long: `Use "multica template check --output json" to inspect current and latest content.
Choose each target explicitly. Copy its kind, id and revision into a changes array.
Use upgrade for unchanged copies or merge with the complete reviewed content.
For a skill, omitted description and files keep their saved values. Inspect its
bindings before confirming. A shared skill change affects every bound agent.
If the result is uncertain, check history and current revisions before retrying.`,
		Example: `  {"changes":[{"kind":"agent","id":"<id>","revision":"<revision>","action":"upgrade"},
              {"kind":"skill","id":"<id>","revision":"<revision>","action":"merge","merged":{"content":"<reviewed text>"}}]}
  multica template apply plan.json --confirm`}
	history := &cobra.Command{Use: "history", Short: "List the most recent 100 template changes", Args: cobra.NoArgs, RunE: runTemplateUpgrade}
	rollback := &cobra.Command{Use: "rollback <history-id>", Short: "Restore the saved content from before a change", Args: exactArgs(1), RunE: runTemplateUpgrade}
	rollback.Flags().String("revision", "", "Current target revision from template check (required)")
	for _, sub := range []*cobra.Command{apply, rollback} {
		sub.Flags().Bool("confirm", false, "Confirm the reviewed changes including any shared skills")
	}
	for _, sub := range []*cobra.Command{check, apply, history, rollback} {
		sub.Flags().String("output", "table", "Output format (table or json)")
		command.AddCommand(sub)
	}
	return command
}

type templateFile struct {
	Path    string `json:"path"`
	Content string `json:"content"`
}
type templateContent struct {
	Content     string          `json:"content"`
	Description *string         `json:"description,omitempty"`
	Files       *[]templateFile `json:"files,omitempty"`
}
type templateChange struct {
	Kind      string           `json:"kind"`
	ID        string           `json:"id"`
	Revision  string           `json:"revision"`
	Action    string           `json:"action"`
	Merged    *templateContent `json:"merged,omitempty"`
	HistoryID string           `json:"history_id,omitempty"`
}
type templateHistory struct {
	ActorID   string `json:"actor_id"`
	Key       string `json:"key"`
	ID        string `json:"id"`
	Kind      string `json:"kind"`
	TargetID  string `json:"target_id"`
	Action    string `json:"action"`
	CreatedAt string `json:"created_at"`
	Revision  string `json:"revision"`
}

func readTemplatePlan(path string) ([]templateChange, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	const maxPlanSize = 8 << 20
	data, err := io.ReadAll(io.LimitReader(f, maxPlanSize+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxPlanSize {
		return nil, errors.New("template plan exceeds 8 MiB")
	}
	var plan struct {
		Changes []templateChange `json:"changes"`
	}
	d := json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields()
	if !utf8.Valid(data) || iteration.ValidateObjectJSON(data) != nil || d.Decode(&plan) != nil || len(plan.Changes) == 0 || len(plan.Changes) > 50 {
		return nil, errors.New("expected one UTF-8 JSON object with 1 to 50 changes (see template apply --help)")
	}
	seen := make(map[string]bool)
	for i, c := range plan.Changes {
		validAction := c.Action == "upgrade" && c.Merged == nil && c.HistoryID == "" ||
			c.Action == "merge" && c.Merged != nil && strings.TrimSpace(c.Merged.Content) != "" && c.HistoryID == "" ||
			c.Action == "rollback" && c.Merged == nil && reportSnapshotUUID(c.HistoryID)
		if c.Merged != nil && c.Kind != "skill" && (c.Merged.Description != nil || c.Merged.Files != nil) {
			return nil, fmt.Errorf("change %d: only a skill can include description or files", i+1)
		}
		if !validAction || (c.Kind != "agent" && c.Kind != "squad" && c.Kind != "skill") || !reportSnapshotUUID(c.ID) || strings.TrimSpace(c.Revision) == "" || seen[c.ID] {
			return nil, fmt.Errorf("change %d has an invalid action, revision or duplicate/invalid target", i+1)
		}
		seen[c.ID] = true
	}
	return plan.Changes, nil
}

func parseTemplateHistory(raw json.RawMessage, changes []templateChange) ([]templateHistory, error) {
	var result struct {
		History []templateHistory `json:"history"`
	}
	invalid := errors.New("invalid template history response")
	if err := json.Unmarshal(raw, &result); err != nil || result.History == nil {
		return nil, invalid
	}
	expected := make(map[string]string, len(changes))
	for _, change := range changes {
		expected[change.Kind+"/"+change.ID] = change.Action
	}
	for _, row := range result.History {
		if !reportSnapshotUUID(row.ID) || !reportSnapshotUUID(row.TargetID) || row.Revision == "" || row.CreatedAt == "" || row.Action == "" || (row.Kind != "agent" && row.Kind != "skill" && row.Kind != "squad") {
			return nil, invalid
		}
		if len(changes) > 0 {
			target := row.Kind + "/" + row.TargetID
			if expected[target] != row.Action {
				return nil, invalid
			}
			delete(expected, target)
		}
	}
	if len(expected) > 0 {
		return nil, invalid
	}
	return result.History, nil
}

func runTemplateUpgrade(cmd *cobra.Command, args []string) error {
	name := cmd.Name()
	if err := requireHumanLocalCommand(cmd.CommandPath()); err != nil {
		return err
	}
	output, _ := cmd.Flags().GetString("output")
	if output != "json" && output != "table" {
		return errors.New("--output must be table or json")
	}
	if name == "apply" || name == "rollback" {
		if confirm, _ := cmd.Flags().GetBool("confirm"); !confirm {
			return errors.New("review the changes and shared skill bindings, then pass --confirm")
		}
	}
	revision, _ := cmd.Flags().GetString("revision")
	if name == "rollback" && (!reportSnapshotUUID(args[0]) || strings.TrimSpace(revision) == "") {
		return errors.New("rollback requires a history UUID and --revision from template check")
	}
	client, err := newAPIClient(cmd)
	if err != nil {
		return err
	}
	if err = budgetHumanCredential(client, cmd.CommandPath()); err != nil {
		return err
	}
	if !reportSnapshotUUID(client.WorkspaceID) {
		return errors.New("a workspace UUID is required (--workspace-id)")
	}
	ctx, cancel := cli.APIContext(cmd.Context())
	defer cancel()
	var raw json.RawMessage
	if name == "check" {
		if err = client.GetJSON(ctx, templateUpgradePath, &raw); err != nil {
			return err
		}
		diff, _ := cmd.Flags().GetBool("diff")
		return printTemplateCheck(cmd.OutOrStdout(), raw, output == "json", diff)
	}
	var changes []templateChange
	var history []templateHistory
	switch name {
	case "history", "rollback":
		if err = client.GetJSON(ctx, templateUpgradePath+"/history", &raw); err != nil {
			return err
		}
		history, err = parseTemplateHistory(raw, nil)
		if err != nil {
			return err
		}
		if name == "rollback" {
			for _, row := range history {
				if row.ID == args[0] {
					changes = append(changes, templateChange{Kind: row.Kind, ID: row.TargetID, Revision: revision, Action: "rollback", HistoryID: row.ID})
				}
			}
			if len(changes) != 1 {
				return errors.New("expected a unique matching change in recent template history")
			}
		}
	case "apply":
		changes, err = readTemplatePlan(args[0])
		if err != nil {
			return err
		}
	default:
		return errors.New("unknown template action")
	}
	if len(changes) > 0 {
		if err = client.PostJSON(ctx, templateUpgradePath, map[string]any{"confirmed": true, "changes": changes}, &raw); err != nil {
			return fmt.Errorf("check template history and revisions before retrying: %w", err)
		}
		history, err = parseTemplateHistory(raw, changes)
		if err != nil {
			return errors.New("incomplete template receipt, check template history before retrying")
		}
	}
	if output == "json" {
		return cli.PrintJSON(cmd.OutOrStdout(), raw)
	}
	var rows [][]string
	for _, row := range history {
		rows = append(rows, []string{row.ID, row.Kind, row.Key, row.TargetID, row.Action, row.ActorID, row.CreatedAt, row.Revision})
	}
	cli.PrintTable(cmd.OutOrStdout(), []string{"HISTORY ID", "KIND", "KEY", "TARGET ID", "ACTION", "ACTOR ID", "CREATED", "REVISION"}, rows)
	return nil
}

func templateVersion(v int) string {
	if v <= 0 {
		return "unknown"
	}
	return fmt.Sprintf("v%d", v)
}

func printTemplateCheck(out io.Writer, raw json.RawMessage, asJSON, diff bool) error {
	var result struct {
		Items []struct {
			Kind, ID, Name, Key, State, Revision, Capability string
			Autonomy                                         string `json:"autonomy_level"`
			Origin                                           int    `json:"origin_version"`
			Content                                          int    `json:"content_version"`
			LatestVersion                                    int    `json:"latest_version"`
			Current, Latest                                  *templateContent
			Warnings                                         []string
			Bindings                                         []struct {
				ID, Key string
				Enabled bool
			}
		}
	}
	if err := json.Unmarshal(raw, &result); err != nil || result.Items == nil {
		return errors.New("invalid template check response")
	}
	for _, item := range result.Items {
		if item.Current == nil || item.Latest == nil || item.ID == "" || item.Revision == "" || item.State == "" {
			return errors.New("incomplete template check response")
		}
	}
	if asJSON {
		return cli.PrintJSON(out, raw)
	}
	if len(result.Items) == 0 {
		fmt.Fprintln(out, "No built-in template copies found.")
	}
	for _, item := range result.Items {
		fmt.Fprintf(out, "%s %s %q (%s)  %s\n  origin %s  content %s  latest %s  revision %s\n", item.Kind, item.ID, item.Name, item.Key, item.State, templateVersion(item.Origin), templateVersion(item.Content), templateVersion(item.LatestVersion), item.Revision)
		if item.Autonomy != "" {
			fmt.Fprintf(out, "  autonomy %s\n", item.Autonomy)
		}
		if item.Capability != "" {
			fmt.Fprintf(out, "  capability %s\n", item.Capability)
		}
		for _, b := range item.Bindings {
			fmt.Fprintf(out, "  binding %s %q enabled=%t\n", b.ID, b.Key, b.Enabled)
		}
		for _, warning := range item.Warnings {
			fmt.Fprintf(out, "  warning %q\n", warning)
		}
		if diff {
			printTemplateDiff(out, *item.Current, *item.Latest)
		}
	}
	return nil
}

// Keep each changed section in one hunk. Common outer lines are omitted so
// long instructions and supporting files need no quadratic diff allocation.
func printTemplateDiff(out io.Writer, current, latest templateContent) {
	sections := func(body templateContent) map[string]string {
		parts := map[string]string{"content": body.Content}
		if body.Description != nil {
			parts["description"] = *body.Description
		}
		if body.Files != nil {
			for _, f := range *body.Files {
				parts["files/"+f.Path] = f.Content
			}
		}
		return parts
	}
	before, after := sections(current), sections(latest)
	var names []string
	for name := range before {
		names = append(names, name)
	}
	for name := range after {
		if _, ok := before[name]; !ok {
			names = append(names, name)
		}
	}
	slices.Sort(names)
	for _, name := range names {
		old, had := before[name]
		next, has := after[name]
		if had == has && old == next {
			continue
		}
		a, b := strings.SplitAfter(old, "\n"), strings.SplitAfter(next, "\n")
		start := 1
		for len(a) > 0 && len(b) > 0 && a[0] == b[0] {
			start++
			a, b = a[1:], b[1:]
		}
		for len(a) > 0 && len(b) > 0 && a[len(a)-1] == b[len(b)-1] {
			a, b = a[:len(a)-1], b[:len(b)-1]
		}
		fmt.Fprintf(out, "--- current/%q (present=%t)\n+++ latest/%q (present=%t)\n@@ line %d @@\n", name, had, name, has, start)
		for i, lines := range [][]string{a, b} {
			for _, line := range lines {
				if line == "" {
					continue
				}
				text := strconv.Quote(strings.TrimSuffix(line, "\n"))
				fmt.Fprintf(out, "%c%s\n", "-+"[i], text[1:len(text)-1])
				if !strings.HasSuffix(line, "\n") {
					fmt.Fprintln(out, "\\ No newline at end of file")
				}
			}
		}
	}
}
