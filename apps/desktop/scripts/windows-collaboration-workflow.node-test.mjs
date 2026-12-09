import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(new URL("../../../.github/workflows/desktop-smoke.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const lifecycle = readFileSync(new URL("./accept-windows-installer.ps1", import.meta.url), "utf8");
const backend = readFileSync(new URL("./windows-business-server.ps1", import.meta.url), "utf8");

test("Windows acceptance preserves ordinary lifecycle and business gates without shared AI producers", () => {
  assert.match(workflow, /if: inputs.windows_acceptance != true/);
  assert.match(workflow, /if: inputs.windows_acceptance == true/);
  assert.match(workflow, /windows-business-server.ps1/);
  assert.match(workflow, /collaboration-installed-layout.node-test.mjs/);
  assert.match(workflow, /collaboration-installed-main.node-test.mjs/);
  assert(!workflow.includes("windows_collaboration_acceptance"));
  assert(!workflow.includes("collaboration-host-runtime.node-test.mjs"));
  assert(!lifecycle.includes("CollaborationAcceptance"));
  assert(!lifecycle.includes("windows-collaboration.mjs"));
  assert.match(lifecycle, /BusinessAcceptance/);
});

test("ordinary business migration still verifies its isolated database first", () => {
  assert(backend.indexOf("SELECT current_database()") < backend.indexOf("go run ./cmd/migrate up"));
  assert(backend.indexOf("current_setting('data_directory')") < backend.indexOf("go run ./cmd/migrate up"));
});

test("candidate lifecycle gates accepted artifacts on installed default icon evidence", () => {
  const icons = readFileSync(new URL("./windows-icon-acceptance.ps1", import.meta.url), "utf8");
  assert.match(workflow, /\.\/apps\/desktop\/scripts\/windows-icon-acceptance\.test\.ps1/);
  assert.match(workflow, /\$\{\{ runner\.temp \}\}\/multica-windows-icons\//);
  assert.match(lifecycle, /if \(\$Label -ne 'install_previous'\)/);
  assert.match(lifecycle, /Get-InstalledIconEvidence -ExecutablePath \$desktop -ExpectedIconPath/);
  assert(lifecycle.indexOf("Get-InstalledIconEvidence -ExecutablePath") < lifecycle.indexOf("$step.status = 'passed'"));
  assert.match(icons, /PrivateExtractIconsW\(file, 0, size, size/);
  assert.match(icons, /Assert-IconPixels \$expected \$actual/);
  assert.match(icons, /foreach \(\$size in @\(16, 32, 48, 256\)\)/);
  assert.match(icons, /CopyFromScreen\(\$bounds.Location/);
  assert.match(icons, /Installed executable changed during icon acceptance/);
  const upload = workflow.slice(workflow.indexOf("- name: Upload accepted Windows candidate"));
  assert(!upload.includes("always()"));
  assert(!workflow.includes("continue-on-error: true"));
});
