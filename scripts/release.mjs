#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGE_JSON = "package.json";
const TAURI_CONF = "src-tauri/tauri.conf.json";
const CARGO_MANIFESTS = [
  "src-tauri/Cargo.toml",
  "src-tauri/crates/piettro-cli/Cargo.toml",
  "src-tauri/crates/piettro-control/Cargo.toml",
];
const CARGO_LOCK = "src-tauri/Cargo.lock";
const CRATE_NAMES = new Set(["piettro", "piettro-cli", "piettro-control"]);
const USAGE = "Usage: pnpm release <patch|minor|major|x.y.z> [--dry-run] [--no-push]";

function fail(message) {
  console.error(`\nError: ${message}\n`);
  process.exit(1);
}

function read(relativePath) {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function write(relativePath, contents) {
  writeFileSync(resolve(root, relativePath), contents);
}

function run(command, args) {
  return execFileSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function git(args) {
  return run("git", args);
}

function parseVersion(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function formatVersion(version) {
  return `${version.major}.${version.minor}.${version.patch}`;
}

function nextVersion(current, bump) {
  const parsed = parseVersion(current);
  if (!parsed) fail(`Current version "${current}" is not a plain x.y.z version.`);
  if (bump === "major") return formatVersion({ major: parsed.major + 1, minor: 0, patch: 0 });
  if (bump === "minor") {
    return formatVersion({ major: parsed.major, minor: parsed.minor + 1, patch: 0 });
  }
  if (bump === "patch") {
    return formatVersion({ major: parsed.major, minor: parsed.minor, patch: parsed.patch + 1 });
  }
  const explicit = parseVersion(bump);
  if (!explicit) fail(USAGE);
  return formatVersion(explicit);
}

function jsonVersion(contents, file) {
  const parsed = JSON.parse(contents);
  if (typeof parsed.version !== "string") fail(`No string "version" field in ${file}.`);
  return parsed.version;
}

function replaceJsonVersion(contents, version, file) {
  const pattern = /("version"\s*:\s*")[^"]*(")/;
  if (!pattern.test(contents)) fail(`Could not find a "version" field in ${file}.`);
  const updated = contents.replace(pattern, `$1${version}$2`);
  if (JSON.parse(updated).version !== version) {
    fail(`Could not update the top-level version in ${file}.`);
  }
  return updated;
}

function cargoVersion(contents, file) {
  let inPackage = false;
  for (const line of contents.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("[")) {
      inPackage = trimmed === "[package]";
      continue;
    }
    if (!inPackage) continue;
    const match = /^version\s*=\s*"([^"]+)"/.exec(trimmed);
    if (match) return match[1];
  }
  fail(`Could not find the [package] version in ${file}.`);
}

function replaceCargoVersion(contents, version, file) {
  const lines = contents.split("\n");
  let inPackage = false;
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (trimmed.startsWith("[")) {
      inPackage = trimmed === "[package]";
      continue;
    }
    if (inPackage && /^version\s*=\s*"/.test(trimmed)) {
      lines[index] = lines[index].replace(/version\s*=\s*"[^"]*"/, `version = "${version}"`);
      return lines.join("\n");
    }
  }
  fail(`Could not update the [package] version in ${file}.`);
}

function replaceLockVersions(contents, version) {
  const lines = contents.split("\n");
  let inPackage = false;
  let currentName = null;
  let updated = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line === "[[package]]") {
      inPackage = true;
      currentName = null;
      continue;
    }
    if (line.startsWith("[")) {
      inPackage = false;
      currentName = null;
      continue;
    }
    if (!inPackage) continue;
    const nameMatch = /^name = "(.+)"$/.exec(line);
    if (nameMatch) {
      currentName = nameMatch[1];
      continue;
    }
    if (currentName && CRATE_NAMES.has(currentName) && line.startsWith("version = ")) {
      lines[index] = `version = "${version}"`;
      updated += 1;
    }
  }
  if (updated !== CRATE_NAMES.size) {
    fail(`Expected ${CRATE_NAMES.size} crate entries in ${CARGO_LOCK}, updated ${updated}.`);
  }
  return lines.join("\n");
}

function lockVersions(contents) {
  const versions = new Map();
  let inPackage = false;
  let currentName = null;
  for (const line of contents.split("\n")) {
    if (line === "[[package]]") {
      inPackage = true;
      currentName = null;
      continue;
    }
    if (line.startsWith("[")) {
      inPackage = false;
      currentName = null;
      continue;
    }
    if (!inPackage) continue;
    const nameMatch = /^name = "(.+)"$/.exec(line);
    if (nameMatch) {
      currentName = nameMatch[1];
      continue;
    }
    if (currentName && CRATE_NAMES.has(currentName) && line.startsWith("version = ")) {
      const versionMatch = /^version = "(.+)"$/.exec(line);
      if (versionMatch) versions.set(currentName, versionMatch[1]);
    }
  }
  return versions;
}

