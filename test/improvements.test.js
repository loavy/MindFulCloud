const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

require("../shared/settings.js");

const root = path.join(__dirname, "..");
const settings = globalThis.MindFulCloudSettings;
const read = (file) => readFileSync(path.join(root, file), "utf8");

test("stored presets, modes, and colors are validated", () => {
  const normalized = settings.normalizeSettings({
    preset: "<script>",
    youtube: { mode: 42, progressColor: "red;}", scrubberColor: "#ABCDEF" },
    pausedSites: { "www.youtube.com": true, "m.youtube.com": "yes" },
  });
  assert.equal(normalized.preset, "custom");
  assert.equal(normalized.youtube.mode, "custom");
  assert.equal(normalized.youtube.progressColor, "#4cafef");
  assert.equal(normalized.youtube.scrubberColor, "#abcdef");
  assert.deepEqual(normalized.pausedSites, { "www.youtube.com": true });
});

test("badge state reflects global power and per-site pause", () => {
  const defaults = settings.getDefaultSettings();
  assert.equal(settings.getBadgeState(defaults, "www.youtube.com").text, "");
  assert.equal(
    settings.getBadgeState({ ...defaults, enabled: false }, "example.com").text,
    "OFF",
  );
  const paused = { ...defaults, pausedSites: { "www.youtube.com": true } };
  assert.equal(settings.getBadgeState(paused, "www.youtube.com").text, "II");
  assert.equal(settings.getBadgeState(paused, "www.pinterest.com").text, "");
});

test("each browser manifest declares a matching background and shortcut", () => {
  const chrome = JSON.parse(read("manifest.chrome.json"));
  const firefox = JSON.parse(read("manifest.firefox.json"));
  assert.equal(chrome.background.service_worker, "background.js");
  assert.deepEqual(firefox.background.scripts, ["shared/settings.js", "background.js"]);
  for (const manifest of [chrome, firefox]) {
    assert.ok(manifest.commands["toggle-site-pause"]);
    assert.deepEqual(Object.keys(manifest.icons), ["16", "32", "48", "128"]);
    for (const icon of Object.values(manifest.icons))
      assert.ok(existsSync(path.join(root, icon)));
  }
  assert.match(read("scripts/build-extension.ps1"), /"background\.js"/u);
});

test("the popup never relies on blocking dialogs Firefox cannot show", () => {
  assert.doesNotMatch(read("popup/popup.js"), /\b(?:confirm|alert|prompt)\(/u);
});

test("Pinterest dark mode defines every palette variable it uses", () => {
  const css = read("styles/pinterest/dark.css");
  const used = new Set([...css.matchAll(/var\((--pdt-[a-z0-9]+)\)/gu)].map((m) => m[1]));
  for (const name of used) assert.match(css, new RegExp(`${name}:`, "u"), name);
  assert.doesNotMatch(css, /::-(?:moz|ms)-scrollbar/u);
});

test("Shorts links map to the regular player and the option defaults on", () => {
  assert.equal(
    settings.getShortsWatchUrl("https://www.youtube.com/shorts/abcDEF12345?t=9"),
    "https://www.youtube.com/watch?v=abcDEF12345&t=9",
  );
  assert.equal(settings.getShortsWatchUrl("https://www.youtube.com/shorts/"), null);
  assert.equal(settings.getShortsWatchUrl("https://www.youtube.com/watch?v=x"), null);
  assert.equal(settings.normalizeSettings({}).youtube.shortsInPlayer, true);
  assert.equal(
    settings.normalizeSettings({ youtube: { shortsInPlayer: false } }).youtube
      .shortsInPlayer,
    false,
  );
  assert.match(read("popup/popup.html"), /id="ytShortsInPlayer"/u);
});

test("the Node builder ships the same files as the PowerShell builder", () => {
  const nodeItems = read("scripts/build.cjs").match(/const ITEMS = \[([^\]]+)\]/u)[1];
  const psItems = read("scripts/build-extension.ps1").match(/\$items = @\(([^)]+)\)/u)[1];
  assert.equal(nodeItems.replace(/\s/gu, ""), psItems.replace(/\s/gu, ""));
});
