package service

type stageRuntimeFixture struct {
	*managedCollaborationFixture
	stage     *stageReviewFixture
	candidate CollaborationStageCandidateRef
}
