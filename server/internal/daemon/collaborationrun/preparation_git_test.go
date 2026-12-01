package collaborationrun

import (
	"crypto/sha1"
	"encoding/hex"
	"fmt"
)

func gitTestBlob(data string) string {
	h := sha1.New()
	_, _ = fmt.Fprintf(h, "blob %d\x00", len(data))
	_, _ = h.Write([]byte(data))
	return hex.EncodeToString(h.Sum(nil))
}
