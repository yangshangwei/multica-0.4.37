import assert from "node:assert/strict";
import { chmodSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { generateChangelog, verifyRewrittenComparisonBase } from "./generate-changelog.mjs";
import { commit, git, gitFixture, seed, timestamp } from "./changelog-test-helpers.mjs";

const repository = "yangshangwei/multicaEnhanced";
const historicalRepository = "yangshangwei/multica-0.4.37";
const publicBaseline = "1a97d18fd661001a9ef2cfffb0b33df922994456";

function snapshot(cwd) {
  git(cwd, "add", "-A");
  git(cwd, "-c", "commit.gpgsign=false", "commit", "-m", "chore: snapshot source tree");
  return git(cwd, "rev-parse", "HEAD");
}

function rewriteFixture(t, paths = [".trellis/spec/a.md"]) {
  const fixture = gitFixture(t);
  // History is an input artifact, not part of the source comparison.
  rmSync(fixture.history);
  for (const path of paths) {
    mkdirSync(dirname(join(fixture.cwd, path)), { recursive: true });
    writeFileSync(join(fixture.cwd, path), "removed tooling evidence\n");
  }
  const original = snapshot(fixture.cwd);
  for (const path of paths) rmSync(join(fixture.cwd, path));
  const rewritten = snapshot(fixture.cwd);
  const target = commit(fixture.cwd, "feat: new release change");
  return { ...fixture, original, rewritten, target };
}

test("source correspondence verifies genuine Git objects and deletion-only allowed paths", (t) => {
  const fixture = rewriteFixture(t, [
    ".trellis/spec/a.md", ".agents/a", ".codex/a", ".cursor/a", ".impeccable/a", "artifacts/a",
    "LEARNING_PLAN.zh.md", "_tmp_63183_937fb952e27f1f5c7faf3601fa2c4864", "desktop-runtime-config-design.md", "skills-lock.json",
    ".trellis/space tab\tand newline\n中文",
  ]);
  assert.equal(verifyRewrittenComparisonBase(fixture.cwd, fixture.original, fixture.rewritten, fixture.target), fixture.rewritten);
});

test("source correspondence rejects deletion outside exact allowed path segments", (t) => {
  for (const path of [".trellis-evil/a", "server/runtime.go", "scripts/build.sh", "nested/skills-lock.json", "skills-lock.json.backup"]) {
    const fixture = rewriteFixture(t, [path]);
    assert.throws(() => verifyRewrittenComparisonBase(fixture.cwd, fixture.original, fixture.rewritten, fixture.target), /deletion-only|unapproved/);
  }
});

test("source correspondence rejects additions, changes, renames, mode and type changes", (t) => {
  for (const change of ["addition", "modification", "rename", "mode", "type"]) {
    const fixture = rewriteFixture(t);
    git(fixture.cwd, "checkout", "--detach", fixture.original);
    const path = join(fixture.cwd, ".trellis/spec/a.md");
    if (change === "addition") writeFileSync(join(fixture.cwd, ".trellis/new.md"), "new");
    if (change === "modification") writeFileSync(path, "modified");
    if (change === "rename") git(fixture.cwd, "mv", ".trellis/spec/a.md", ".trellis/spec/b.md");
    if (change === "mode") chmodSync(path, 0o755);
    if (change === "type") { rmSync(path); symlinkSync("../new.md", path); }
    const altered = snapshot(fixture.cwd);
    assert.throws(() => verifyRewrittenComparisonBase(fixture.cwd, fixture.original, altered, altered), /deletion-only/);
  }
});

test("source correspondence fails missing objects, symbolic refs, replacement objects and non-ancestry", (t) => {
  const fixture = rewriteFixture(t);
  const verify = (original, rewritten, target) => verifyRewrittenComparisonBase(fixture.cwd, original, rewritten, target);
  assert.throws(() => verify("f".repeat(40), fixture.rewritten, fixture.target), /failed|missing|object/);
  assert.throws(() => verify(fixture.original, "f".repeat(40), fixture.target), /failed|missing|object/);
  assert.throws(() => verify(fixture.original, fixture.rewritten, "f".repeat(40)), /failed|missing|object/);
  assert.throws(() => verify("HEAD", fixture.rewritten, fixture.target), /full commit/);
  assert.throws(() => verify(fixture.original, fixture.rewritten, fixture.original), /ancestor/);
  // A replace ref must not turn an unrelated target into a claimed descendant.
  git(fixture.cwd, "replace", fixture.original, fixture.target);
  assert.throws(() => verify(fixture.original, fixture.rewritten, fixture.original), /ancestor/);
});

test("Git ancestry ignores local grafts and inherited graft, replace and shallow overrides", (t) => {
  const fixture = rewriteFixture(t);
  git(fixture.cwd, "checkout", "--orphan", "unrelated-target");
  const unrelated = commit(fixture.cwd, "feat: unrelated target");
  const verify = (target) => verifyRewrittenComparisonBase(fixture.cwd, fixture.original, fixture.rewritten, target);
  writeFileSync(fixture.history, JSON.stringify(seed()));
  const generate = (target) => generateChangelog({
    repository: "example/multica", ref: target, base: fixture.rewritten,
    status: "unreleased", version: "Unreleased", history: fixture.history,
  }, fixture.cwd);
  assert.equal(verify(fixture.target), fixture.rewritten);
  assert.throws(() => verify(unrelated), /ancestor/);
  assert.throws(() => generate(unrelated), /ancestor/);

  const localGrafts = join(fixture.cwd, ".git/info/grafts");
  const externalGrafts = join(fixture.cwd, "external-grafts");
  const externalShallow = join(fixture.cwd, "external-shallow");
  writeFileSync(externalGrafts, `${unrelated} ${fixture.rewritten}\n`);
  writeFileSync(externalShallow, `${fixture.target}\n`);
  git(fixture.cwd, "update-ref", `refs/review-replacements/${unrelated}`, fixture.target);
  const names = ["GIT_GRAFT_FILE", "GIT_REPLACE_REF_BASE", "GIT_NO_REPLACE_OBJECTS", "GIT_SHALLOW_FILE"];
  const inherited = names.map((name) => [name, process.env[name]]);
  try {
    for (const variant of ["local-grafts", "external-grafts", "custom-replace", "external-shallow"]) {
      for (const name of names) delete process.env[name];
      rmSync(localGrafts, { force: true });
      if (variant === "local-grafts") writeFileSync(localGrafts, `${unrelated} ${fixture.rewritten}\n`);
      if (variant === "external-grafts") process.env.GIT_GRAFT_FILE = externalGrafts;
      if (variant === "custom-replace") {
        process.env.GIT_REPLACE_REF_BASE = "refs/review-replacements/";
        process.env.GIT_NO_REPLACE_OBJECTS = "0";
      }
      if (variant === "external-shallow") process.env.GIT_SHALLOW_FILE = externalShallow;
      assert.throws(() => verify(unrelated), /ancestor/, variant);
      assert.throws(() => generate(unrelated), /ancestor/, variant);
      assert.equal(verify(fixture.target), fixture.rewritten, variant);
      assert.equal(generate(fixture.target).release.base_commit, fixture.rewritten, variant);
    }
  } finally {
    for (const [name, value] of inherited) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

function baselineHistory(commitSHA = publicBaseline, version = "v0.9.1", owner = historicalRepository) {
  const feed = seed();
  feed.releases.unshift({
    id: `fork:${owner}:${version}`, version, title: "Published baseline", published_at: timestamp,
    status: "published", source: "fork", commit: commitSHA, base_commit: "a".repeat(40), sections: [],
  });
  return feed;
}

test("new v0.9.2 cannot bypass missing or tampered pinned baseline with explicit or first base", (t) => {
  const fixture = gitFixture(t);
  const target = commit(fixture.cwd, "feat: new candidate");
  for (const history of [seed(), baselineHistory(fixture.base), baselineHistory(), baselineHistory(publicBaseline, "v0.9.0")]) {
    writeFileSync(fixture.history, JSON.stringify(history));
    for (const bases of [{}, { base: fixture.base }, { "first-base": fixture.base }]) {
      assert.throws(() => generateChangelog({
        repository, ref: target, status: "published", version: "v0.9.2", history: fixture.history,
        "published-at": timestamp, ...bases,
      }, fixture.cwd), /baseline|correspondence|failed|object/);
    }
  }
});

test("a similarly named unrelated repository never obtains the pinned correspondence", (t) => {
  const fixture = gitFixture(t);
  const target = commit(fixture.cwd, "feat: unrelated source");
  writeFileSync(fixture.history, JSON.stringify(baselineHistory(publicBaseline, "v0.9.1", "other/multicaEnhanced")));
  assert.throws(() => generateChangelog({
    repository: "other/multicaEnhanced", ref: target, status: "unreleased", version: "Unreleased", history: fixture.history,
  }, fixture.cwd), /ancestor|failed/);
});
