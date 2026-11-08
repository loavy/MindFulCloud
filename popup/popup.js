document.addEventListener("DOMContentLoaded", async () => {
  const api =
    typeof browser !== "undefined"
      ? browser
      : typeof chrome !== "undefined"
        ? chrome
        : null;

  const settingsHelper = globalThis.MindFulCloudSettings;
  if (!api || !settingsHelper) return;

  const usingPromiseApi = typeof browser !== "undefined" && api === browser;
  const elements = {
    currentSiteHint: document.getElementById("currentSiteHint"),
    currentSiteName: document.getElementById("currentSiteName"),
    currentSitePanel: document.getElementById("currentSitePanel"),
    masterStatus: document.getElementById("masterStatus"),
    saveState: document.getElementById("saveState"),
    accessBanner: document.getElementById("accessBanner"),
    grantAccess: document.getElementById("grantAccess"),
    shortcutHint: document.getElementById("shortcutHint"),
    presetBadge: document.getElementById("presetBadge"),
    presetDescription: document.getElementById("presetDescription"),
    globalPreset: document.getElementById("globalPreset"),
    hidePromotedContent: document.getElementById("hidePromotedContent"),
    masterEnabled: document.getElementById("masterEnabled"),
    ptMode: document.getElementById("ptMode"),
    resetSettings: document.getElementById("resetSettings"),
    siteLabel: document.getElementById("siteLabel"),
    sitePaused: document.getElementById("sitePaused"),
    statusMessage: document.getElementById("statusMessage"),
    ytAutoResizeVideo: document.getElementById("ytAutoResizeVideo"),
    ytPlayerMaxWidth: document.getElementById("ytPlayerMaxWidth"),
    ytPlayerTopSpacing: document.getElementById("ytPlayerTopSpacing"),
    ytPlayerTopSpacingValue: document.getElementById("ytPlayerTopSpacingValue"),
    ytResizeHint: document.getElementById("ytResizeHint"),
    ytAmbientIntensity: document.getElementById("ytAmbientIntensity"),
    ytAmbientIntensityValue: document.getElementById("ytAmbientIntensityValue"),
    ytAmbientSoftness: document.getElementById("ytAmbientSoftness"),
    ytAmbientSoftnessValue: document.getElementById("ytAmbientSoftnessValue"),
    ytAmbientLight: document.getElementById("ytAmbientLight"),
    ytAmbientLightFullscreen: document.getElementById("ytAmbientLightFullscreen"),
    ytAmbientLightHome: document.getElementById("ytAmbientLightHome"),
    ytHideComments: document.getElementById("ytHideComments"),
    ytHidePlaylists: document.getElementById("ytHidePlaylists"),
    ytHideRec: document.getElementById("ytHideRec"),
    ytHideRecHint: document.getElementById("ytHideRecHint"),
    ytHideRecLabel: document.getElementById("ytHideRecLabel"),
    ytHideShorts: document.getElementById("ytHideShorts"),
    ytHamburger: document.getElementById("ytHamburger"),
    ytMode: document.getElementById("ytMode"),
    ytPageHint: document.getElementById("ytPageHint"),
    ytPageScope: document.getElementById("ytPageScope"),
    ytProgressColor: document.getElementById("ytProgressColor"),
    ytProgressHex: document.getElementById("ytProgressHex"),
    ytSafeMode: document.getElementById("ytSafeMode"),
    ytShortsInPlayer: document.getElementById("ytShortsInPlayer"),
    ytScrubberColor: document.getElementById("ytScrubberColor"),
    ytScrubberHex: document.getElementById("ytScrubberHex"),
    ytShowCommentsOnce: document.getElementById("ytShowCommentsOnce"),
    ytShowPlaylistsOnce: document.getElementById("ytShowPlaylistsOnce"),
    ytShowRecommendationsOnce: document.getElementById("ytShowRecommendationsOnce"),
    ytShowShortsOnce: document.getElementById("ytShowShortsOnce"),
    ytVideosPerRow: document.getElementById("ytVideosPerRow"),
  };

  let currentHost = null;
  let currentTabId = null;
  let currentUrl = null;
  let currentSite = null;
  let currentYouTubePage = null;
  let currentSettings = settingsHelper.getDefaultSettings();
  let selectedYouTubePage = null;
  let siteCardsInitialized = false;
  let youtubePageDraft = settingsHelper.clone(currentSettings.youtube.pages);
  const temporaryReveals = new Set();

  function callApi(method, args = []) {
    if (usingPromiseApi) {
      return Promise.resolve(method(...args));
    }

    return new Promise((resolve, reject) => {
      method(...args, (result) => {
        const error = api.runtime?.lastError;
        if (error) {
          reject(new Error(error.message));
          return;
        }
        resolve(result);
      });
    });
  }

  const storage = {
    get: () =>
      callApi(api.storage.local.get.bind(api.storage.local), [null]).then(
        (data) => data || {},
      ),
    remove: (keys) => callApi(api.storage.local.remove.bind(api.storage.local), [keys]),
    set: (data) => callApi(api.storage.local.set.bind(api.storage.local), [data]),
  };

  function showStatus(text) {
    elements.statusMessage.textContent = text;
    clearTimeout(showStatus.timeout);
    showStatus.timeout = setTimeout(() => {
      elements.statusMessage.textContent = "";
    }, 2600);
  }

  async function getCurrentTabContext() {
    try {
      const tabs = await callApi(api.tabs.query.bind(api.tabs), [
        { active: true, currentWindow: true },
      ]);
      const tab = tabs?.[0];
      if (!tab?.url) return { host: null, id: null, url: null };

      return {
        host: new URL(tab.url).hostname,
        id: tab.id || null,
        url: tab.url,
      };
    } catch {
      return { host: null, id: null, url: null };
    }
  }

  async function sendSettingsToActiveTab(settings) {
    try {
      const tabs = await callApi(api.tabs.query.bind(api.tabs), [
        { active: true, currentWindow: true },
      ]);
      if (!tabs?.[0]?.id) return;
      await callApi(api.tabs.sendMessage.bind(api.tabs), [
        tabs[0].id,
        { type: "UPDATE_SETTINGS", settings },
      ]);
    } catch {
      // Browser pages and unsupported sites may not have a content script.
    }
  }

  let saveQueue = Promise.resolve();
  let saveRevision = 0;

  function persistSettings(settings, message = "Settings saved") {
    const snapshot = settingsHelper.normalizeSettings(settings);
    const revision = ++saveRevision;
    updateUI(snapshot);
    elements.saveState.textContent = "Saving...";
    elements.saveState.dataset.state = "saving";
    saveQueue = saveQueue.then(async () => {
      try {
        await storage.set(snapshot);
        await storage.remove(settingsHelper.LEGACY_KEYS);
        await sendSettingsToActiveTab(snapshot);
        if (revision === saveRevision) {
          elements.saveState.textContent = "All changes saved";
          elements.saveState.dataset.state = "saved";
          showStatus(message);
        }
      } catch {
        if (revision === saveRevision) {
          elements.saveState.textContent = "Changes not saved";
          elements.saveState.dataset.state = "error";
          showStatus("Couldn't save. Change a setting to try again.");
        }
      }
    });
    return saveQueue;
  }

  function setSiteCardExpanded(card, expanded) {
    const toggle = card.querySelector(".site-card-toggle");
    card.classList.toggle("collapsed", !expanded);
    toggle?.setAttribute("aria-expanded", String(expanded));
  }

  function initializeSiteCards() {
    if (siteCardsInitialized) return;

    const initiallyExpanded = currentSite;
    const activeCard = document.querySelector(`.site-card[data-site="${currentSite}"]`);
    if (activeCard) activeCard.parentElement.prepend(activeCard);
    document.querySelectorAll(".site-card").forEach((card) => {
      setSiteCardExpanded(card, card.dataset.site === initiallyExpanded);
    });
    siteCardsInitialized = true;
  }

  const youtubePageUi = {
    home: {
      hint: "Control recommendations and Shorts on the Home feed.",
      recommendationLabel: "Hide home feed",
      recommendationHint: "Remove recommended videos from Home",
      visibleRules: ["recommendations", "shorts"],
    },
    watch: {
      hint: "Tune suggestions and playlists independently on the watch page.",
      recommendationLabel: "Hide recommendations",
      recommendationHint: "Suggested videos only — playlists stay available",
      visibleRules: ["recommendations", "playlists", "comments", "shorts"],
    },
    search: {
      hint: "Keep Shorts out of YouTube search results.",
      recommendationLabel: "Hide recommendations",
      recommendationHint: "Suggested videos in search",
      visibleRules: ["shorts"],
    },
    channel: {
      hint: "Choose whether Shorts appear on channel pages.",
      recommendationLabel: "Hide recommendations",
      recommendationHint: "Suggested videos on channels",
      visibleRules: ["shorts"],
    },
  };

  function saveSelectedYouTubePage() {
    if (!selectedYouTubePage) return;

    youtubePageDraft[selectedYouTubePage] = {
      ...youtubePageDraft[selectedYouTubePage],
      hideRecommendations: elements.ytHideRec.checked,
      hidePlaylists: elements.ytHidePlaylists.checked,
      hideComments: elements.ytHideComments.checked,
      hideShorts: elements.ytHideShorts.checked,
    };
  }

  function loadYouTubePage(page) {
    const normalizedPage = settingsHelper.YOUTUBE_PAGE_TYPES.includes(page)
      ? page
      : "home";
    const pageSettings = youtubePageDraft[normalizedPage];
    const ui = youtubePageUi[normalizedPage];

    selectedYouTubePage = normalizedPage;
    elements.ytPageScope.value = normalizedPage;
    elements.ytPageHint.textContent = ui.hint;
    elements.ytHideRecLabel.textContent = ui.recommendationLabel;
    elements.ytHideRecHint.textContent = ui.recommendationHint;
    elements.ytHideRec.checked = pageSettings.hideRecommendations;
    elements.ytHidePlaylists.checked = pageSettings.hidePlaylists;
    elements.ytHideComments.checked = pageSettings.hideComments;
    elements.ytHideShorts.checked = pageSettings.hideShorts;

    document.querySelectorAll(".youtube-rule").forEach((row) => {
      row.hidden = !ui.visibleRules.includes(row.dataset.youtubeRule);
    });
  }

  function updateYouTubeLayoutControls() {
    const safeMode = elements.ytSafeMode.checked;
    const youtubeCard = document.querySelector('[data-site="youtube"]');
    const layoutInputs = [
      elements.ytHamburger,
      elements.ytVideosPerRow,
      elements.ytProgressColor,
      elements.ytProgressHex,
      elements.ytScrubberColor,
      elements.ytScrubberHex,
      elements.ytAutoResizeVideo,
      elements.ytPlayerTopSpacing,
    ];

    youtubeCard.classList.toggle("safe-mode", safeMode);
    layoutInputs.forEach((input) => {
      input.disabled = safeMode;
    });
    elements.ytPlayerMaxWidth.disabled = safeMode || !elements.ytAutoResizeVideo.checked;
    const ambientDisabled = !elements.ytAmbientLight.checked;
    elements.ytAmbientIntensity.disabled = ambientDisabled;
    elements.ytAmbientSoftness.disabled = ambientDisabled;
    elements.ytAmbientLightFullscreen.disabled = ambientDisabled;
    elements.ytAmbientLightHome.disabled = ambientDisabled;
    document
      .getElementById("ambientOptions")
      .classList.toggle("is-disabled", ambientDisabled);
    elements.ytResizeHint.textContent = safeMode
      ? "Turn off compatibility mode in Appearance to adjust the layout."
      : !youtubePageDraft.watch.hideRecommendations
        ? "Hide Watch recommendations in Focus rules to use automatic sizing."
        : "Fits the window with space for the video title and controls.";
  }

  function updateShowOnceControls() {
    const buttons = {
      comments: elements.ytShowCommentsOnce,
      playlists: elements.ytShowPlaylistsOnce,
      recommendations: elements.ytShowRecommendationsOnce,
      shorts: elements.ytShowShortsOnce,
    };
    const propertyNames = {
      comments: "hideComments",
      playlists: "hidePlaylists",
      recommendations: "hideRecommendations",
      shorts: "hideShorts",
    };
    const relevantFeatures = {
      home: ["recommendations", "shorts"],
      watch: ["recommendations", "playlists", "comments", "shorts"],
      search: ["shorts"],
      channel: ["shorts"],
    };
    const pageSettings = currentYouTubePage
      ? currentSettings.youtube.pages[currentYouTubePage]
      : null;
    const extensionActive =
      currentSite === "youtube" &&
      currentSettings.enabled &&
      currentSettings.youtube.enabled &&
      !currentSettings.pausedSites?.[currentHost];

    for (const [feature, button] of Object.entries(buttons)) {
      const relevant = relevantFeatures[currentYouTubePage]?.includes(feature);
      const hidden = pageSettings?.[propertyNames[feature]];
      const revealed = temporaryReveals.has(feature);

      button.disabled = !extensionActive || !relevant || !hidden || revealed;
      button.classList.toggle("revealed", revealed);
      button.title = revealed
        ? "Already revealed for this page"
        : hidden && relevant
          ? `Show ${feature} until this tab navigates or reloads`
          : `${feature[0].toUpperCase()}${feature.slice(1)} are not hidden here`;
    }

    elements.ytShowRecommendationsOnce.textContent =
      currentYouTubePage === "home" ? "Home feed" : "Recommendations";
  }

  async function showYouTubeFeatureOnce(feature) {
    if (!currentTabId) return;

    try {
      await callApi(api.tabs.sendMessage.bind(api.tabs), [
        currentTabId,
        { type: "TEMPORARY_REVEAL", feature },
      ]);
      temporaryReveals.add(feature);
      updateShowOnceControls();
      showStatus(`${feature[0].toUpperCase()}${feature.slice(1)} shown once`);
    } catch {
      showStatus("Reload the YouTube tab and try again");
    }
  }

  async function loadTemporaryRevealState() {
    if (currentSite !== "youtube" || !currentTabId) return;

    try {
      const response = await callApi(api.tabs.sendMessage.bind(api.tabs), [
        currentTabId,
        { type: "GET_TEMPORARY_REVEALS" },
      ]);
      for (const feature of response?.features || []) {
        temporaryReveals.add(feature);
      }
      updateShowOnceControls();
    } catch {
      // A newly installed or reloaded extension may need the YouTube tab refreshed.
    }
  }

  function updateCurrentSiteUi() {
    document
      .querySelectorAll(".site-card")
      .forEach((card) =>
        card.classList.toggle("active", card.dataset.site === currentSite),
      );

    document.body.classList.toggle("has-current-site", !!currentSite);
    elements.masterStatus.textContent = currentSettings.enabled ? "Enabled" : "Off";
    const paused =
      !currentSettings.enabled ||
      !!currentSettings.pausedSites?.[currentHost] ||
      (currentSite && !currentSettings[currentSite].enabled);
    elements.currentSitePanel.classList.toggle("paused", !!paused);
    if (!currentSite) {
      elements.currentSitePanel.classList.add("unsupported");
      elements.currentSiteName.textContent = "A quieter web is one tab away";
      elements.currentSiteHint.textContent =
        "Choose a platform below, or open a supported site.";
      elements.siteLabel.textContent = currentSettings.enabled
        ? "Ready when you are"
        : "Extension is off";
      elements.sitePaused.checked = false;
      elements.sitePaused.disabled = true;
      initializeSiteCards();
      updateShowOnceControls();
      return;
    }

    elements.currentSitePanel.classList.remove("unsupported");
    elements.currentSiteName.textContent = currentHost;
    elements.currentSiteHint.textContent = paused
      ? "Your settings are kept for when you resume."
      : "Your preferences are active on this site.";
    const siteNames = {
      pinterest: "Pinterest",
      youtube: "YouTube",
    };
    elements.siteLabel.textContent = !currentSettings.enabled
      ? "Extension is off"
      : `${siteNames[currentSite]} ${paused ? "paused" : "active"}`;
    elements.sitePaused.disabled = !currentSettings.enabled;
    elements.sitePaused.checked = !!currentSettings.pausedSites?.[currentHost];
    initializeSiteCards();
    updateShowOnceControls();
  }

  function applyYouTubeMode(mode) {
    elements.ytMode.value = mode;

    if (!["calm", "focus", "deep-focus"].includes(mode)) return;

    const focused = mode !== "calm";
    for (const page of settingsHelper.YOUTUBE_PAGE_TYPES) {
      youtubePageDraft[page] = {
        ...youtubePageDraft[page],
        hideRecommendations: page === "watch" || (page === "home" && focused),
        hidePlaylists: false,
        hideComments: page === "watch" && focused,
        hideShorts: true,
      };
    }

    elements.ytHamburger.checked = mode === "deep-focus";
    loadYouTubePage(selectedYouTubePage || currentYouTubePage || "home");
  }

  function applyPreset(name) {
    elements.globalPreset.value = name;

    if (name === "calm") {
      applyYouTubeMode("calm");
      elements.ptMode.value = "minimal";
    }

    if (name === "focus") {
      applyYouTubeMode("focus");
      elements.ptMode.value = "dark";
    }

    if (name === "deep-focus") {
      applyYouTubeMode("deep-focus");
      elements.ptMode.value = "dark";
    }
  }

  function setCustomPreset() {
    elements.globalPreset.value = "custom";
  }

  function buildSettings() {
    saveSelectedYouTubePage();
    const watchPage = youtubePageDraft.watch;

    return settingsHelper.normalizeSettings({
      enabled: elements.masterEnabled.checked,
      preset: elements.globalPreset.value,
      hidePromotedContent: elements.hidePromotedContent.checked,
      youtube: {
        enabled: true,
        mode: elements.ytMode.value,
        hideRecommendations: watchPage.hideRecommendations,
        hidePlaylists: watchPage.hidePlaylists,
        hideComments: watchPage.hideComments,
        hideShorts: watchPage.hideShorts,
        shortsInPlayer: elements.ytShortsInPlayer.checked,
        safeMode: elements.ytSafeMode.checked,
        ambientLight: elements.ytAmbientLight.checked,
        ambientLightFullscreen: elements.ytAmbientLightFullscreen.checked,
        ambientLightHome: elements.ytAmbientLightHome.checked,
        autoResizeVideo: elements.ytAutoResizeVideo.checked,
        playerMaxWidth: Number(elements.ytPlayerMaxWidth.value),
        playerTopSpacing: Number(elements.ytPlayerTopSpacing.value),
        ambientIntensity: Number(elements.ytAmbientIntensity.value),
        ambientSoftness: Number(elements.ytAmbientSoftness.value),
        pages: settingsHelper.clone(youtubePageDraft),
        floatingSidebar: elements.ytHamburger.checked,
        videosPerRow: Number(elements.ytVideosPerRow.value),
        progressColor: elements.ytProgressHex.value,
        scrubberColor: elements.ytScrubberHex.value,
      },
      pinterest: {
        enabled: true,
        mode: elements.ptMode.value,
      },
      pausedSites: { ...(currentSettings.pausedSites || {}) },
    });
  }

  function syncColorPair(colorInput, hexInput, value) {
    const color = /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "#4cafef";
    colorInput.value = color;
    hexInput.value = color;
  }

  function updateUI(settings) {
    currentSettings = settingsHelper.normalizeSettings(settings);
    const visibleSettings = currentSettings;

    elements.masterEnabled.checked = visibleSettings.enabled;
    elements.globalPreset.value = visibleSettings.preset;
    elements.hidePromotedContent.checked = visibleSettings.hidePromotedContent;
    elements.ytMode.value = visibleSettings.youtube.mode;
    elements.ytSafeMode.checked = visibleSettings.youtube.safeMode;
    elements.ytShortsInPlayer.checked = visibleSettings.youtube.shortsInPlayer;
    elements.ytAmbientLight.checked = visibleSettings.youtube.ambientLight;
    elements.ytAmbientLightFullscreen.checked =
      visibleSettings.youtube.ambientLightFullscreen;
    elements.ytAmbientLightHome.checked = visibleSettings.youtube.ambientLightHome;
    elements.ytAutoResizeVideo.checked = visibleSettings.youtube.autoResizeVideo;
    elements.ytPlayerMaxWidth.value = String(visibleSettings.youtube.playerMaxWidth);
    if (!elements.ytPlayerMaxWidth.value) {
      const width = visibleSettings.youtube.playerMaxWidth;
      elements.ytPlayerMaxWidth.add(new Option(`${width} px`, String(width)));
      elements.ytPlayerMaxWidth.value = String(width);
    }
    elements.ytPlayerTopSpacing.value = visibleSettings.youtube.playerTopSpacing;
    elements.ytAmbientIntensity.value = visibleSettings.youtube.ambientIntensity;
    elements.ytAmbientSoftness.value = visibleSettings.youtube.ambientSoftness;
    updateRangeOutputs();
    youtubePageDraft = settingsHelper.clone(visibleSettings.youtube.pages);
    loadYouTubePage(
      selectedYouTubePage || currentYouTubePage || elements.ytPageScope.value,
    );
    elements.ytHamburger.checked = visibleSettings.youtube.floatingSidebar;
    elements.ytVideosPerRow.value = visibleSettings.youtube.videosPerRow;
    elements.ptMode.value = visibleSettings.pinterest.mode;
    syncColorPair(
      elements.ytProgressColor,
      elements.ytProgressHex,
      visibleSettings.youtube.progressColor,
    );
    syncColorPair(
      elements.ytScrubberColor,
      elements.ytScrubberHex,
      visibleSettings.youtube.scrubberColor,
    );

    const presetNames = {
      custom: "Custom",
      calm: "Calm",
      focus: "Focus",
      "deep-focus": "Deep focus",
    };
    const descriptions = {
      custom: "Your own balance, fine-tuned below.",
      calm: "Keep your home feed. Clear away Shorts and video suggestions.",
      focus: "Hide distracting YouTube feeds and comments.",
      "deep-focus": "Focus settings, with a floating YouTube sidebar.",
    };
    elements.presetBadge.textContent = presetNames[visibleSettings.preset];
    elements.presetDescription.textContent = descriptions[visibleSettings.preset];
    document.querySelectorAll("[data-preset]").forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.preset === visibleSettings.preset),
      );
    });
    const modeDescriptions = {
      pinterest: {
        minimal: "A light canvas, rounded pins, and fewer suggestions.",
        dark: "A softer dark canvas for browsing your inspiration.",
      },
    };
    document.querySelectorAll("[data-mode-description]").forEach((element) => {
      const site = element.dataset.modeDescription;
      element.textContent = modeDescriptions[site][visibleSettings[site].mode];
    });
    updateYouTubeLayoutControls();
    updateCurrentSiteUi();
  }

  async function loadSettings() {
    const raw = await storage.get();
    currentSettings = settingsHelper.normalizeSettings(raw);
    updateUI(currentSettings);
  }

  async function saveFromUi(message) {
    await persistSettings(buildSettings(), message);
  }

  function updateRangeOutputs() {
    elements.ytPlayerTopSpacingValue.value = `${elements.ytPlayerTopSpacing.value} px`;
    elements.ytAmbientIntensityValue.value = `${elements.ytAmbientIntensity.value}%`;
    elements.ytAmbientSoftnessValue.value = `${elements.ytAmbientSoftness.value}%`;
  }

  function selectYouTubeTab(tab, focus = false) {
    document.querySelectorAll("[data-youtube-tab]").forEach((button) => {
      const selected = button === tab;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      document.getElementById(button.getAttribute("aria-controls")).hidden = !selected;
    });
    if (focus) tab.focus();
  }

  function wireEvents() {
    const tabs = [...document.querySelectorAll("[data-youtube-tab]")];
    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => selectYouTubeTab(tab));
      tab.addEventListener("keydown", (event) => {
        const next =
          event.key === "ArrowRight"
            ? (index + 1) % tabs.length
            : event.key === "ArrowLeft"
              ? (index + tabs.length - 1) % tabs.length
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? tabs.length - 1
                  : -1;
        if (next < 0) return;
        event.preventDefault();
        selectYouTubeTab(tabs[next], true);
      });
    });
    [
      elements.ytPlayerTopSpacing,
      elements.ytAmbientIntensity,
      elements.ytAmbientSoftness,
    ].forEach((input) => input.addEventListener("input", updateRangeOutputs));
    document.querySelectorAll("[data-preset]").forEach((button) => {
      button.addEventListener("click", async () => {
        applyPreset(button.dataset.preset);
        await saveFromUi("Preset applied across your platforms");
      });
    });
    document.querySelectorAll(".site-card-toggle").forEach((toggle) => {
      toggle.addEventListener("click", () => {
        const card = toggle.closest(".site-card");
        setSiteCardExpanded(card, card.classList.contains("collapsed"));
      });
    });

    elements.globalPreset.addEventListener("change", async () => {
      applyPreset(elements.globalPreset.value);
      await saveFromUi("Preset applied");
    });

    [elements.ptMode].forEach((select) => {
      select.addEventListener("change", async () => {
        setCustomPreset();
        await saveFromUi();
      });
    });

    elements.ytMode.addEventListener("change", async () => {
      applyYouTubeMode(elements.ytMode.value);
      setCustomPreset();
      await saveFromUi();
    });

    elements.ytPageScope.addEventListener("change", () => {
      saveSelectedYouTubePage();
      loadYouTubePage(elements.ytPageScope.value);
    });

    [
      elements.hidePromotedContent,
      elements.masterEnabled,
      elements.ytHideComments,
      elements.ytHidePlaylists,
      elements.ytHideRec,
      elements.ytHideShorts,
      elements.ytShortsInPlayer,
      elements.ytHamburger,
      elements.ytSafeMode,
      elements.ytAmbientLight,
      elements.ytAmbientLightFullscreen,
      elements.ytAmbientLightHome,
      elements.ytAutoResizeVideo,
      elements.ytPlayerMaxWidth,
      elements.ytPlayerTopSpacing,
      elements.ytAmbientIntensity,
      elements.ytAmbientSoftness,
      elements.ytVideosPerRow,
    ].forEach((input) => {
      input.addEventListener("change", async () => {
        if (input === elements.ytSafeMode) updateYouTubeLayoutControls();
        // Global switches are not part of a preset, so they keep the chosen preset.
        const presetIndependent = [
          elements.masterEnabled,
          elements.hidePromotedContent,
          elements.ytShortsInPlayer,
        ].includes(input);
        if (!presetIndependent) {
          elements.ytMode.value = "custom";
          setCustomPreset();
        }
        await saveFromUi();
      });
    });

    elements.ytShowRecommendationsOnce.addEventListener("click", () =>
      showYouTubeFeatureOnce("recommendations"),
    );
    elements.ytShowPlaylistsOnce.addEventListener("click", () =>
      showYouTubeFeatureOnce("playlists"),
    );
    elements.ytShowCommentsOnce.addEventListener("click", () =>
      showYouTubeFeatureOnce("comments"),
    );
    elements.ytShowShortsOnce.addEventListener("click", () =>
      showYouTubeFeatureOnce("shorts"),
    );

    elements.sitePaused.addEventListener("change", async () => {
      if (!currentHost) return;
      currentSettings.pausedSites = { ...(currentSettings.pausedSites || {}) };
      if (elements.sitePaused.checked) {
        currentSettings.pausedSites[currentHost] = true;
      } else {
        delete currentSettings.pausedSites[currentHost];
      }
      await persistSettings(buildSettings(), "Site pause updated");
    });

    [
      [elements.ytProgressColor, elements.ytProgressHex],
      [elements.ytScrubberColor, elements.ytScrubberHex],
    ].forEach(([colorInput, hexInput]) => {
      colorInput.addEventListener("input", () => {
        hexInput.value = colorInput.value;
      });
      colorInput.addEventListener("change", async () => {
        hexInput.value = colorInput.value;
        setCustomPreset();
        await saveFromUi();
      });

      hexInput.addEventListener("change", async () => {
        if (!/^#[0-9a-f]{6}$/i.test(hexInput.value)) {
          syncColorPair(colorInput, hexInput, colorInput.value);
          showStatus("Use a color like #4cafef");
          return;
        }
        colorInput.value = hexInput.value.toLowerCase();
        hexInput.value = hexInput.value.toLowerCase();
        setCustomPreset();
        await saveFromUi();
      });
    });

    // Firefox popups cannot show blocking dialogs; ask for a second click instead.
    const resetLabel = elements.resetSettings.textContent;
    let resetArmedTimer = null;
    const disarmReset = () => {
      clearTimeout(resetArmedTimer);
      resetArmedTimer = null;
      elements.resetSettings.textContent = resetLabel;
      elements.resetSettings.classList.remove("armed");
      elements.resetSettings.removeAttribute("aria-describedby");
    };
    elements.resetSettings.addEventListener("click", async () => {
      if (!resetArmedTimer) {
        elements.resetSettings.textContent = "Click again to reset";
        elements.resetSettings.classList.add("armed");
        showStatus("Click Reset again to restore every default");
        resetArmedTimer = setTimeout(disarmReset, 4000);
        return;
      }
      disarmReset();
      selectedYouTubePage = currentYouTubePage;
      await persistSettings(settingsHelper.getDefaultSettings(), "Settings reset");
    });
    elements.resetSettings.addEventListener("blur", disarmReset);
  }

  // Firefox lets people decline or revoke host access; content scripts then never run.
  async function checkSiteAccess() {
    const origins = api.runtime?.getManifest?.()?.host_permissions;
    if (!api.permissions?.contains || !origins?.length) return;
    try {
      const granted = await callApi(api.permissions.contains.bind(api.permissions), [
        { origins },
      ]);
      elements.accessBanner.hidden = granted;
    } catch {
      elements.accessBanner.hidden = true;
    }
    elements.grantAccess.addEventListener("click", async () => {
      try {
        // Request directly inside the click so the browser sees a user gesture.
        const granted = await callApi(api.permissions.request.bind(api.permissions), [
          { origins },
        ]);
        elements.accessBanner.hidden = granted;
        showStatus(
          granted ? "Access allowed. Reload open tabs to apply." : "Access not granted",
        );
      } catch {
        showStatus("Couldn't request access. Try again from the add-ons page.");
      }
    });
  }

  async function showShortcutHint() {
    if (!api.commands?.getAll) return;
    try {
      const commands = await callApi(api.commands.getAll.bind(api.commands));
      const shortcut = commands?.find(
        (command) => command.name === "toggle-site-pause",
      )?.shortcut;
      if (!shortcut) return;
      elements.shortcutHint.textContent = "Pause site: ";
      const key = document.createElement("kbd");
      key.textContent = shortcut;
      elements.shortcutHint.append(key);
      elements.sitePaused.closest(".switch").title = `Pause this site (${shortcut})`;
    } catch {
      // Keyboard shortcuts are optional.
    }
  }

  const tabContext = await getCurrentTabContext();
  currentHost = tabContext.host;
  currentTabId = tabContext.id;
  currentUrl = tabContext.url;
  currentSite = settingsHelper.getCurrentSite(currentHost || "");
  currentYouTubePage =
    currentSite === "youtube"
      ? settingsHelper.getYouTubePageType(currentUrl || "/")
      : null;
  try {
    await loadSettings();
    wireEvents();
    await Promise.all([
      loadTemporaryRevealState(),
      checkSiteAccess(),
      showShortcutHint(),
    ]);
  } catch {
    document.querySelectorAll("input, select, button").forEach((control) => {
      control.disabled = true;
    });
    elements.masterStatus.textContent = "Unavailable";
    elements.saveState.textContent = "Couldn't load settings";
    elements.saveState.dataset.state = "error";
    showStatus("Couldn't load settings. Reopen the extension to try again.");
  }
});
