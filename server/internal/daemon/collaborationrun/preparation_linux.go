//go:build linux

package collaborationrun

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"path/filepath"
	"sync"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

func executePreparedNamespace(request namespaceRequest, input ProviderInput, facts io.Writer) int {
	return 1
}

func materializePreparedAttachment(ctx context.Context, file protocol.CollaborationPreparationAttachment, checksum string) error {
	if !validDigest(checksum) || file.Destination != protocol.CollaborationPreparationAttachmentDestination(file.ID, file.Version) {
		return ErrProtocol
	}
	in, err := os.Open(filepath.Join("/inputs", file.Destination))
	if err != nil {
		return err
	}
	defer in.Close()
	info, err := in.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() != file.SizeBytes {
		return ErrProtocol
	}
	destination := filepath.Join("/work", file.Destination)
	if err := os.MkdirAll(filepath.Dir(destination), 0700); err != nil {
		return err
	}
	out, err := os.OpenFile(destination, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	hash := sha256.New()
	n, copyErr := io.Copy(io.MultiWriter(out, hash), io.LimitReader(contextReader{ctx, in}, file.SizeBytes+1))
	if err := errors.Join(copyErr, out.Close()); err != nil || n != file.SizeBytes || hex.EncodeToString(hash.Sum(nil)) != checksum {
		return ErrProtocol
	}
	return nil
}

// Nested preparation is permanently retired, including for retained runs.
func runNestedGit(ctx context.Context, request namespaceRequest, work string) error {
	return ErrUnsupported
}

type boundedGitOutput struct {
	bytes.Buffer
	truncated bool
}

func (b *boundedGitOutput) Write(value []byte) (int, error) {
	n := len(value)
	remaining := maxGitIndexBytes - b.Len()
	if len(value) > remaining {
		b.truncated = true
		value = value[:remaining]
	}
	_, _ = b.Buffer.Write(value)
	return n, nil
}

func executePreparedGit(request gitPreparationRequest) int {
	return 1
}

type serializedProviderInput struct {
	mu sync.Mutex
	f  *os.File
}

func (w *serializedProviderInput) Write(value []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.f.Write(value)
}
func (w *serializedProviderInput) Close() error { return w.f.Close() }

func executeContainedClaude(executable string, env []string, input ProviderInput) int {
	return 1
}
