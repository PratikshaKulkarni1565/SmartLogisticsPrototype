import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const api = spawn(process.execPath, [path.join(rootDir, "server", "index.mjs")], {
  cwd: rootDir,
  stdio: "inherit",
  env: { ...process.env },
});

const viteBin = path.join(rootDir, "node_modules", "vite", "bin", "vite.js");
const web = spawn(process.execPath, [viteBin], {
  cwd: rootDir,
  stdio: "inherit",
  env: { ...process.env },
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!api.killed) api.kill("SIGTERM");
  if (!web.killed) web.kill("SIGTERM");
  process.exit(code);
}

api.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});

web.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 0);
});

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
