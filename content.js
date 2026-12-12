const html = document.documentElement;
const settingsHelper = globalThis.MindFulCloudSettings;

const extensionApi =
  typeof browser !== "undefined"
    ? browser
    : typeof chrome !== "undefined"
      ? chrome
      : null;

const storage = extensionApi?.storage?.local;
const storageChanges = extensionApi?.storage?.onChanged;
const runtime = extensionApi?.runtime;
const temporaryReveals = new Set();

let activeSettings = settingsHelper.getDefaultSettings();
let activeUrl = location.href;
let appliedSettingsKey = "";
let settingsRevision = 0;
let preferencesLoaded = false;
let startupFullSnapshot = false;
const startupStorageChanges = new Map();
let startupDeadline = null;

function revealStartupPage() {
  clearTimeout(startupDeadline);
  html.classList.remove("mfc-loading-preferences");
}

// Hold only the first paint while local preferences arrive; always fail open.
if (
  document.readyState === "loading" &&
  settingsHelper.getCurrentSite(location.hostname)
) {
  html.classList.add("mfc-loading-preferences");
  startupDeadline = setTimeout(revealStartupPage, 120);
}
let observedWatchFlexy = null;
let playlistLayoutObserver = null;
let playlistLayoutTimer = null;
let ambientPlayer = null;
let ambientHost = null;
let ambientVideo = null;
let ambientMode = null;
let ambientLayer = null;
let ambientCanvas = null;
let ambientContext = null;
let ambientSampleCanvas = null;
let ambientSampleContext = null;
let ambientExtensionContext = null;
let ambientPlayerFill = null;
let ambientPlayerFillContext = null;
let ambientGeometry = null;
let ambientPaintedSoftness = -1;
let ambientBuffering = false;
let ambientPlayerObserver = null;
let ambientResizeObserver = null;
let ambientVisibilityObserver = null;
let ambientPlayerVisible = true;
let ambientPlayerFullscreenClass = false;
// Give a newly started video a moment to decode before the first light sample.
let ambientDeferUntil = 0;
const AMBIENT_SAMPLE_WIDTH = 192;
const AMBIENT_SAMPLE_HEIGHT = 108;
const AMBIENT_SAMPLE_INTERVAL = 66;
const AMBIENT_EXTENSION_WIDTH = 320;
const AMBIENT_EXTENSION_HEIGHT = 180;
const AMBIENT_EXTENSION_PADDING = 24;
let ambientFrame = 0;
let ambientLastDraw = 0;
let ambientSettleUntil = 0;
// Keep only the latest tiny texture in this tab's memory, never in storage.
let ambientHomeSample = null;
let observedMiniPlayer = null;
let miniPlayerObserver = null;
let ambientSyncTimer = null;
let playerWatch = null;
let playerWatchObserver = null;
let sizedWatch = null;
let sizedVideo = null;

function storageGet(keys = null) {
  if (!storage) return Promise.resolve({});

  try {
    const result = storage.get(keys);
    if (result && typeof result.then === "function") return result;
  } catch {
    // Chrome uses the callback form.
  }

  return new Promise((resolve) => {
    storage.get(keys, (data) => resolve(data || {}));
  });
}

function commitSiteClasses(classes) {
  for (const name of settingsHelper.SITE_CLASSES) {
    if (html.classList.contains(name) !== classes.has(name)) {
      html.classList.toggle(name, classes.has(name));
    }
  }
}

function setStyleProperty(element, name, value) {
  if (element.style.getPropertyValue(name) !== value)
    element.style.setProperty(name, value);
}

function applyYouTubeColors(settings = {}) {
  html.style.setProperty("--yt-progress-color", settings.progressColor || "#4cafef");
  html.style.setProperty("--yt-scrubber-color", settings.scrubberColor || "#4cafef");
  html.style.setProperty("--yt-videos-per-row", settings.videosPerRow || 4);
}

function stopYouTubeAmbientFrames() {
  if (ambientFrame) cancelAnimationFrame(ambientFrame);
  ambientFrame = 0;
}

function stopYouTubeAmbientLight() {
  stopYouTubeAmbientFrames();
  if (ambientMode === "watch") {
    window.removeEventListener("scroll", updateYouTubeAmbientGeometry);
  }
  ambientPlayerObserver?.disconnect();
  ambientPlayerObserver = null;
  ambientResizeObserver?.disconnect();
  ambientResizeObserver = null;
  ambientVisibilityObserver?.disconnect();
  ambientVisibilityObserver = null;
  ambientPlayerVisible = true;
  for (const event of ["playing", "pause", "seeked", "loadeddata"]) {
    ambientVideo?.removeEventListener(event, refreshYouTubeAmbientFrame);
  }
  ambientVideo?.removeEventListener("waiting", suspendYouTubeAmbientFrames);
  ambientVideo?.removeEventListener("seeking", suspendYouTubeAmbientFrames);
  ambientVideo?.removeEventListener("emptied", resetYouTubeAmbientFrame);
  ambientVideo?.removeEventListener("ended", hideYouTubeAmbientOnEnd);
  ambientLayer?.remove();
  ambientPlayerFill?.remove();
  ambientPlayer = null;
  ambientHost = null;
  ambientVideo = null;
  ambientMode = null;
  ambientLayer = null;
  ambientCanvas = null;
  ambientContext = null;
  ambientSampleCanvas = null;
  ambientSampleContext = null;
  ambientExtensionContext = null;
  ambientPlayerFill = null;
  ambientPlayerFillContext = null;
  ambientGeometry = null;
  ambientPaintedSoftness = -1;
  ambientBuffering = false;
  ambientLastDraw = 0;
  ambientSettleUntil = 0;
}

