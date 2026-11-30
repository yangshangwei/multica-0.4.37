package service

import (
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func preparationSelectionFile(id string, size int64) protocol.CollaborationPreparationAttachment {
	return protocol.CollaborationPreparationAttachment{ID: id, Version: "1", Name: id, ContentType: "text/plain", SizeBytes: size}
}

func preparationSelectionCaps(fileCount int, perFile, total, workspace int64) *protocol.CollaborationRuntimeCapabilities {
	return &protocol.CollaborationRuntimeCapabilities{Limits: protocol.CollaborationPreparationLimits{
		FileCount: fileCount, PerFileBytes: perFile, TotalInputBytes: total, WorkspaceBytes: workspace,
	}}
}
