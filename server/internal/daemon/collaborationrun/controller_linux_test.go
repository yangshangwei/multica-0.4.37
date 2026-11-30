//go:build linux

package collaborationrun

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/pkg/protocol"
	"golang.org/x/sys/unix"
)

func testController(t *testing.T, args ...string) *NamespaceController {
	t.Helper()
	bin, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	// The only provider executable used by this test is this fresh fixture copy.
	raw, err := os.ReadFile(bin)
	if err != nil {
		t.Fatal(err)
	}
	fake := filepath.Join(t.TempDir(), "fake-agent")
	if err := os.WriteFile(fake, raw, 0700); err != nil {
		t.Fatal(err)
	}
	c := &NamespaceController{Executable: fake, HelperExecutable: bin, Directory: filepath.Join(t.TempDir(), "sandboxes"), Arguments: append([]string{"--collaboration-test-agent"}, args...)}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := c.Probe(ctx); err != nil {
		if os.Getenv("MULTICA_REQUIRE_COLLAB_NAMESPACE") == "1" {
			t.Fatalf("required Linux kernel containment unavailable: %v", err)
		}
		t.Skipf("Linux kernel/static fixture cannot provide containment: %v", err)
	}
	return c
}

func runTestAgent() int {
	mode := os.Args[2]
	if mode == "exit" {
		return 0
	}
	if mode == "recorded" || mode == "partial_record" || mode == "invalid_record" || mode == "oversized_record" {
		var input ProviderInput
		if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil || len(input.Inputs) != 2 {
			return 48
		}
		large, zero, cost, notError := "9007199254740993", "0", "0.0000000001", false
		messages := []protocol.CollaborationRecordedMessage{}
		// Larger than the old 128 KiB stdout cap, but every explicit message
		// and the whole recording remain inside the documented shared bounds.
		for range 3 {
			messages = append(messages, protocol.CollaborationRecordedMessage{Kind: "message", Role: "assistant", Body: strings.Repeat("r", 60<<10)})
		}
		messages = append(messages, protocol.CollaborationRecordedMessage{Kind: "tool_call", CallID: "read-1", Name: "read", Body: "recorded tool input"}, protocol.CollaborationRecordedMessage{Kind: "tool_result", CallID: "read-1", Body: "recorded tool result", IsError: &notError})
		record := &protocol.CollaborationRunRecord{Version: 1, Completeness: "complete", Messages: messages, Usage: &protocol.CollaborationRunUsage{InputTokens: &large, OutputTokens: &zero, CostUSD: &cost}}
		if mode == "partial_record" {
			record.Completeness = "partial"
		}
		if mode == "invalid_record" {
			negative := "-1"
			record.Usage.InputTokens = &negative
		}
		if mode == "oversized_record" {
			record.Messages[0].Body = strings.Repeat("r", protocol.CollaborationRecordTextLimit+1)
		}
		if err := json.NewEncoder(os.Stdout).Encode(protocol.CollaborationProviderResult{Outcome: "success", Body: "two immutable inputs", Record: record}); err != nil {
			return 48
		}
		return 0
	}
	if mode == "success" || mode == "failure" || mode == "legacy_outcome" {
		var input ProviderInput
		if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil || len(input.Inputs) != 2 {
			return 48
		}
		outcome := protocol.CollaborationBusinessOutcomeSuccess
		if mode == "failure" {
			outcome = protocol.CollaborationBusinessOutcomeFailure
		} else if mode == "legacy_outcome" {
			outcome = "succeeded"
		}
		if err := json.NewEncoder(os.Stdout).Encode(map[string]string{"outcome": outcome, "body": "two immutable inputs"}); err != nil {
			return 48
		}
		return 0
	}
	if mode == "boundary" {
		if b, _ := os.ReadFile("/proc/1/environ"); strings.Contains(string(b), "SUPERVISOR_SENTINEL") {
			return 40
		}
		if _, err := os.ReadFile(os.Args[3]); err == nil {
			return 41
		}
		if n, err := unix.PrctlRetInt(unix.PR_GET_NO_NEW_PRIVS, 0, 0, 0, 0); err != nil || n != 1 {
			return 42
		}
		var caps [2]unix.CapUserData
		if err := unix.Capget(&unix.CapUserHeader{Version: unix.LINUX_CAPABILITY_VERSION_3}, &caps[0]); err != nil || caps[0].Effective != 0 || caps[1].Effective != 0 || caps[0].Permitted != 0 || caps[1].Permitted != 0 {
			return 43
		}
		if err := unix.Chroot("/"); err == nil {
			return 44
		}
		if err := unix.Mount("proc", "/proc", "proc", 0, ""); err == nil {
			return 45
		}
		if _, err := os.Readlink("/proc/1/fd/5"); err == nil {
			return 46
		}
		fds, err := os.ReadDir("/proc/self/fd")
		if err != nil {
			return 49
		}
		for _, fd := range fds {
			if fd.Name() == "0" || fd.Name() == "1" || fd.Name() == "2" {
				continue
			}
			link, _ := os.Readlink("/proc/self/fd/" + fd.Name())
			if strings.HasPrefix(link, "pipe:") {
				return 49
			}
		}
		var input ProviderInput
		if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil || len(input.Inputs) != 2 {
			return 47
		}
		if err := json.NewEncoder(os.Stdout).Encode(map[string]string{"outcome": protocol.CollaborationBusinessOutcomeSuccess, "body": "two immutable inputs"}); err != nil {
			return 47
		}
		return 0
	}
	if mode == "tree" {
		child := exec.Command("/agent", "--collaboration-test-agent", "intermediate", os.Args[3])
		child.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
		if err := child.Run(); err != nil {
			return 50
		}
	} else if mode == "intermediate" {
		child := exec.Command("/agent", "--collaboration-test-agent", "orphan", os.Args[3])
		child.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
		if err := child.Start(); err != nil {
			return 51
		}
		return 0
	}
	conn, err := net.Dial("tcp", os.Args[3])
	if err != nil {
		return 52
	}
	defer conn.Close()
	// The detached orphan closes all stdio before announcing itself. The root
	// also closes stdio, so a pipe reader cannot stand in for the controller.
	_ = unix.Close(0)
	_ = unix.Close(1)
	_ = unix.Close(2)
	fmt.Fprintln(conn, mode)
	var b [1]byte
	_, _ = conn.Read(b[:])
	return 0
}
