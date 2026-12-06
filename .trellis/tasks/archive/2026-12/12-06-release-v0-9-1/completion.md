# v0.9.1 release completed

Release: https://github.com/yangshangwei/multica-0.4.37/releases/tag/v0.9.1

Immutable tag/main qualification commit: `1a97d18fd661001a9ef2cfffb0b33df922994456`.
Merged PR: https://github.com/yangshangwei/multica-0.4.37/pull/7
Workflow: https://github.com/yangshangwei/multica-0.4.37/actions/runs/47690573606 (attempt1 held qualification; attempt2 publication).
Delivery: `/Volumes/artisan/code/2026/multica-0.4.37/dist/release/v0.9.1`.

## Evidence

- 530 applicable E2E cases passed, zero unresolved failures or applicable skips. Two historical pre-conversion compatibility cases explicitly not applicable to v0.9.0. All175root files classified; original failed runs retained and complete affected files rerun.
- 15008frontend tests in1165files and15lint/typechecktasks passed. Go77/77packages passed with25319passingtest/subtestevents;14explicitopt-ins documented;go vet/govulncheckpassed.
- Windows x64 actualv0.9.0upgrade lifecycle/business/config/identity/pending-task/update acceptance passed. Installer SHA256 `c3d66a830ea785f5beef6e40f0ab6d14ccc2d0d41e1e3815411657befc3f162b`. Unsigned, updaterfull-downloadfallback; runtimeinputs afteracceptedac18build unchanged.
- Final Linux amd64 package uses nativeCIimages byexactdigest, verifiedembedded andlivefeed, savedimageplatform/source/config, CLIversion andpackagedguides. Finalimagechecks57passed. Password/deviceupgrades,restarts,actualbackuprestoreunderoldbackend,andfreshinstallpassed;894ledgernames/timestamps/schema/validindexesunchanged. Archive SHA256 `6c31fa0605677ab5aab967dd1209692fdf5108444d0a7cba6b40ba0ae994e62c`.
- All1936SQLfiles and43deploymentconfigurationinput hashes matchv0.9.0. No newSQL/defaultenvchanges. Release-platformhold/pinvariables documentedseparately.

## Decisions and limitations

Two localfrontendDockerbuilds failed withV8heap/VMmemoryexhaustion. Didnotclaimsuccessor reusepreliminaryWebimagewithoutcompleteactualcontextprovenance. Finalpackageinsteaduses successfulnativeLinuxCIimages andfreshcompleteartifactqualification. Linuxrehearsal ranactualamd64LinuxunderDockerDesktopARMhostemulation, notcustomerphysicalhardware.

Publicationhelduntilallqualifieddraftassetsverified. Independentchangelogmetadatapinremainsforthistag;holdremovedonlyafterexactpackagequalification. Repreparedfeedwasbyte-identicalandpublishedworkflowpassed. Tagmustnotbemoved.

Ownedtemporarynative102DBs,2registryservices,RedisandoldfailedDockerprojectcleaned;final3Dockerprojects/helpercleaned. Privateevidenceandfailedlogsretained. OriginalprojectDB/sharedservices/imagesandunrelatedhistoricalarchivedeletionspreserved. Fullpublicreports/checksums are in delivery; rawenvironment/credentials neveruploaded.
