package protocol

// FailureDiagnostic is a versioned, bounded explanation of one failed execution.
// It is never an input to retry, cancellation or session recovery decisions.
type FailureDiagnostic struct {
	Version           int                     `json:"version"`
	Reason            string                  `json:"reason"`
	DetailCode        string                  `json:"detail_code,omitempty"`
	Stage             string                  `json:"stage"`
	EvidenceSource    string                  `json:"evidence_source"`
	RuntimeTool       string                  `json:"runtime_tool,omitempty"`
	RuntimeVersion    string                  `json:"runtime_version,omitempty"`
	ConfiguredModel   string                  `json:"configured_model,omitempty"`
	ResolvedModel     string                  `json:"resolved_model,omitempty"`
	ModelSource       string                  `json:"model_source"`
	ModelProvider     string                  `json:"model_provider,omitempty"`
	UpstreamCode      string                  `json:"upstream_code,omitempty"`
	HTTPStatus        int                     `json:"http_status,omitempty"`
	UpstreamRequestID string                  `json:"upstream_request_id,omitempty"`
	RawMessage        string                  `json:"raw_message,omitempty"`
	Probe             *FailureDiagnosticProbe `json:"probe,omitempty"`
}

type FailureDiagnosticProbe struct {
	Status  string `json:"status"`
	Finding string `json:"finding,omitempty"`
}

// FailureDiagnosticSummary deliberately contains no execution content.
type FailureDiagnosticSummary struct {
	Version        int    `json:"version"`
	Reason         string `json:"reason"`
	DetailCode     string `json:"detail_code,omitempty"`
	EvidenceSource string `json:"evidence_source"`
}
