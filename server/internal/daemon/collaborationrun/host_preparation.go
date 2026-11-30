package collaborationrun

import (
	"bytes"
	"context"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/multica-ai/multica/server/internal/cli"
	"github.com/multica-ai/multica/server/pkg/agent"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type hostPreparedRun struct {
	Root      string
	Work      string
	Temp      string
	CodexHome string
	Facts     []preparationFact
}

func (h *HostExecutor) prepare(ctx context.Context, claim protocol.CollaborationRunClaimResponse, key string, token func() string, client *Client, lifecycle *agent.LaunchLifecycle) (*hostPreparedRun, error) {
	return nil, ErrUnsupported
}

// The brief names `multica`, so bind that name to the selected executable.
// Adding only the source directory to PATH could select an ambient binary
// when this executable has a development or versioned filename.
func (h *HostExecutor) prepareCLI(ctx context.Context, temp string) error {
	return ErrUnsupported
}

type hostGitOutput struct {
	bytes.Buffer
	truncated bool
}

type hostArchiveOutput struct {
	writer    io.Writer
	remaining int64
	truncated bool
}

func (w *hostArchiveOutput) Write(value []byte) (int, error) {
	n := len(value)
	if int64(len(value)) > w.remaining {
		w.truncated = true
		value = value[:int(w.remaining)]
	}
	written, err := w.writer.Write(value)
	w.remaining -= int64(written)
	if err != nil {
		return written, err
	}
	return n, nil
}

func (b *hostGitOutput) Write(value []byte) (int, error) {
	n := len(value)
	remaining := maxGitIndexBytes - b.Len()
	if len(value) > remaining {
		b.truncated = true
		value = value[:remaining]
	}
	_, _ = b.Buffer.Write(value)
	return n, nil
}

func (h *HostExecutor) prepareGit(ctx context.Context, temp, work string, lifecycle *agent.LaunchLifecycle) error {
	return ErrUnsupported
}

func (h *HostExecutor) environment(claim protocol.CollaborationRunClaimResponse, prepared *hostPreparedRun, server, token string) (map[string]string, error) {
	identityEnv, err := cli.HostCollaborationEnvironment(claim.Identity, server, token)
	if err != nil {
		return nil, err
	}
	env := map[string]string{"PATH": filepath.Join(prepared.Temp, "bin") + string(os.PathListSeparator) + os.Getenv("PATH"),
		"TMPDIR": prepared.Temp, "TMP": prepared.Temp, "TEMP": prepared.Temp}
	for _, entry := range identityEnv {
		key, value, _ := strings.Cut(entry, "=")
		env[key] = value
	}
	if prepared.CodexHome != "" {
		env["CODEX_HOME"] = prepared.CodexHome
	}
	return env, nil
}
