# Execution checklist

- [x] Audit v0.9.0 delta, configuration, SQL and release/workflow topology.
- [x] Curate coverage matrix and independent review.
- [x] Fresh frontend lint/typecheck and 15008 unit tests; release scripts and generated docs equality.
- [x] Repair stale query assertions, avatar duplicate-help expectation and explicit conversion allocation.
- [x] Native Windows0.9.0→0.9.1 lifecycle/business/updater acceptance, accepted bytes downloaded and hashed.
- [x] Updated generic and version-specific upgrade guides;1936SQLfiles match baseline, no deployment env/default changes.
- [x] Linuxamd64 preliminary build,41actualfrontendimagechecks, password/device upgrade/restart/backuprestore/fresh install and owned-resource cleanup.
- [x] Full77Go initial run; vet/vulnerabilityscan pass, deterministic diagnostics and fixture repairs retained.
- [x] Final serial fresh service+handler replays pass; aggregate77/77packages,25319passingevents,vet/vulnerabilityscanpass.
- [ ] Finish all relevant production legacy/password/admin/native browser suites with explicit skip dispositions.
- [ ] Freeze final qualification source, independent release-gate review and updated remote CI.
- [ ] Integrate candidate to main and push v0.9.1 only after required gates pass.
- [ ] Monitor releaseworkflow; retrieve exact cumulativefeed and images, final offlinebundle+rehearsal.
- [ ] Verify final archive/platform/docs/source/hashes, deliver all requested files, upload verifiedassets, publish audit and finish task.

No release tag has been created. Preliminary Linuxfeed is Unreleased; it must not be presented as final. Existing archive removals stay outside commits.
