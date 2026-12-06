# Plan

1. Audit delta, coverage, upgrades and Windows workflow.
2. Run fresh lint/typecheck/unit/script/isolated Go race/vet and production legacy/password/native E2E.
3. Repair failures with focused regression tests; independent Trellis review.
4. Update upgrade guides and verify isolated upgrade.
5. Commit reviewed explicit changes; push candidate after remote ancestry check.
6. Native Windows 0.9.1 acceptance and v0.9.0 upgrade; retain exact accepted artifacts.
7. Tag and monitor GitHub Release only after gates pass.
8. Build amd64 offline archive with exact release feed; verify content/platform/guides and SHA256; deliver artifacts, reports and complete task.
