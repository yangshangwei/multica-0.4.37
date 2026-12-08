// Knip loads composed Next configs. Use Fumadocs' existing guard to prevent
// MDX generation during analysis; config loading and dependency checks remain.
process.env._FUMADOCS_MDX = "1";

// Run the installed CLI unchanged so arguments, errors, and exit codes survive.
await import(new URL("../node_modules/knip/bin/knip.js", import.meta.url));
