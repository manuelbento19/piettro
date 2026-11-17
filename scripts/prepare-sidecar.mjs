import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const release = process.argv.includes("--release");
const profile = release ? "release" : "debug";
const triple = execFileSync("rustc", ["--print", "host-tuple"], {
  cwd: root,
  encoding: "utf8",
}).trim();

execFileSync("cargo", ["build", "-p", "piettro-cli", ...(release ? ["--release"] : [])], {
  cwd: join(root, "src-tauri"),
  env: process.env,
  stdio: "inherit",
});

const extension = process.platform === "win32" ? ".exe" : "";
const source = join(root, "src-tauri", "target", profile, `piettro${extension}`);
const destination = join(root, "src-tauri", "binaries", `piettro-cli-${triple}${extension}`);

mkdirSync(dirname(destination), { recursive: true });
copyFileSync(source, destination);
