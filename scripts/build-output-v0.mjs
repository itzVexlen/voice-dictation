// Moves cf 1.0's Build Output (.cloudflare/output/v1) to the v0 directory the
// Gateway also installs from. For this app's Worker the two formats are the
// same file for file (no tail consumers, queues or first-party flags), so
// only the directory name changes.
import { existsSync, renameSync, rmSync } from "node:fs";

const root = ".cloudflare/output";
if (existsSync(`${root}/v1`)) {
  rmSync(`${root}/v0`, { recursive: true, force: true });
  renameSync(`${root}/v1`, `${root}/v0`);
}
