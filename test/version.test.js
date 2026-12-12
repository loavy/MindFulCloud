const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const expectedVersion = "7.15.1";

function readJson(file) {
  return JSON.parse(readFileSync(path.join(root, file), "utf8"));
}

test(`release metadata consistently reports version ${expectedVersion}`, () => {
  assert.equal(readJson("package.json").version, expectedVersion);
  assert.equal(readJson("package-lock.json").version, expectedVersion);
  assert.equal(readJson("package-lock.json").packages[""].version, expectedVersion);

  for (const manifest of [
    "manifest.json",
    "manifest.chrome.json",
    "manifest.firefox.json",
  ]) {
    assert.equal(readJson(manifest).version, expectedVersion, manifest);
  }

  const readme = readFileSync(path.join(root, "README.md"), "utf8");
  assert.ok(readme.includes(`alt="Version ${expectedVersion}"`), "README badge alt text");
  assert.ok(readme.includes(`badge/version-${expectedVersion}-`), "README badge URL");
});

test("browser packages exclude Music and reference only existing assets", () => {
  const { existsSync } = require("node:fs");
  for (const file of ["manifest.json", "manifest.chrome.json", "manifest.firefox.json"]) {
    const manifest = readJson(file);
    assert.ok(!manifest.host_permissions.includes("*://*.youtube.com/*"));
    for (const script of manifest.content_scripts) {
      assert.ok(script.exclude_matches.includes("*://music.youtube.com/*"));
      assert.ok(!script.matches.includes("*://*.youtube.com/*"));
      for (const asset of [...script.js, ...script.css]) {
        assert.ok(existsSync(path.join(root, asset)), asset);
        assert.ok(!asset.includes("youtube-music"));
      }
    }
  }
});
