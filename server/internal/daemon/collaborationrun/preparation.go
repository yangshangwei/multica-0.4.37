package collaborationrun

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

// PreparationController performs only Go file/HTTP work before nonce burn.
// The returned root belongs to this attempt; after Start it may be removed only
// after the controller observes the complete namespace exit.
type PreparationController interface {
	Prepare(context.Context, ProviderInput, *Client) (*PreparedRun, error)
}

type PreparedRun struct {
	root      string
	execution preparedExecution
}

type preparedExecution struct {
	Entrypoint         string            `json:"entrypoint"`
	AdapterID          string            `json:"adapter_id"`
	Arguments          []string          `json:"arguments"`
	AccountEnvironment []string          `json:"account_environment"`
	Checksums          map[string]string `json:"checksums"`
	GitExecutable      string            `json:"git_executable,omitempty"`
	Devices            []string          `json:"devices,omitempty"`
	GitDevices         []string          `json:"git_devices,omitempty"`
	Deadline           time.Time         `json:"deadline"`
}

type preparationFact struct {
	Stage string `json:"stage"`
	State string `json:"state"`
	Code  string `json:"code,omitempty"`
}

// PreparationFailure exposes only a bounded stage/code. It must never include
// file paths, downloaded contents, provider stderr or account source values.
type PreparationFailure struct {
	fact  preparationFact
	cause error
}

func (e *PreparationFailure) Error() string {
	return "collaboration preparation " + e.fact.Stage + ": " + e.fact.Code
}
func (e *PreparationFailure) Unwrap() error { return e.cause }

func preparationFailure(stage, code string, err error) error {
	return &PreparationFailure{fact: preparationFact{Stage: stage, State: "failed", Code: code}, cause: err}
}

func (p *PreparedRun) discard() error {
	if p == nil || p.root == "" {
		return nil
	}
	return os.RemoveAll(p.root)
}

func (c *NamespaceController) Prepare(ctx context.Context, input ProviderInput, client *Client) (*PreparedRun, error) {
	return nil, ErrUnsupported
}

func createNamespaceRoot(root string, devices []string) error {
	if !validBundleDevices(devices) {
		return ErrUnsupported
	}
	if err := os.Mkdir(root, 0700); err != nil && !errors.Is(err, os.ErrExist) {
		return err
	}
	for _, sub := range []string{"proc", "work", "tmp", "home", "dev", "inputs", ".oldroot", ".preparation"} {
		if err := os.Mkdir(filepath.Join(root, sub), 0700); err != nil {
			return err
		}
	}
	for _, device := range append([]string{"/dev/null"}, devices...) {
		if err := os.WriteFile(filepath.Join(root, strings.TrimPrefix(device, "/")), nil, 0600); err != nil {
			return err
		}
	}
	return nil
}

func snapshotBundleFiles(ctx context.Context, root string, files []ProviderBundleFile) error {
	for _, file := range files {
		if err := snapshotBundleFile(ctx, file, filepath.Join(root, strings.TrimPrefix(file.Destination, "/"))); err != nil {
			return err
		}
	}
	return validateBundleELFs(root, files)
}

func (c *NamespaceController) prepareBundleRoot(ctx context.Context, probe bool) (string, error) {
	return "", ErrUnsupported
}

func (r *Runner) recordPreparationFact(ctx context.Context, claim protocol.CollaborationRunClaimResponse, permit protocol.CollaborationRunPermitResponse, fact preparationFact) error {
	return ErrUnsupported
}
