// MindFulCloud background: toolbar badge state and the pause-site keyboard shortcut.
// Chrome runs this as a service worker; Firefox loads shared/settings.js first.
if (!globalThis.MindFulCloudSettings && typeof importScripts === "function") {
  importScripts("shared/settings.js");
}

const settingsHelper = globalThis.MindFulCloudSettings;
const api = globalThis.browser ?? globalThis.chrome;
const BADGE_COLORS = { OFF: "#68746c", II: "#a2473d" };

function hostOf(url) {
  try {
    const parsed = new URL(url);
    return /^https?:$/u.test(parsed.protocol) ? parsed.hostname : null;
  } catch {
    return null;
  }
}

async function readSettings() {
  try {
    return settingsHelper.normalizeSettings((await api.storage.local.get(null)) || {});
  } catch {
    return settingsHelper.getDefaultSettings();
  }
}

async function paintBadge(tab, settings) {
  if (!tab?.id || tab.id < 0) return;
  const state = settingsHelper.getBadgeState(settings, hostOf(tab.url));
  try {
    await api.action.setBadgeText({ tabId: tab.id, text: state.text });
    await api.action.setTitle({ tabId: tab.id, title: state.title });
    if (state.text) {
      const color = BADGE_COLORS[state.text];
      await api.action.setBadgeBackgroundColor({ tabId: tab.id, color });
      await api.action.setBadgeTextColor?.({ tabId: tab.id, color: "#ffffff" });
    }
  } catch {
    // The tab may have closed between the query and the update.
  }
}

async function refreshAllBadges() {
  const settings = await readSettings();
  let tabs = [];
  try {
    tabs = await api.tabs.query({});
  } catch {
    return;
  }
  await Promise.all(tabs.map((tab) => paintBadge(tab, settings)));
}

async function toggleSitePause(tab) {
  const host = hostOf(tab?.url);
  if (!host || !settingsHelper.getCurrentSite(host)) return;
  const settings = await readSettings();
  if (!settings.enabled) return;
  const pausedSites = { ...settings.pausedSites };
  if (pausedSites[host]) delete pausedSites[host];
  else pausedSites[host] = true;
  // The content script and popup both react to this storage change.
  await api.storage.local.set({ pausedSites });
}

api.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && (changes.enabled || changes.pausedSites)) {
    refreshAllBadges();
  }
});

api.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
  // Firefox clears per-tab badge values on navigation, so repaint as pages load.
  if (changeInfo.url || changeInfo.status) {
    paintBadge(tab, await readSettings());
  }
});

api.commands?.onCommand.addListener(async (command, tab) => {
  if (command !== "toggle-site-pause") return;
  const target =
    tab?.url !== undefined
      ? tab
      : (await api.tabs.query({ active: true, currentWindow: true }))[0];
  await toggleSitePause(target);
});

api.runtime.onInstalled.addListener(refreshAllBadges);
api.runtime.onStartup?.addListener(refreshAllBadges);