function isYouTubeAmbientFullscreen(player = ambientPlayer) {
  return Boolean(
    player?.matches(":fullscreen, .ytp-fullscreen") ||
    player?.closest("ytd-watch-flexy[fullscreen]"),
  );
}

function canRenderYouTubeAmbientLight() {
  return Boolean(
    ambientVideo?.isConnected &&
    !ambientBuffering &&
    !document.hidden &&
    ambientPlayerVisible &&
    (html.classList.contains("yt-page-watch") ||
      (html.classList.contains("yt-page-home") &&
        html.classList.contains("yt-ambient-home-enabled"))) &&
    html.classList.contains("yt-ambient-enabled") &&
    (!isYouTubeAmbientFullscreen() ||
      html.classList.contains("yt-ambient-fullscreen-enabled")),
  );
}

function updateYouTubeAmbientGeometry() {
  if (!ambientVideo?.videoWidth || !ambientPlayerVisible || ambientMode === "home")
    return;
  const surface = ambientLayer.getBoundingClientRect();
  const player = ambientPlayer.getBoundingClientRect();
  const video = ambientVideo.getBoundingClientRect();
  if (
    !surface.width ||
    !surface.height ||
    !player.width ||
    !player.height ||
    !video.width ||
    !video.height
  )
    return;

  // YouTube usually sizes the video element to the picture. When object-fit
  // adds bars inside that element, center the light on the contained picture.
  const ratio = ambientVideo.videoWidth / ambientVideo.videoHeight;
  const contained = getComputedStyle(ambientVideo).objectFit === "contain";
  const width = contained ? Math.min(video.width, video.height * ratio) : video.width;
  const height = contained ? Math.min(video.height, video.width / ratio) : video.height;
  const left = video.left + (video.width - width) / 2;
  const top = video.top + (video.height - height) / 2;
  const x = left - surface.left;
  const y = top - surface.top;
  const key = [
    surface.width,
    surface.height,
    x,
    y,
    width,
    height,
    player.left - surface.left,
    player.top - surface.top,
    player.width,
    player.height,
  ].join(",");
  if (key === ambientGeometry?.key) return;
  ambientGeometry = {
    key,
    width: surface.width,
    height: surface.height,
    x,
    y,
    pictureWidth: width,
    pictureHeight: height,
  };

  const fill = ambientPlayerFill || ambientLayer;
  const gap = [
    left - player.left,
    top - player.top,
    player.right - (left + width),
    player.bottom - (top + height),
  ];
  const hasBars = gap.some((edge) => edge > 1);
  const clipBox = ambientPlayerFill ? player : surface;
  if (hasBars) {
    // Keep the canvas out of the visible picture, including on videos whose
    // object-fit bars are inside the video element itself.
    const x1 = Math.max(0, left - clipBox.left);
    const y1 = Math.max(0, top - clipBox.top);
    const x2 = Math.min(clipBox.width, left + width - clipBox.left);
    const y2 = Math.min(clipBox.height, top + height - clipBox.top);
    fill.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x1}px ${y1}px, ${x1}px ${y2}px, ${x2}px ${y2}px, ${x2}px ${y1}px, ${x1}px ${y1}px)`;
  }
  if (ambientPlayerFill) {
    fill.hidden = !hasBars || !ambientPlayerFillContext;
    if (!fill.hidden) {
      const style = ambientPlayerFillContext.canvas.style;
      style.left = `${surface.left - player.left}px`;
      style.top = `${surface.top - player.top}px`;
      style.width = `${surface.width}px`;
      style.height = `${surface.height}px`;
    }
  } else {
    fill.style.visibility = hasBars ? "" : "hidden";
  }
  if (ambientLastDraw) paintYouTubeAmbientTexture();
}

function hideYouTubeAmbientOnEnd() {
  stopYouTubeAmbientFrames();
  ambientLayer?.classList.remove("is-ready");
  ambientPlayerFill?.classList.remove("is-ready");
}

function resetYouTubeAmbientFrame() {
  // Keep the previous video's light and blend into the next one instead of
  // fading the whole page out and back in between videos.
  suspendYouTubeAmbientFrames();
  ambientDeferUntil = performance.now() + 350;
}

function suspendYouTubeAmbientFrames() {
  ambientBuffering = true;
  stopYouTubeAmbientFrames();
}

function getYouTubeAmbientSlices(start, size, sourceSize, limit) {
  const end = start + size;
  const first = Math.min(-AMBIENT_EXTENSION_PADDING, start - size / 2);
  const last = Math.max(limit + AMBIENT_EXTENSION_PADDING, end + size / 2);
  const band = sourceSize * 0.28;
  return [
    { start: first, size: start - first, source: 0, length: band, flip: true },
    { start, size, source: 0, length: sourceSize, flip: false },
    { start: end, size: last - end, source: sourceSize - band, length: band, flip: true },
  ];
}

function paintYouTubeAmbientExtension(softness) {
  const context = ambientExtensionContext;
  const { width, height, x, y, pictureWidth, pictureHeight } = ambientGeometry;
  const scaleX = AMBIENT_EXTENSION_WIDTH / width;
  const scaleY = AMBIENT_EXTENSION_HEIGHT / height;
  const padding = AMBIENT_EXTENSION_PADDING;
  const columns = getYouTubeAmbientSlices(
    x * scaleX,
    pictureWidth * scaleX,
    AMBIENT_SAMPLE_WIDTH,
    AMBIENT_EXTENSION_WIDTH,
  );
  const rows = getYouTubeAmbientSlices(
    y * scaleY,
    pictureHeight * scaleY,
    AMBIENT_SAMPLE_HEIGHT,
    AMBIENT_EXTENSION_HEIGHT,
  );
  // Mirror a narrow band out from each edge. The stretch runs away from
  // the picture, so shapes and colors stay aligned along the edge.
  for (const column of columns) {
    for (const row of rows) {
      context.setTransform(
        column.flip ? -1 : 1,
        0,
        0,
        row.flip ? -1 : 1,
        padding + column.start + (column.flip ? column.size : 0),
        padding + row.start + (row.flip ? row.size : 0),
      );
      context.drawImage(
        ambientSampleCanvas,
        column.source,
        row.source,
        column.length,
        row.length,
        0,
        0,
        column.size,
        row.size,
      );
    }
  }
  ambientContext.filter = `blur(${0.8 + softness * 0.045}px) saturate(1.15) brightness(0.85)`;
  ambientContext.drawImage(context.canvas, -padding, -padding);
  if (ambientPlayerFill && !ambientPlayerFill.hidden) {
    // Reuse the page texture so the bands meet the light outside the player.
    ambientPlayerFillContext.drawImage(ambientCanvas, 0, 0);
  }
}

function paintYouTubeAmbientTexture() {
  if (!ambientContext || !ambientSampleCanvas) return false;
  const softness = activeSettings.youtube.ambientSoftness;
  if (ambientMode === "home") {
    // Home keeps the soft, full-page wash. Overscan keeps the blur clear of the edges.
    ambientContext.filter = `blur(${2 + softness * 0.14}px) saturate(1.15) brightness(0.85)`;
    ambientContext.drawImage(ambientSampleCanvas, -48, -27, 288, 162);
  } else {
    if (!ambientExtensionContext || !ambientGeometry) return false;
    paintYouTubeAmbientExtension(softness);
  }
  ambientContext.filter = "none";
  ambientPaintedSoftness = softness;
  return true;
}

function drawYouTubeAmbientFrame(now = performance.now()) {
  if (!canRenderYouTubeAmbientLight() || !ambientContext || !ambientSampleContext) return;
  if (ambientVideo.ended || ambientVideo.readyState < 2) return;
  if (now < ambientDeferUntil || now - ambientLastDraw < AMBIENT_SAMPLE_INTERVAL) return;
  try {
    // Watch follows the current frame closely. Home blends changes more slowly.
    const elapsed = ambientLastDraw ? now - ambientLastDraw : 0;
    const blendTime = ambientMode === "home" ? 450 : 140;
    ambientSampleContext.globalAlpha = ambientLastDraw
      ? 1 - Math.exp(-Math.min(elapsed, 100) / blendTime)
      : 1;
    ambientSampleContext.drawImage(
      ambientVideo,
      0,
      0,
      AMBIENT_SAMPLE_WIDTH,
      AMBIENT_SAMPLE_HEIGHT,
    );
    if (!paintYouTubeAmbientTexture()) return;
    ambientLayer.classList.add("is-ready");
    ambientPlayerFill?.classList.add("is-ready");
    ambientHomeSample = ambientSampleCanvas;
    ambientLastDraw = now;
  } catch {
    // Unsupported/protected video should leave the page's normal backdrop intact.
    ambientLayer.classList.remove("is-ready");
    ambientPlayerFill?.classList.remove("is-ready");
  } finally {
    ambientSampleContext.globalAlpha = 1;
  }
}

function startYouTubeAmbientFrames() {
  if (ambientFrame || !canRenderYouTubeAmbientLight() || ambientVideo.readyState < 2)
    return;
  const render = (now) => {
    ambientFrame = 0;
    if (!canRenderYouTubeAmbientLight()) return;
    drawYouTubeAmbientFrame(now);
    if (!ambientVideo.ended && (!ambientVideo.paused || now < ambientSettleUntil)) {
      ambientFrame = requestAnimationFrame(render);
    }
  };
  ambientFrame = requestAnimationFrame(render);
}

function refreshYouTubeAmbientFrame(event) {
  if (["playing", "loadeddata", "seeked"].includes(event?.type)) ambientBuffering = false;
  if (ambientVideo?.paused) stopYouTubeAmbientFrames();
  updateYouTubePlayerSize();
  updateYouTubeAmbientGeometry();
  if (
    ambientSampleCanvas &&
    ambientPaintedSoftness !== activeSettings.youtube.ambientSoftness
  ) {
    paintYouTubeAmbientTexture();
  }
  ambientSettleUntil = performance.now() + 1800;
  startYouTubeAmbientFrames();
}

function createYouTubeAmbientCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function mountYouTubeAmbientLayer(host, mode, sample = null) {
  document.getElementById("mfc-ambient-light-layer")?.remove();
  ambientMode = mode;
  ambientLayer = document.createElement("div");
  ambientLayer.id = "mfc-ambient-light-layer";
  ambientLayer.className =
    mode === "fullscreen" ? "is-fullscreen-background" : "is-page-background";
  ambientLayer.classList.toggle("is-home-background", mode === "home");
  ambientLayer.setAttribute("aria-hidden", "true");
  const width = mode === "home" ? AMBIENT_SAMPLE_WIDTH : AMBIENT_EXTENSION_WIDTH;
  const height = mode === "home" ? AMBIENT_SAMPLE_HEIGHT : AMBIENT_EXTENSION_HEIGHT;
  ambientCanvas = createYouTubeAmbientCanvas(width, height);
  ambientContext = ambientCanvas.getContext("2d", { alpha: false });
  ambientSampleCanvas =
    sample || createYouTubeAmbientCanvas(AMBIENT_SAMPLE_WIDTH, AMBIENT_SAMPLE_HEIGHT);
  ambientSampleContext = ambientSampleCanvas.getContext("2d", { alpha: false });
  ambientLayer.append(ambientCanvas);
  // Put the in-player light just above the video and below the controls.
  const afterVideo =
    ambientPlayer?.querySelector(":scope > .html5-video-container")?.nextSibling ?? null;
  host.insertBefore(ambientLayer, mode === "fullscreen" ? afterVideo : null);
  if (mode !== "home") {
    ambientExtensionContext = createYouTubeAmbientCanvas(
      width + AMBIENT_EXTENSION_PADDING * 2,
      height + AMBIENT_EXTENSION_PADDING * 2,
    ).getContext("2d", { alpha: false });
  }
  if (mode === "watch") {
    ambientPlayerFill = document.createElement("div");
    ambientPlayerFill.className = "mfc-ambient-player-fill";
    ambientPlayerFill.hidden = true;
    ambientPlayerFill.setAttribute("aria-hidden", "true");
    const fillCanvas = createYouTubeAmbientCanvas(width, height);
    ambientPlayerFillContext = fillCanvas.getContext("2d", { alpha: false });
    ambientPlayerFill.append(fillCanvas);
    ambientPlayer.insertBefore(ambientPlayerFill, afterVideo);
    window.addEventListener("scroll", updateYouTubeAmbientGeometry, { passive: true });
  }
}

function syncYouTubeAmbientLight() {
  const home =
    html.classList.contains("yt-page-home") &&
    html.classList.contains("yt-ambient-home-enabled");
  const enabled =
    html.classList.contains("yt-ambient-enabled") &&
    (html.classList.contains("yt-page-watch") || home);
  const miniPlayer = enabled && home ? document.querySelector("ytd-miniplayer") : null;
  if (observedMiniPlayer !== miniPlayer) {
    miniPlayerObserver?.disconnect();
    observedMiniPlayer = miniPlayer;
    if (miniPlayer) {
      miniPlayerObserver = new MutationObserver(() => scheduleYouTubePlayerSync(2));
      miniPlayerObserver.observe(miniPlayer, {
        attributes: true,
        attributeFilter: ["active", "hidden", "class", "style"],
        childList: true,
        subtree: true,
      });
    }
  }
  const miniRect = miniPlayer?.getBoundingClientRect();
  const visibleMiniPlayer =
    !miniPlayer?.hidden &&
    miniRect?.width > 0 &&
    miniRect?.height > 0 &&
    getComputedStyle(miniPlayer).visibility !== "hidden";
  const player = enabled
    ? home
      ? visibleMiniPlayer
        ? miniPlayer.querySelector("#movie_player")
        : null
      : document.querySelector("ytd-watch-flexy #movie_player")
    : null;
  const video = player?.querySelector("video.html5-main-video");
  if (enabled && home && !video) {
    // YouTube normally pauses/removes the player when returning to Home.
    // Reuse its last texture without retaining a video or running a draw loop.
    if (ambientVideo || !ambientLayer?.isConnected) {
      stopYouTubeAmbientLight();
      if (ambientHomeSample) {
        ambientHost = html;
        mountYouTubeAmbientLayer(html, "home", ambientHomeSample);
        if (paintYouTubeAmbientTexture()) ambientLayer.classList.add("is-ready");
      }
    }
    if (ambientPaintedSoftness !== activeSettings.youtube.ambientSoftness)
      paintYouTubeAmbientTexture();
    return Boolean(miniPlayer);
  }
  const fullscreen = isYouTubeAmbientFullscreen(player);
  const mode = fullscreen ? "fullscreen" : home ? "home" : "watch";
  const host = fullscreen ? player : html;
  if (
    !player ||
    !video ||
    (fullscreen && !html.classList.contains("yt-ambient-fullscreen-enabled"))
  ) {
    stopYouTubeAmbientLight();
    return !enabled || Boolean(player);
  }
  if (
    player === ambientPlayer &&
    host === ambientHost &&
    video === ambientVideo &&
    mode === ambientMode &&
    ambientLayer?.isConnected
  ) {
    refreshYouTubeAmbientFrame();
    return true;
  }
  stopYouTubeAmbientLight();
  ambientPlayer = player;
  ambientHost = host;
  ambientVideo = video;
  ambientBuffering = video.readyState < 2;
  mountYouTubeAmbientLayer(host, mode);
  for (const event of ["playing", "pause", "seeked", "loadeddata"]) {
    video.addEventListener(event, refreshYouTubeAmbientFrame);
  }
  video.addEventListener("waiting", suspendYouTubeAmbientFrames);
  video.addEventListener("seeking", suspendYouTubeAmbientFrames);
  video.addEventListener("emptied", resetYouTubeAmbientFrame);
  video.addEventListener("ended", hideYouTubeAmbientOnEnd);
  // React only to a swapped video element or a fullscreen change. The player's
  // controls, captions and progress bar change constantly and are ignored.
  ambientPlayerFullscreenClass = player.classList.contains("ytp-fullscreen");
  const observeVideoContainer = () => {
    const container = video.closest(".html5-video-container");
    if (container && container !== player) {
      ambientPlayerObserver.observe(container, { childList: true });
    }
  };
  ambientPlayerObserver = new MutationObserver(() => {
    const fullscreenClass = player.classList.contains("ytp-fullscreen");
    if (
      player.querySelector("video.html5-main-video") !== ambientVideo ||
      fullscreenClass !== ambientPlayerFullscreenClass
    ) {
      ambientPlayerFullscreenClass = fullscreenClass;
      scheduleYouTubePlayerSync();
    }
  });
  ambientPlayerObserver.observe(player, {
    attributes: true,
    attributeFilter: ["class"],
    childList: true,
  });
  observeVideoContainer();
  ambientResizeObserver = new ResizeObserver(updateYouTubeAmbientGeometry);
  ambientResizeObserver.observe(player);
  ambientResizeObserver.observe(video);
  if (!fullscreen && typeof IntersectionObserver === "function") {
    // Pause sampling while the player is scrolled out of view (e.g. reading comments).
    ambientVisibilityObserver = new IntersectionObserver((entries) => {
      const visible = entries.at(-1).isIntersecting;
      if (visible === ambientPlayerVisible) return;
      ambientPlayerVisible = visible;
      if (visible) refreshYouTubeAmbientFrame();
      else stopYouTubeAmbientFrames();
    });
    ambientVisibilityObserver.observe(player);
  }
  ambientDeferUntil = video.currentTime < 0.5 ? performance.now() + 350 : 0;
  refreshYouTubeAmbientFrame();
  return true;
}

function updateYouTubePlayerSize() {
  const watch = document.querySelector("ytd-watch-flexy");
  const enabled =
    html.classList.contains("yt-auto-resize") &&
    html.classList.contains("yt-watch-hide-rec") &&
    !watch?.hasAttribute("theater") &&
    !isYouTubeAmbientFullscreen(watch?.querySelector("#movie_player"));
  if (sizedWatch && (sizedWatch !== watch || !enabled)) {
    sizedWatch.style.removeProperty("--mfc-player-width");
    sizedWatch.style.removeProperty("--mfc-player-ratio");
    sizedWatch = null;
  }
  if (!enabled || !watch) return;
  const video = watch.querySelector("video.html5-main-video");
  const ratio = Math.min(
    21 / 9,
    Math.max(9 / 16, video?.videoWidth / video?.videoHeight || 16 / 9),
  );
  // Let CSS resolve the viewport constraint without a synchronous layout read.
  const width = `min(${activeSettings.youtube.playerMaxWidth}px, calc(max(160px, calc(100vh - 222px - var(--mfc-player-top-spacing, 24px))) * ${ratio}))`;
  setStyleProperty(watch, "--mfc-player-width", width);
  setStyleProperty(watch, "--mfc-player-ratio", String(ratio));
  sizedWatch = watch;
}

function scheduleYouTubePlayerSync(attempts = 20) {
  clearTimeout(ambientSyncTimer);
  if (settingsHelper.getCurrentSite(location.hostname) !== "youtube") return;
  let remaining = typeof attempts === "number" ? attempts : 20;
  const sync = () => {
    updateYouTubePlayerSize();
    const watch = document.querySelector("ytd-watch-flexy");
    if (watch !== playerWatch) {
      playerWatchObserver?.disconnect();
      playerWatch = watch;
      if (watch) {
        playerWatchObserver = new MutationObserver(() => scheduleYouTubePlayerSync(2));
        playerWatchObserver.observe(watch, {
          attributes: true,
          attributeFilter: ["theater", "fullscreen", "video-id", "is-two-columns_"],
        });
      }
    }
    const video = watch?.querySelector("video.html5-main-video");
    if (video !== sizedVideo) {
      sizedVideo?.removeEventListener("loadedmetadata", scheduleYouTubePlayerSync);
      sizedVideo?.removeEventListener("resize", scheduleYouTubePlayerSync);
      sizedVideo = video;
      sizedVideo?.addEventListener("loadedmetadata", scheduleYouTubePlayerSync);
      sizedVideo?.addEventListener("resize", scheduleYouTubePlayerSync);
    }
    const settled = syncYouTubeAmbientLight();
    if (
      (!settled || (html.classList.contains("yt-page-watch") && !video)) &&
      --remaining > 0
    ) {
      ambientSyncTimer = setTimeout(sync, 150);
    }
  };
  ambientSyncTimer = setTimeout(sync, 0);
}

function containsYouTubePlaylistPanel(node) {
  if (!(node instanceof Element)) return false;

  return (
    node.matches("ytd-playlist-panel-renderer, yt-playlist-panel-renderer, #playlist") ||
    !!node.querySelector(
      "ytd-playlist-panel-renderer, yt-playlist-panel-renderer, #playlist",
    )
  );
}

let observedPlaylistTargets = [];

function observeYouTubePlaylistLayout(watchFlexy) {
  // The playlist only lives in the sidebar or below the video. Watching just those
  // keeps the player's constant DOM updates (captions, controls) out of this work.
  const columns = [
    watchFlexy?.querySelector("#secondary"),
    watchFlexy?.querySelector("#below"),
  ];
  const targets = !watchFlexy ? [] : columns.every(Boolean) ? columns : [watchFlexy];
  if (
    observedWatchFlexy === watchFlexy &&
    targets.length === observedPlaylistTargets.length &&
    targets.every((target, index) => target === observedPlaylistTargets[index])
  ) {
    return;
  }

  playlistLayoutObserver?.disconnect();
  playlistLayoutObserver = null;
  observedWatchFlexy = watchFlexy;
  observedPlaylistTargets = targets;

  if (!watchFlexy || typeof MutationObserver === "undefined") return;

  playlistLayoutObserver = new MutationObserver((mutations) => {
    const playlistChanged = mutations.some((mutation) =>
      [...mutation.addedNodes, ...mutation.removedNodes].some(
        containsYouTubePlaylistPanel,
      ),
    );

    if (playlistChanged) scheduleYouTubePlaylistPlacement(3);
  });
  for (const target of targets) {
    playlistLayoutObserver.observe(target, { childList: true, subtree: true });
  }
}

function syncYouTubePlaylistPlacement() {
  if (settingsHelper.getCurrentSite(location.hostname) !== "youtube") return true;

  const shouldStackPlaylist =
    html.classList.contains("mindful-youtube") &&
    html.classList.contains("yt-watch-hide-rec") &&
    !html.classList.contains("yt-watch-hide-playlists");
  const watchFlexy =
    document.querySelector("ytd-watch-flexy[video-id]") ||
    document.querySelector("ytd-watch-flexy");
  observeYouTubePlaylistLayout(shouldStackPlaylist ? watchFlexy : null);
  if (!watchFlexy) return html.classList.contains("yt-page-watch") ? false : true;

  const playlistRenderer = watchFlexy.querySelector(
    "ytd-playlist-panel-renderer, yt-playlist-panel-renderer",
  );
  const playlistPanel = playlistRenderer?.closest("#playlist") || playlistRenderer;
  if (!playlistPanel) return true;

  const below = watchFlexy.querySelector("#below");
  const secondaryInner = watchFlexy.querySelector("#secondary-inner");

  if (shouldStackPlaylist) {
    if (!below) return false;

    playlistPanel.setAttribute("data-mindful-playlist-stacked", "");
    if (playlistPanel.parentElement !== below) below.prepend(playlistPanel);
    return true;
  }

  if (!playlistPanel.hasAttribute("data-mindful-playlist-stacked")) return true;

  if (watchFlexy.hasAttribute("is-two-columns_")) {
    if (!secondaryInner) return false;
    if (playlistPanel.parentElement !== secondaryInner) {
      secondaryInner.prepend(playlistPanel);
    }
    playlistPanel.removeAttribute("data-mindful-playlist-stacked");
    return true;
  }

  if (watchFlexy.hasAttribute("is-single-column")) {
    playlistPanel.removeAttribute("data-mindful-playlist-stacked");
    return true;
  }

  return false;
}

function syncYouTubeHomeState() {
  const existing = document.getElementById("mfc-home-state");
  const showState =
    html.classList.contains("mindful-youtube") &&
    html.classList.contains("yt-home-hide-rec");
  const home = document.querySelector('ytd-browse[page-subtype="home"]');
  if (!showState || !home) {
    existing?.remove();
    // Only keep retrying while Home is the page we expect to appear.
    return !(showState && html.classList.contains("yt-page-home"));
  }
  if (existing?.parentElement === home) return true;
  existing?.remove();
  const section = document.createElement("section");
  section.id = "mfc-home-state";
  section.className = "mfc-home-state";
  section.setAttribute("aria-label", "MindFulCloud quiet home");
  const mark = document.createElement("span");
  mark.className = "mfc-home-mark";
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 32 32");
  icon.setAttribute("width", "32");
  icon.setAttribute("height", "32");
  const cloud = document.createElementNS("http://www.w3.org/2000/svg", "path");
  cloud.setAttribute("d", "M9 23h14a6 6 0 0 0 .5-12A8 8 0 0 0 8 13a5 5 0 0 0 1 10Z");
  cloud.setAttribute("fill", "none");
  cloud.setAttribute("stroke", "currentColor");
  cloud.setAttribute("stroke-width", "1.5");
  icon.append(cloud);
  mark.append(icon);
  mark.setAttribute("aria-hidden", "true");
  const title = document.createElement("h2");
  title.textContent = "A little room to focus.";
  const copy = document.createElement("p");
  copy.textContent =
    "Your home feed is taking a break. Search for something you love, or catch up with your subscriptions.";
  const actions = document.createElement("div");
  actions.className = "mfc-home-actions";
  const subscriptions = document.createElement("a");
  subscriptions.href = "/feed/subscriptions";
  subscriptions.textContent = "Open subscriptions";
  const reveal = document.createElement("button");
  reveal.type = "button";
  reveal.textContent = "Show feed once";
  reveal.addEventListener("click", () => {
    temporaryReveals.add("recommendations");
    applySettings(activeSettings);
    document
      .querySelector('ytd-masthead input[name="search_query"], ytd-searchbox input')
      ?.focus();
  });
  actions.append(subscriptions, reveal);
  section.append(mark, title, copy, actions);
  home.append(section);
  return true;
}

function scheduleYouTubePlaylistPlacement(attempts = 20) {
  if (settingsHelper.getCurrentSite(location.hostname) !== "youtube") return;

  clearTimeout(playlistLayoutTimer);
  let remaining = Math.max(1, attempts);

  const run = () => {
    const homeSettled = syncYouTubeHomeState();
    const playlistSettled = syncYouTubePlaylistPlacement();
    const settled = homeSettled && playlistSettled;
    remaining -= 1;
    playlistLayoutTimer = !settled && remaining > 0 ? setTimeout(run, 100) : null;
  };

  playlistLayoutTimer = setTimeout(run, 0);
}

function shouldOpenShortsInPlayer(settings = activeSettings) {
  return Boolean(
    settings.enabled &&
    settingsHelper.getCurrentSite(location.hostname) === "youtube" &&
    !settings.pausedSites?.[location.hostname] &&
    settings.youtube.enabled &&
    settings.youtube.shortsInPlayer &&
    !temporaryReveals.has("shorts"),
  );
}

function applySettings(settings = {}) {
  const normalized = settingsHelper.normalizeSettings(settings);
  const site = settingsHelper.getCurrentSite(location.hostname);
  const page = settingsHelper.getYouTubePageType(location.href);
  const paused = normalized.pausedSites?.[location.hostname];
  const key = JSON.stringify([normalized, location.href, page, [...temporaryReveals]]);
  activeSettings = normalized;
  if (key === appliedSettingsKey) return;
  appliedSettingsKey = key;
  const classes = new Set();
  const addClassWhen = (condition, name) => {
    if (condition) classes.add(name);
  };

  if (normalized.enabled && site && !paused) {
    addClassWhen(normalized.hidePromotedContent, "hide-promoted-content");
    if (shouldOpenShortsInPlayer(normalized)) {
      const watchUrl = settingsHelper.getShortsWatchUrl(location.href);
      // Leave the endless Shorts feed for the same video in the regular player.
      if (watchUrl) {
        location.replace(watchUrl);
        return;
      }
    }
    if (site === "youtube" && normalized.youtube.enabled) {
      const pageSettings = normalized.youtube.pages[page];
      const safeMode = normalized.youtube.safeMode;
      classes.add(safeMode ? "mindful-youtube-safe" : "mindful-youtube");
      classes.add(`yt-page-${page}`);
      addClassWhen(
        pageSettings.hideRecommendations && !temporaryReveals.has("recommendations"),
        "yt-hide-rec",
      );
      addClassWhen(
        pageSettings.hidePlaylists && !temporaryReveals.has("playlists"),
        "yt-hide-playlists",
      );
      addClassWhen(
        pageSettings.hideComments && !temporaryReveals.has("comments"),
        "yt-hide-comments",
      );
      addClassWhen(
        pageSettings.hideShorts && !temporaryReveals.has("shorts"),
        "yt-hide-shorts",
      );
      // Page-anchored copies of the rules: CSS scopes them to each page's own
      // element, so they stay correct while YouTube swaps pages after the URL.
      const { watch, home } = normalized.youtube.pages;
      const revealed = (feature) => temporaryReveals.has(feature);
      addClassWhen(
        watch.hideRecommendations && !revealed("recommendations"),
        "yt-watch-hide-rec",
      );
      addClassWhen(
        watch.hidePlaylists && !revealed("playlists"),
        "yt-watch-hide-playlists",
      );
      addClassWhen(watch.hideComments && !revealed("comments"), "yt-watch-hide-comments");
      addClassWhen(
        home.hideRecommendations && !revealed("recommendations"),
        "yt-home-hide-rec",
      );
      if (!safeMode) {
        addClassWhen(normalized.youtube.floatingSidebar, "yt-float-menu");
        addClassWhen(normalized.youtube.autoResizeVideo, "yt-auto-resize");
        applyYouTubeColors(normalized.youtube);
      }
      addClassWhen(normalized.youtube.ambientLight, "yt-ambient-enabled");
      addClassWhen(
        normalized.youtube.ambientLightFullscreen,
        "yt-ambient-fullscreen-enabled",
      );
      addClassWhen(normalized.youtube.ambientLightHome, "yt-ambient-home-enabled");
    }
    if (site === "pinterest" && normalized.pinterest.enabled) {
      classes.add("mindful-pinterest");
      addClassWhen(normalized.pinterest.mode === "minimal", "pt-minimal");
      addClassWhen(normalized.pinterest.mode === "dark", "pt-dark");
    }
  }

  setStyleProperty(
    html,
    "--mfc-ambient-opacity",
    String(normalized.youtube.ambientIntensity / 100),
  );
  setStyleProperty(
    html,
    "--mfc-player-max-width",
    `${normalized.youtube.playerMaxWidth}px`,
  );
  setStyleProperty(
    html,
    "--mfc-player-top-spacing",
    `${normalized.youtube.playerTopSpacing}px`,
  );
  commitSiteClasses(classes);
  if (!classes.has("yt-ambient-enabled")) {
    stopYouTubeAmbientLight();
    miniPlayerObserver?.disconnect();
    observedMiniPlayer = null;
  }
  updateYouTubePlayerSize();
  scheduleYouTubePlayerSync();
  scheduleYouTubePlaylistPlacement();
}

async function loadSettings() {
  try {
    const data = await storageGet(null);
    return settingsHelper.normalizeSettings(data);
  } catch (error) {
    console.error("MindFulCloud storage error:", error);
    return settingsHelper.getDefaultSettings();
  }
}

async function init() {
  const revision = settingsRevision;
  try {
    const settings = await loadSettings();
    if (revision === settingsRevision) applySettings(settings);
    else if (!startupFullSnapshot) {
      for (const [name, value] of startupStorageChanges) {
        if (value === undefined) delete settings[name];
        else settings[name] = value;
      }
      applySettings(settings);
    }
  } finally {
    preferencesLoaded = true;
    startupStorageChanges.clear();
    revealStartupPage();
  }
}

runtime?.onMessage?.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "UPDATE_SETTINGS") {
    if (!preferencesLoaded) startupFullSnapshot = true;
    settingsRevision += 1;
    applySettings(msg.settings || {});
    revealStartupPage();
  }

  if (
    msg?.type === "TEMPORARY_REVEAL" &&
    ["recommendations", "playlists", "comments", "shorts"].includes(msg.feature) &&
    settingsHelper.getCurrentSite(location.hostname) === "youtube"
  ) {
    temporaryReveals.add(msg.feature);
    applySettings(activeSettings);
    sendResponse?.({ ok: true });
  }

  if (
    msg?.type === "GET_TEMPORARY_REVEALS" &&
    settingsHelper.getCurrentSite(location.hostname) === "youtube"
  ) {
    sendResponse?.({ features: [...temporaryReveals] });
  }
});

storageChanges?.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  const next = { ...activeSettings };
  let changed = false;
  for (const name of Object.keys(settingsHelper.getDefaultSettings())) {
    if (!Object.prototype.hasOwnProperty.call(changes, name)) continue;
    if (!preferencesLoaded) startupStorageChanges.set(name, changes[name].newValue);
    if (changes[name].newValue === undefined) delete next[name];
    else next[name] = changes[name].newValue;
    changed = true;
  }
  if (!changed) return;
  settingsRevision += 1;
  applySettings(next);
  revealStartupPage();
});

function watchYouTubeNavigation() {
  const handleNavigation = () => {
    if (location.href === activeUrl) return;
    activeUrl = location.href;
    // "Show Shorts once" lasts while you keep swiping through Shorts.
    const keepShorts =
      temporaryReveals.has("shorts") && settingsHelper.getShortsWatchUrl(location.href);
    temporaryReveals.clear();
    if (keepShorts) temporaryReveals.add("shorts");
    applySettings(activeSettings);
  };

  document.addEventListener("yt-navigate-start", () => {
    stopYouTubeAmbientFrames();
    queueMicrotask(handleNavigation);
  });
  document.addEventListener("yt-navigate-finish", () => {
    handleNavigation();
    scheduleYouTubePlayerSync(3);
    scheduleYouTubePlaylistPlacement(3);
  });
  document.addEventListener("fullscreenchange", () => scheduleYouTubePlayerSync());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopYouTubeAmbientFrames();
    else refreshYouTubeAmbientFrame();
  });
  document.addEventListener("yt-page-data-updated", () => {
    handleNavigation();
    scheduleYouTubePlayerSync();
    scheduleYouTubePlaylistPlacement();
  });
  // Catch Shorts links before YouTube's router opens the swipe feed.
  document.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!shouldOpenShortsInPlayer()) return;
      const link = event.target?.closest?.('a[href*="/shorts/"]');
      const watchUrl = link && settingsHelper.getShortsWatchUrl(link.href);
      if (!watchUrl) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      location.assign(watchUrl);
    },
    true,
  );
  window.addEventListener("popstate", handleNavigation);
  window.addEventListener("hashchange", handleNavigation);
  window.addEventListener("resize", () => {
    scheduleYouTubePlayerSync(3);
    scheduleYouTubePlaylistPlacement(10);
  });
}

init();
watchYouTubeNavigation();
