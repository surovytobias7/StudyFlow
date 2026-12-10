// Build the Windows installer and publish it as a GitHub release.
// Installed copies of StudyFlow check that release feed and update themselves.
// Usage: bump "version" in package.json, commit and push, then `npm run release`.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const { version } = require(path.join(root, "package.json"));
const tag = "v" + version;
const run = (command, args, options = {}) =>
  execFileSync(command, args, {
    cwd: root,
    encoding: "utf8",
    // npm is a .cmd script on Windows; git and gh run without a shell so arguments stay intact.
    shell: command === "npm" && process.platform === "win32",
    ...options,
  });
const fail = (message) => {
  console.error("Release stopped: " + message);
  process.exit(1);
};

if (run("git", ["status", "--porcelain"]).trim())
  fail("commit or discard local changes first.");
const head = run("git", ["rev-parse", "HEAD"]).trim();
run("git", ["fetch", "--quiet", "origin"]);
if (!run("git", ["branch", "-r", "--contains", head]).trim())
  fail("push the current commit to GitHub first.");
let exists = true;
try {
  run("gh", ["release", "view", tag], { stdio: "ignore" });
} catch {
  exists = false;
}
if (exists)
  fail(`${tag} is already released. Raise "version" in package.json.`);

run("npm", ["run", "package:win"], { stdio: "inherit" });
const files = [
  "StudyFlow-Setup.exe",
  "StudyFlow-Setup.exe.blockmap",
  "latest.yml",
].map((name) => path.join(root, "release", name));
for (const file of files)
  if (!fs.existsSync(file)) fail("missing build output " + file);
if (!fs.readFileSync(files[2], "utf8").includes(`version: ${version}`))
  fail("release/latest.yml does not match package.json version.");

run(
  "gh",
  [
    "release",
    "create",
    tag,
    ...files,
    "--target",
    head,
    "--title",
    `StudyFlow ${version}`,
    "--generate-notes",
  ],
  { stdio: "inherit" },
);
console.log(
  `Published ${tag}. Download link: https://github.com/surovytobias7/StudyFlow/releases/latest/download/StudyFlow-Setup.exe`,
);
