package service

import (
	"crypto/sha256"
	"fmt"

	"github.com/multica-ai/multica/server/pkg/skillbundle"
)

//go:generate go run builtin_content_versions_generate.go

// BuiltinContentVersion reports the highest release with these exact bytes.
// Creation provenance is intentionally independent: copying new instructions
// does not change an agent's task capability profile. Zero means unrecognized.
func BuiltinContentVersion(kind, key, content, description string, files []AgentSkillFileData, originVersion int32) int32 {
	version, _ := matchBuiltinContent(kind, key, content, description, files, originVersion)
	return version
}

// BuiltinContentMatchesOrigin also recognizes earlier editorial variants of
// the same release. Callers must separately validate the source kind and key.
func BuiltinContentMatchesOrigin(kind, key, content, description string, files []AgentSkillFileData, originVersion int32) bool {
	_, matches := matchBuiltinContent(kind, key, content, description, files, originVersion)
	return matches
}

func matchBuiltinContent(kind, key, content, description string, files []AgentSkillFileData, originVersion int32) (int32, bool) {
	if content == "" {
		return 0, false
	}
	var latest int32
	var current bool
	var digest string
	switch kind {
	case "agent":
		role, ok := AgentRoleTemplateByKey(key)
		if !ok {
			return 0, false
		}
		latest, current = role.Version, content == role.Instructions()
	case "squad":
		squad, ok := SquadTemplateByKey(key)
		if !ok {
			return 0, false
		}
		latest, current = squad.Version, content == squad.Instructions()
	case "skill":
		method, ok := RoleSkillTemplateByName(key)
		if !ok {
			return 0, false
		}
		digest = builtinSkillDigest(content, description, files)
		latest, current = method.Version, digest == builtinSkillDigest(method.Content, method.Description, method.Files)
	default:
		return 0, false
	}

	var highest int32
	if current {
		highest = latest
		if originVersion == latest {
			return latest, true
		}
	}
	if digest == "" {
		digest = fmt.Sprintf("%x", sha256.Sum256([]byte(content)))
	}
	matches := false
	for _, release := range builtinContentHistory[kind+"/"+key] {
		if release.digest == digest && release.version <= latest {
			highest = max(highest, release.version)
			matches = matches || release.version == originVersion
		}
	}
	return highest, matches
}

// A skill's identity here excludes workspace IDs and cached file metadata.
// BuildManifest sorts a copy by path and hashes the actual file contents.
func builtinSkillDigest(content, description string, files []AgentSkillFileData) string {
	method := skillbundle.Skill{Content: content, Description: description}
	for _, file := range files {
		method.Files = append(method.Files, skillbundle.File{Path: file.Path, Content: file.Content})
	}
	return skillbundle.BuildManifest(method).Hash
}