function verifyVersions(version) {
  const checks = [
    [PACKAGE_JSON, jsonVersion(read(PACKAGE_JSON), PACKAGE_JSON)],
    [TAURI_CONF, jsonVersion(read(TAURI_CONF), TAURI_CONF)],
  ];
  for (const file of CARGO_MANIFESTS) checks.push([file, cargoVersion(read(file), file)]);
  for (const [file, actual] of checks) {
    if (actual !== version) throw new Error(`Failed to update ${file} to ${version}.`);
  }
  const locked = lockVersions(read(CARGO_LOCK));
  for (const name of CRATE_NAMES) {
    if (locked.get(name) !== version) {
      throw new Error(`Failed to update ${name} in ${CARGO_LOCK}.`);
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(USAGE);
    return;
  }

  const flags = new Set(["--dry-run", "--no-push"]);
  const unknownFlags = args.filter((arg) => arg.startsWith("--") && !flags.has(arg));
  if (unknownFlags.length > 0) fail(`Unknown option: ${unknownFlags.join(", ")}\n${USAGE}`);
  const dryRun = args.includes("--dry-run");
  const noPush = args.includes("--no-push");
  const bump = args.find((arg) => !arg.startsWith("--"));
  if (!bump) fail(USAGE);

  try {
    git(["rev-parse", "--is-inside-work-tree"]);
  } catch {
    fail("Not inside a git repository.");
  }

  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
  if (branch !== "main") {
    fail(`Releases must be cut from "main" (current branch: ${branch}).`);
  }
  if (git(["status", "--porcelain"])) {
    fail("Working tree is not clean. Commit or stash your changes first.");
  }

  const versions = new Map();
  versions.set(PACKAGE_JSON, jsonVersion(read(PACKAGE_JSON), PACKAGE_JSON));
  versions.set(TAURI_CONF, jsonVersion(read(TAURI_CONF), TAURI_CONF));
  for (const file of CARGO_MANIFESTS) versions.set(file, cargoVersion(read(file), file));

  const current = versions.get(PACKAGE_JSON);
  for (const [file, version] of versions) {
    if (version !== current) {
      fail(`Version mismatch: ${file} is ${version}, ${PACKAGE_JSON} is ${current}.`);
    }
  }

  const version = nextVersion(current, bump);
  const tag = `v${version}`;
  let tagExists = true;
  try {
    git(["rev-parse", "-q", "--verify", `refs/tags/${tag}`]);
  } catch {
    tagExists = false;
  }
  if (tagExists) fail(`Tag ${tag} already exists.`);

  console.log(`Current version: ${current}`);
  console.log(`Next version:    ${version}`);
  console.log(`Tag:             ${tag}`);
  for (const file of [...versions.keys(), CARGO_LOCK]) console.log(` - ${file}`);

  if (dryRun) {
    console.log("\nDry run: no files were changed.");
    return;
  }

  const files = [...versions.keys(), CARGO_LOCK];
  const originals = new Map(files.map((file) => [file, read(file)]));
  const updates = new Map();
  updates.set(PACKAGE_JSON, replaceJsonVersion(originals.get(PACKAGE_JSON), version, PACKAGE_JSON));
  updates.set(TAURI_CONF, replaceJsonVersion(originals.get(TAURI_CONF), version, TAURI_CONF));
  for (const file of CARGO_MANIFESTS) {
    updates.set(file, replaceCargoVersion(originals.get(file), version, file));
  }
  updates.set(CARGO_LOCK, replaceLockVersions(originals.get(CARGO_LOCK), version));

  for (const [file, contents] of updates) write(file, contents);

  try {
    verifyVersions(version);
    run("cargo", [
      "metadata",
      "--locked",
      "--no-deps",
      "--format-version",
      "1",
      "--manifest-path",
      "src-tauri/Cargo.toml",
    ]);
  } catch (error) {
    for (const [file, contents] of originals) write(file, contents);
    fail(`${error.message}\nAll files were restored.`);
  }

  git(["add", ...files]);
  git(["commit", "-m", `chore(release): ${tag}`]);
  git(["tag", "-a", tag, "-m", `Release ${tag}`]);

  if (noPush) {
    console.log(`\nCreated commit and tag ${tag} locally (not pushed).`);
    return;
  }

  let hasOrigin = true;
  try {
    git(["remote", "get-url", "origin"]);
  } catch {
    hasOrigin = false;
  }
  if (!hasOrigin) fail(`No "origin" remote configured. Commit and tag ${tag} are local.`);

  git(["push", "--atomic", "origin", branch, tag]);
  console.log(`\nReleased ${tag} and pushed it to origin.`);
}

try {
  main();
} catch (error) {
  const details = error.stderr ? String(error.stderr).trim() : "";
  console.error(`\n${details || error.message}\n`);
  process.exit(1);
}
