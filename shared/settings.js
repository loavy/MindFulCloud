(function () {
  const YOUTUBE_PAGE_TYPES = ["home", "watch", "search", "channel"];
  const YOUTUBE_PAGE_DEFAULTS = {
    home: {
      hideRecommendations: false,
      hidePlaylists: false,
      hideComments: false,
      hideShorts: true,
    },
    watch: {
      hideRecommendations: true,
      hidePlaylists: false,
      hideComments: false,
      hideShorts: true,
    },
    search: {
      hideRecommendations: false,
      hidePlaylists: false,
      hideComments: false,
      hideShorts: true,
    },
    channel: {
      hideRecommendations: false,
      hidePlaylists: false,
      hideComments: false,
      hideShorts: true,
    },
  };

  const DEFAULT_SETTINGS = {
    enabled: true,
    preset: "custom",
    hidePromotedContent: false,
    youtube: {
      enabled: true,
      mode: "custom",
      hideRecommendations: true,
      hidePlaylists: false,
      hideComments: false,
      hideShorts: true,
      shortsInPlayer: true,
      safeMode: false,
      pages: YOUTUBE_PAGE_DEFAULTS,
      floatingSidebar: false,
      ambientLight: true,
      ambientLightFullscreen: false,
      ambientLightHome: false,
      autoResizeVideo: true,
      playerMaxWidth: 1200,
      playerTopSpacing: 24,
      ambientIntensity: 60,
      ambientSoftness: 80,
      videosPerRow: 4,
      progressColor: "#4cafef",
      scrubberColor: "#4cafef",
    },
    pinterest: {
      enabled: true,
      mode: "dark",
    },
    pausedSites: {},
  };

  const LEGACY_KEYS = [
    "youtubeMusic",
    "ytHideRec",
    "ytHideComments",
    "ytHideShorts",
    "ytHamburger",
    "ytProgressColor",
    "ytScrubberColor",
    "focusTimer",
    "ptDark",
  ];

  const SITE_CLASSES = [
    "mindful-youtube",
    "mindful-youtube-safe",
    "yt-hide-rec",
    "yt-hide-playlists",
    "yt-hide-comments",
    "yt-hide-shorts",
    "yt-watch-hide-rec",
    "yt-watch-hide-playlists",
    "yt-watch-hide-comments",
    "yt-home-hide-rec",
    "yt-float-menu",
    "yt-ambient-enabled",
    "yt-ambient-fullscreen-enabled",
    "yt-ambient-home-enabled",
    "yt-auto-resize",
    "yt-page-home",
    "yt-page-watch",
    "yt-page-search",
    "yt-page-channel",
    "mindful-pinterest",
    "pt-minimal",
    "pt-dark",
    "hide-promoted-content",
  ];

  const PRESETS = ["custom", "calm", "focus", "deep-focus"];
  const HEX_COLOR = /^#[0-9a-f]{6}$/iu;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function getDefaultSettings() {
    return clone(DEFAULT_SETTINGS);
  }

  function mergeObject(base, value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return base;
    }

    return { ...base, ...value };
  }

  function normalizeYouTubePage(page, value) {
    const normalized = { ...YOUTUBE_PAGE_DEFAULTS[page] };

    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return normalized;
    }

    for (const key of [
      "hideRecommendations",
      "hidePlaylists",
      "hideComments",
      "hideShorts",
    ]) {
      if (typeof value[key] === "boolean") normalized[key] = value[key];
    }

    return normalized;
  }

  function normalizeSettings(data = {}) {
    const settings = getDefaultSettings();

    if (typeof data.enabled === "boolean") settings.enabled = data.enabled;
    if (typeof data.preset === "string") settings.preset = data.preset;
    if (typeof data.hidePromotedContent === "boolean") {
      settings.hidePromotedContent = data.hidePromotedContent;
    }

    settings.pausedSites = mergeObject(settings.pausedSites, data.pausedSites);
    settings.youtube = mergeObject(settings.youtube, data.youtube);
    settings.pinterest = mergeObject(settings.pinterest, data.pinterest);

    settings.youtube.ambientLight = data.youtube?.ambientLight !== false;
    settings.youtube.ambientLightFullscreen =
      data.youtube?.ambientLightFullscreen === true;
    settings.youtube.ambientLightHome = data.youtube?.ambientLightHome === true;
    settings.youtube.autoResizeVideo = data.youtube?.autoResizeVideo !== false;
    settings.youtube.shortsInPlayer = data.youtube?.shortsInPlayer !== false;
    for (const [key, min, max] of [
      ["playerMaxWidth", 720, 1600],
      ["playerTopSpacing", 8, 64],
      ["ambientIntensity", 10, 100],
      ["ambientSoftness", 0, 100],
    ]) {
      const value = Number(settings.youtube[key]);
      settings.youtube[key] = Number.isFinite(value)
        ? Math.min(max, Math.max(min, Math.round(value)))
        : DEFAULT_SETTINGS.youtube[key];
    }

    if (!["minimal", "dark"].includes(settings.pinterest.mode)) {
      settings.pinterest.mode = "dark";
    }
    settings.youtube.videosPerRow = Math.min(
      8,
      Math.max(2, Number.parseInt(settings.youtube.videosPerRow, 10) || 4),
    );

    if (typeof data.ytHideRec === "boolean") {
      settings.youtube.hideRecommendations = data.ytHideRec;
    }
    if (typeof data.ytHideComments === "boolean") {
      settings.youtube.hideComments = data.ytHideComments;
    }
    if (typeof data.ytHideShorts === "boolean") {
      settings.youtube.hideShorts = data.ytHideShorts;
    }
    if (typeof data.ytHamburger === "boolean") {
      settings.youtube.floatingSidebar = data.ytHamburger;
    }
    if (typeof data.ytProgressColor === "string") {
      settings.youtube.progressColor = data.ytProgressColor;
    }
    if (typeof data.ytScrubberColor === "string") {
      settings.youtube.scrubberColor = data.ytScrubberColor;
    }
    if (typeof data.ptDark === "boolean") {
      settings.pinterest.mode = data.ptDark ? "dark" : "minimal";
    }

    settings.youtube.safeMode = data.youtube?.safeMode === true;

    // Stored values feed UI labels and CSS custom properties; keep them well-formed.
    if (!PRESETS.includes(settings.preset)) settings.preset = "custom";
    if (!PRESETS.includes(settings.youtube.mode)) settings.youtube.mode = "custom";
    for (const key of ["progressColor", "scrubberColor"]) {
      const color = settings.youtube[key];
      settings.youtube[key] =
        typeof color === "string" && HEX_COLOR.test(color)
          ? color.toLowerCase()
          : DEFAULT_SETTINGS.youtube[key];
    }
    for (const key of ["enabled", "floatingSidebar"]) {
      if (typeof settings.youtube[key] !== "boolean") {
        settings.youtube[key] = DEFAULT_SETTINGS.youtube[key];
      }
    }
    if (typeof settings.pinterest.enabled !== "boolean")
      settings.pinterest.enabled = true;
    settings.pausedSites = Object.fromEntries(
      Object.entries(settings.pausedSites).filter(
        ([host, paused]) => paused === true && typeof host === "string" && host,
      ),
    );

    const suppliedPages = data.youtube?.pages;
    const hasPageSettings =
      suppliedPages &&
      typeof suppliedPages === "object" &&
      !Array.isArray(suppliedPages) &&
      YOUTUBE_PAGE_TYPES.some((page) => suppliedPages[page]);

    settings.youtube.pages = {};
    for (const page of YOUTUBE_PAGE_TYPES) {
      settings.youtube.pages[page] = normalizeYouTubePage(
        page,
        hasPageSettings ? suppliedPages[page] : null,
      );
    }

    if (!hasPageSettings) {
      for (const page of YOUTUBE_PAGE_TYPES) {
        settings.youtube.pages[page].hideShorts = settings.youtube.hideShorts;
      }
      settings.youtube.pages.watch.hideRecommendations =
        settings.youtube.hideRecommendations;
      settings.youtube.pages.watch.hidePlaylists = settings.youtube.hidePlaylists;
      settings.youtube.pages.watch.hideComments = settings.youtube.hideComments;
    }

    return settings;
  }

  function isDomain(hostname, domain) {
    const normalized = String(hostname).toLowerCase().replace(/\.$/, "");
    return normalized === domain || normalized.endsWith(`.${domain}`);
  }

  function getCurrentSite(hostname = "") {
    if (isDomain(hostname, "music.youtube.com")) {
      return null;
    }
    if (isDomain(hostname, "youtube.com")) return "youtube";
    if (isDomain(hostname, "pinterest.com")) return "pinterest";
    return null;
  }

  function getYouTubePageType(urlOrPath = "/") {
    let pathname = String(urlOrPath || "/");

    try {
      pathname = new URL(pathname, "https://www.youtube.com").pathname;
    } catch {
      pathname = "/";
    }

    if (
      pathname === "/watch" ||
      pathname.startsWith("/shorts/") ||
      pathname.startsWith("/live/")
    ) {
      return "watch";
    }
    if (pathname === "/results") return "search";
    if (pathname.startsWith("/@") || /^\/(?:channel|c|user)\//u.test(pathname)) {
      return "channel";
    }
    return "home";
  }

  // "/shorts/<id>" -> "/watch?v=<id>", keeping a start time if one was shared.
  function getShortsWatchUrl(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    const match = parsed.pathname.match(/^\/shorts\/([\w-]{6,20})\/?$/u);
    if (!match) return null;
    const watch = new URL("/watch", parsed.origin);
    watch.searchParams.set("v", match[1]);
    const start = parsed.searchParams.get("t");
    if (start) watch.searchParams.set("t", start);
    return watch.href;
  }

  function isSitePaused(settings, hostname) {
    return Boolean(hostname && settings?.pausedSites?.[hostname]);
  }

  // Short toolbar label: "OFF" when globally disabled, "II" on a paused site.
  function getBadgeState(settings, hostname) {
    const site = getCurrentSite(hostname || "");
    if (!settings.enabled) return { text: "OFF", title: "MindFulCloud is off" };
    if (site && isSitePaused(settings, hostname)) {
      return { text: "II", title: `MindFulCloud is paused on ${hostname}` };
    }
    return { text: "", title: "MindFulCloud" };
  }

  globalThis.MindFulCloudSettings = {
    PRESETS,
    getBadgeState,
    getShortsWatchUrl,
    isSitePaused,
    LEGACY_KEYS,
    SITE_CLASSES,
    YOUTUBE_PAGE_TYPES,
    clone,
    getCurrentSite,
    getDefaultSettings,
    getYouTubePageType,
    normalizeSettings,
  };
})();
