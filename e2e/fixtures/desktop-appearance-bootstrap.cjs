const path = require("node:path");
const { createRequire } = require("node:module");

// Native fixtures run the production appearance authority against their own
// userData directory; unrelated daemon/updater services remain isolated.
async function registerFixtureAppearance(profile) {
  const desktop = path.resolve(__dirname, "../../apps/desktop");
  const requireDesktop = createRequire(path.join(desktop, "package.json"));
  const requireVite = createRequire(createRequire(requireDesktop.resolve("electron-vite")).resolve("vite"));
  const { buildSync } = requireVite("esbuild");
  const outfile = path.join(profile, "appearance-controller.cjs");
  buildSync({
    entryPoints: [path.join(desktop, "src/main/appearance.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    external: ["electron"],
    outfile,
    logLevel: "error",
  });
  return require(outfile).registerAppearanceController(profile);
}

module.exports = { registerFixtureAppearance };
