// Runs tools/build_data.py with the project's Python venv, on Windows or macOS/Linux.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const venv = join("tools", ".venv");
const python = process.platform === "win32" ? join(venv, "Scripts", "python.exe") : join(venv, "bin", "python");
if (!existsSync(python)) {
  console.error(`No Python venv at ${venv}. See "Change the prompts or the word data" in README.md.`);
  process.exit(1);
}
const r = spawnSync(python, [join("tools", "build_data.py"), ...process.argv.slice(2)], { stdio: "inherit" });
process.exit(r.status ?? 1);
