# Exact environment selection repair

## Boundary and root cause

Owned changes: `scripts/dev-env.sh` and `scripts/dev-env.test.sh` only. The main session owns the independent `scripts/check.sh` database-identity propagation repair.

`env_name_for_dir()` returned the first matching checkout record. `cmd_up()` consulted this lookup even when `--name` was explicit, and reused that first record instead of the requested one. This explains a successful service startup on an older check allocation in the same directory. Both startup and read callers also suppressed selector failures with `|| true`, so ambiguity could not be distinguished from no allocation.

The fix selects an explicit existing name exactly and rejects another checkout's record before source configuration mutation. A new explicit name allocates independently. Unqualified lookup accepts only zero or one matching record; multiple records fail with their names and explicit selection instructions. Read/status/down/destroy/exec callers propagate the refusal. Manifest values, allocator locking, transport ownership and existing lifecycle/mode handling retain their owners.

## Red / green verification

All shell probes use temporary private registries/checkouts. They call the real startup and read selectors and stub only service boundaries, so no actual database or service is started, stopped or deleted.

- Red: new regression against the unchanged implementation failed `explicit startup selected another same-directory allocation`. Evidence: `/Users/artisan/.multica/personal-work-20261202/repair/environment-selector-red.log`.
- First green attempt exposed a test-harness unset positional argument in the no-name case; this was corrected with `${1:-}`. That failed attempt remains at `repair/environment-selector-green.log`.
- Complete `bash scripts/dev-env.test.sh`: passed. Evidence: `repair/environment-selector-green-r2.log`.
- Covered exact explicit selection among two same-directory records, preservation of the unselected record, refusal of unqualified startup/read ambiguity, refusal of another checkout's named record without config/database effects, independent allocation for a new explicit name, explicit read, and unchanged unique-record startup/read behavior.
- `bash -n scripts/dev-env.sh scripts/dev-env.test.sh` and scoped `git diff --check`: passed.
- Complete `bash scripts/check.test.sh`: passed, including 3 renderer helper tests (0 failures/skips). Evidence: `repair/environment-check-green.log`.

Paths prefixed with `repair/` are relative to `/Users/artisan/.multica/personal-work-20261202/`. Existing historical evidence and registry records remain unchanged. Full actual environment and repository acceptance remains owned by the main session.

## Check-generated fixture database repair

The notification fixture deliberately validates `TASK_DATABASE_NAME` against both the parsed `DATABASE_URL` and `SELECT current_database()` before writing. `prepare_check_environment()` copied the old task name while replacing its connection/database/ports, causing both notification tests to refuse the correct new database.

`scripts/check.sh` now writes `TASK_DATABASE_NAME=$DB_NAME` beside `POSTGRES_DB` in the private generated environment. The existing fixture guards remain unchanged. `scripts/check.test.sh` supplies `TASK_DATABASE_NAME=stale_task_database`, asserts the generated allocation matches, and asserts the source retains its old value. The new assertion failed before the fix (`check-regression-red.log`) and the complete orchestration/renderer suite passed after it (`check-regression-green.log`). Real Web/Desktop notification tests passed2/2 (`notifications-fixed.json`) with the verified allocated database. Final `make check` must repeat this through its new allocation; focused notification passes alone do not establish that full gate.
