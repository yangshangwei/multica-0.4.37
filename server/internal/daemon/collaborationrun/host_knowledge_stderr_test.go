package collaborationrun

import (
	"bufio"
	"fmt"
	"os"
	"strings"
)

// The compiled test binary is the fixture executable. This branch runs before
// TestMain, only in its child process; it never resolves an installed CLI.
func init() {
	mode := os.Getenv("COLLAB_KNOWLEDGE_STDERR_FIXTURE")
	if mode == "" {
		return
	}
	input, err := bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil {
		os.Exit(41)
	}
	if err := os.WriteFile(os.Getenv("COLLAB_KNOWLEDGE_STDERR_INPUT"), []byte(input), 0o600); err != nil {
		os.Exit(42)
	}
	_, _ = fmt.Fprintln(os.Stderr, "stderr-head-not-retained", strings.Repeat("x", 4096), input, "stderr-tail-retained")
	_, _ = fmt.Fprintln(os.Stdout, `{"type":"system","session_id":"`+hostFixtureSession+`"}`)
	if mode == "provider_failure" {
		_, _ = fmt.Fprintln(os.Stdout, `{"type":"result","is_error":true,"result":"provider rejected the turn"}`)
		os.Exit(1)
	}
	_, _ = fmt.Fprintln(os.Stdout, `{"type":"result","is_error":false,"session_id":"`+hostFixtureSession+`","result":"finished collaboration turn"}`)
	os.Exit(0)
}
