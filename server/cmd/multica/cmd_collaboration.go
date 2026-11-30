package main

import (
	"errors"

	"github.com/multica-ai/multica/server/internal/cli"
	"github.com/spf13/cobra"
)

func guardCollaborationCommand(cmd *cobra.Command, args []string) error {
	_, err := cli.ReadCollaborationContext()
	return err
}

func runCollaborationCLI(cmd *cobra.Command, args []string, operation string) (bool, error) {
	if !cli.HasCollaborationContext() {
		return false, nil
	}
	return true, errors.New("collaboration_ai_removed: shared AI execution has been removed")
}
