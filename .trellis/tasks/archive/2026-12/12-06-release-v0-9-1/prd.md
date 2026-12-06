# v0.9.1 release qualification

Goal: verify all functional changes since v0.9.0, fix failures, deliver Linux amd64 Docker upgrade and Windows x64 installer under dist/release/v0.9.1, then publish verified GitHub Release.

Acceptance: fresh coverage matrix and passing static/unit/Go/browser/native checks; explicit skip dispositions; configuration and migration audit plus isolated upgrade; auth-preserving upgrade guide; native Windows installation and v0.9.0 upgrade; hashes/provenance; successful fork release using exact verified bytes.

Constraints: preserve unrelated archive deletions and untracked files; no new dependencies or production data changes. Initial HEAD 1aa38db74d09a40a50140d1b6ccd2757b19101d0. Repository yangshangwei/multica-0.4.37 must be explicit in gh commands. User authorized creation, execution, repairs, build and conditional publication.
