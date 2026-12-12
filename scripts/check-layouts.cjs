const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Small representative DOM fixtures exercise layout invariants, not live-site selectors.
module.exports = async function checkLayouts({ cdp, evaluate, until, root, output }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  const css = manifest.content_scripts[0].css
    .map((file) => fs.readFileSync(path.join(root, file), "utf8").replace(/^\uFEFF/, ""))
    .join("\n");
  const helper = fs.readFileSync(path.join(root, "shared/settings.js"), "utf8");
  const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
  const viewport = (width) =>
    cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
  const computed = (selector, property) =>
    evaluate(
      `getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(property)}]`,
    );
  const rect = (selector) =>
    evaluate(
      `JSON.parse(JSON.stringify(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()))`,
    );
  const visible = (selector) =>
    evaluate(
      `!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length && getComputedStyle(document.querySelector(${JSON.stringify(selector)})).display !== 'none'`,
    );
  const noOverflow = async (label) =>
    assert.equal(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
      true,
      label,
    );
  const screenshot = async (name) => {
    const { data } = await cdp("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    fs.writeFileSync(path.join(output, `${name}.png`), Buffer.from(data, "base64"));
  };
  async function load(site, markup, baseline, page = "home", dark = false) {
    await viewport(1440);
    await cdp("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }],
    });
    const html = `<!doctype html><html ${dark ? "dark" : ""}><head><style>*{box-sizing:border-box}body{margin:0;font:15px system-ui;background:${dark ? "#0f0f0f" : "#fff"};color:${dark ? "#f1f1f1" : "#18221a"}}button,input{font:inherit}a{color:inherit} ${baseline}</style><style>${css}</style></head><body data-fixture="${site}">${markup}</body></html>`;
    await cdp("Page.navigate", {
      url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
    });
    await until(
      `document.readyState === 'complete' && document.body?.dataset.fixture === ${JSON.stringify(site)}`,
    );
    await evaluate(helper);
    await evaluate(
      `window.fixturePage=${JSON.stringify(page)}; MindFulCloudSettings.getCurrentSite = () => ${JSON.stringify(site)}; MindFulCloudSettings.getYouTubePageType = () => window.fixturePage; window.browser = {storage:{local:{get:async()=>({})}},runtime:{onMessage:{addListener:()=>{}}}};`,
    );
    await evaluate(content);
    await until(
      `document.documentElement.classList.contains(${JSON.stringify(`mindful-${site}`)})`,
    );
  }
  const youtubeBaseline = `ytd-app,ytd-browse,ytd-rich-grid-renderer,ytd-rich-item-renderer,ytd-rich-grid-media,ytd-thumbnail,ytd-watch-flexy,ytd-watch-metadata,ytd-comments,ytd-comment-thread-renderer,ytd-playlist-panel-renderer {display:block} #masthead-container{position:fixed;inset:0 0 auto;height:56px;z-index:10;background:inherit}ytd-masthead{display:flex;align-items:center;gap:24px;padding:0 24px}ytd-masthead input{width:min(50vw,540px);padding:8px 16px;border:1px solid #8885;border-radius:22px;background:transparent;color:inherit}#page-manager{padding-top:var(--ytd-masthead-height,56px);margin-left:180px}ytd-mini-guide-renderer{display:block;position:fixed;top:90px;left:20px;width:150px}nav a{display:block;padding:14px 8px;text-decoration:none}ytd-rich-grid-renderer>#contents{display:flex;flex-wrap:wrap;gap:20px}ytd-rich-item-renderer{width:calc((100% - (var(--ytd-rich-grid-items-per-row,4) - 1)*20px)/var(--ytd-rich-grid-items-per-row,4))}#thumbnail{display:block;aspect-ratio:16/9;background:linear-gradient(135deg,#718575,#c5cbb6);padding:24px;color:white;text-decoration:none}#details{padding:12px 0}#video-title{font-size:17px;text-decoration:none}#metadata-line{font-size:13px;margin-top:6px}#columns{display:flex;padding:24px;gap:24px}#primary{flex:1;min-width:0}#secondary{width:320px;flex-shrink:0}#player-container-outer{aspect-ratio:16/9;background:#15211b;color:white;position:relative}.ytp-chrome-controls{position:absolute;bottom:0;width:100%;padding:14px;opacity:1}#below{width:100%}#description{padding:16px}#playlist{padding:20px;background:#879b8317}#comments{padding:10px}#related{padding:20px;background:#aaa2}ytd-watch-flexy[theater] #primary,ytd-watch-flexy[fullscreen] #primary{max-width:100%}ytd-watch-flexy[theater] #player-container-outer,ytd-watch-flexy[fullscreen] #player-container-outer{border-radius:0} @media(max-width:1000px){#page-manager{margin-left:72px}ytd-mini-guide-renderer{width:56px;font-size:10px;left:8px}}@media(max-width:699px){#page-manager{margin-left:0}ytd-mini-guide-renderer{display:none}#columns{padding:12px;display:block}#secondary{width:100%}}`;
  const header = `<div id="masthead-container"><ytd-masthead><button id="guide-button" aria-label="Menu">☰</button><strong>YouTube</strong><input name="search_query" placeholder="Search" /></ytd-masthead></div><ytd-mini-guide-renderer><nav><a href="/">Home</a><a href="/feed/subscriptions">Subscriptions</a><a href="/feed/history">History</a></nav></ytd-mini-guide-renderer>`;
  const cards = [
    "A slower start to the day",
    "Small spaces, thoughtful design",
    "A walk through the mountains",
    "Making something by hand",
    "The art of paying attention",
    "A quiet afternoon",
  ]
    .map(
      (title, i) =>
        `<ytd-rich-item-renderer><ytd-rich-grid-media><ytd-thumbnail><a id="thumbnail" href="/watch?v=${i}" style="filter:hue-rotate(${i * 20}deg)">${String(i + 1).padStart(2, "0")}</a></ytd-thumbnail><div id="details"><a id="video-title" href="/watch?v=${i}">${title}</a><div id="metadata-line">Studio Notes · 24K views</div></div></ytd-rich-grid-media></ytd-rich-item-renderer>`,
    )
    .join("");
  const home = `<ytd-app>${header}<div id="page-manager"><ytd-browse page-subtype="home"><ytd-rich-grid-renderer><div id="header" class="ytd-rich-grid-renderer">Topics</div><div id="contents">${cards}</div></ytd-rich-grid-renderer></ytd-browse></div></ytd-app>`;
  for (const dark of [false, true]) {
    await load("youtube", home, youtubeBaseline, "home", dark);
    for (const [width, columns] of [
      [1440, 4],
      [1024, 3],
      [768, 2],
      [390, 1],
    ]) {
      await viewport(width);
      await evaluate(
        "applySettings({...activeSettings,youtube:{...activeSettings.youtube,videosPerRow:8}})",
      );
      const items = await evaluate(
        `Array.from(document.querySelectorAll('ytd-rich-item-renderer')).map(e=>({top:e.getBoundingClientRect().top,width:e.getBoundingClientRect().width}))`,
      );
      assert.equal(
        items.filter((item) => Math.abs(item.top - items[0].top) < 1).length,
        columns,
        `Grid at ${width}px`,
      );
      assert.ok(items[0].width >= 180, "Thumbnails stay readable");
      assert.ok(
        (await rect("ytd-rich-item-renderer")).top >=
          (await rect("#masthead-container")).bottom,
        "Header must not overlap cards",
      );
      await noOverflow(`YouTube at ${width}px`);
    }
    await viewport(1440);
    assert.equal(await visible("#guide-button"), true, "Menu remains available");
    await screenshot(`layout-youtube-home-${dark ? "dark" : "light"}`);
    await evaluate(
      `applySettings({...activeSettings,youtube:{...activeSettings.youtube,pages:{...activeSettings.youtube.pages,home:{...activeSettings.youtube.pages.home,hideRecommendations:true}}}})`,
    );
    await until(`!!document.getElementById('mfc-home-state')`);
    assert.equal(await visible("ytd-rich-grid-renderer"), false);
    await screenshot(`layout-youtube-quiet-${dark ? "dark" : "light"}`);
    await evaluate(`window.fixturePage='watch';applySettings(activeSettings)`);
    assert.equal(
      await visible("ytd-rich-grid-renderer"),
      false,
      "The home feed stays hidden while YouTube opens a video",
    );
    await evaluate(`window.fixturePage='home';applySettings(activeSettings)`);
    await evaluate(`document.querySelector('.mfc-home-actions button').click()`);
    await until(`!document.getElementById('mfc-home-state')`);
    assert.equal(await visible("ytd-rich-grid-renderer"), true);
    assert.equal(
      await evaluate("activeSettings.youtube.pages.home.hideRecommendations"),
      true,
      "Reveal keeps saved preferences",
    );
    await evaluate(`applySettings({...activeSettings,enabled:false})`);
    assert.equal(
      await computed("#page-manager", "marginLeft"),
      "180px",
      "Disable restores native navigation spacing",
    );
    assert.equal(
      await computed("#masthead-container", "borderRadius"),
      "0px",
      "Disable restores native masthead",
    );
  }
  const watch = `<ytd-app>${header}<div id="page-manager"><ytd-watch-flexy flexy video-id="test" is-two-columns_><div id="columns"><div id="primary"><div id="player-container-outer"><div id="movie_player" style="width:640px;height:360px"><div class="html5-video-container"><video class="html5-main-video" style="position:absolute;width:640px;height:360px;left:20px"></video></div><div class="ytp-chrome-controls"><button>Play</button> 0:00 / 12:45</div></div></div><div id="below"><ytd-watch-metadata><h1>A quieter way to spend your afternoon</h1><p>Studio Notes · Subscribe</p><div id="description">A few simple ideas for making room for what matters.</div></ytd-watch-metadata><ytd-comments id="comments"><ytd-comment-thread-renderer>A lovely reminder to slow down.</ytd-comment-thread-renderer></ytd-comments></div></div><div id="secondary"><div id="secondary-inner"><div id="playlist"><ytd-playlist-panel-renderer>Watch later · 12 videos</ytd-playlist-panel-renderer></div><div id="related">Recommended videos</div></div></div></div></ytd-watch-flexy></div></ytd-app>`;
  await load("youtube", watch, youtubeBaseline, "watch");
  await until(`document.querySelector('#playlist').parentElement.id === 'below'`);
  assert.equal(
    await computed(".ytp-chrome-controls", "opacity"),
    "1",
    "Keyboard controls must remain visible",
  );
  assert.equal(
    await visible("#secondary"),
    false,
    "Hidden recommendations leave no empty column",
  );
  assert.ok((await rect("#primary")).width > 900, "Watch player uses available space");
  assert.equal(
    await computed("video", "objectFit"),
    "contain",
    "Video preserves its aspect ratio",
  );
  assert.ok(
    Math.abs(
      (await rect("video")).width - (await rect("#player-container-outer")).width,
    ) < 1,
    "Video follows the expanded player",
  );
  await screenshot("layout-youtube-watch");
  // YouTube changes the URL before swapping pages; the watch page is still shown.
  const watchWidth = (await rect("#primary")).width;
  await evaluate(`window.fixturePage='home';applySettings(activeSettings)`);
  assert.equal(
    await visible("#related"),
    false,
    "Recommendations stay hidden while YouTube leaves the watch page",
  );
  assert.ok(
    Math.abs((await rect("#primary")).width - watchWidth) < 1,
    "The player keeps its size while YouTube leaves the watch page",
  );
  assert.equal(
    await evaluate(`document.querySelector('#playlist').parentElement.id`),
    "below",
    "The playlist stays in place while YouTube leaves the watch page",
  );
  await evaluate(`window.fixturePage='watch';applySettings(activeSettings)`);
  await evaluate(`document.querySelector('ytd-watch-flexy').setAttribute('theater','')`);
  assert.equal(
    await computed("#player-container-outer", "borderRadius"),
    "0px",
    "Theater player remains native",
  );
  await evaluate(
    `document.querySelector('ytd-watch-flexy').removeAttribute('theater');document.querySelector('ytd-watch-flexy').setAttribute('fullscreen','')`,
  );
  assert.equal(
    await computed("#player-container-outer", "borderRadius"),
    "0px",
    "Fullscreen player remains native",
  );
  await evaluate(
    `document.querySelector('ytd-watch-flexy').removeAttribute('fullscreen');applySettings({...activeSettings,youtube:{...activeSettings.youtube,safeMode:true}})`,
  );
  await until(
    `document.querySelector('#playlist').parentElement.id === 'secondary-inner'`,
  );
  assert.equal(
    await computed("#masthead-container", "borderRadius"),
    "0px",
    "Compatibility restores original layout",
  );
  assert.equal(await visible("#related"), false, "Compatibility keeps hiding rules");
  await evaluate(`applySettings({...activeSettings,enabled:false})`);
  assert.equal(await visible("#related"), true, "Disable restores recommendations");
  // A real canvas-backed video exercises rendering, transitions and video metadata.
  await load("youtube", watch, youtubeBaseline, "watch", true);
  await evaluate(`
    window.lightSource = document.createElement('canvas');
    lightSource.width = 160; lightSource.height = 90;
    window.lightContext = lightSource.getContext('2d');
    lightContext.fillStyle = '#ff0000'; lightContext.fillRect(0,0,160,90);
    window.testVideo = document.querySelector('video');
    testVideo.muted = true;
    testVideo.srcObject = lightSource.captureStream(20);
    testVideo.play();
    const nativeGlow = document.createElement('div');
    nativeGlow.id = 'cinematics';
    document.querySelector('ytd-watch-flexy').append(nativeGlow);
    window.sampleLight = () => Array.from(document.querySelector('#mfc-ambient-light-layer canvas').getContext('2d').getImageData(24,13,1,1).data);
  `);
  await until(
    `document.querySelector('#mfc-ambient-light-layer')?.classList.contains('is-ready')`,
  );
  assert.equal(
    await computed("#cinematics", "display"),
    "none",
    "Native bounded light cannot overlap the full-page backdrop",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('#mfc-ambient-light-layer').parentElement === document.documentElement`,
    ),
    true,
  );
  const backdrop = await rect("#mfc-ambient-light-layer");
  assert.equal(backdrop.width, await evaluate("document.documentElement.clientWidth"));
  assert.equal(backdrop.height, 900);
  assert.equal(backdrop.left, 0);
  assert.equal(backdrop.top, 0);
  assert.equal(
    await evaluate(`document.querySelector('.mfc-ambient-player-fill').hidden`),
    true,
    "A video that fills the player needs only the page extension",
  );
  assert.ok(
    // The canvas carries the 0.85 brightness grade, so pure red reads about 217.
    (await evaluate(`sampleLight()[0]`)) > 200,
    "Ambient canvas samples the playing video",
  );
  await evaluate(`testVideo.dispatchEvent(new Event('waiting'))`);
  assert.equal(await evaluate("ambientFrame"), 0, "Buffering suspends ambient work");
  await evaluate(`syncYouTubeAmbientLight()`);
  assert.equal(
    await evaluate("ambientFrame"),
    0,
    "A layout update cannot restart light while buffering",
  );
  await evaluate(`testVideo.dispatchEvent(new Event('playing'))`);
  await until(`ambientFrame !== 0`);
  await evaluate(`lightContext.fillStyle='#0000ff';lightContext.fillRect(0,0,160,90)`);
  await until(`sampleLight()[2] > 10 && sampleLight()[0] > 80`);
  await until(`sampleLight()[2] > 200 && sampleLight()[0] < 35`);
  await evaluate(`testVideo.dispatchEvent(new Event('emptied'))`);
  assert.equal(
    await evaluate(
      `document.querySelector('#mfc-ambient-light-layer').classList.contains('is-ready')`,
    ),
    true,
    "A new video blends from the previous light instead of fading the page out",
  );
  await evaluate(`testVideo.dispatchEvent(new Event('playing'))`);
  await until(`ambientFrame !== 0`);
  await evaluate(`
    window.playerSyncs = 0;
    const actualSync = syncYouTubeAmbientLight;
    syncYouTubeAmbientLight = (...args) => {playerSyncs++; return actualSync(...args);};
    const controls = document.querySelector('.ytp-chrome-controls');
    for (let i = 0; i < 200; i++) controls.append(document.createElement('span'));
  `);
  await evaluate("new Promise(resolve => setTimeout(resolve, 60))");
  assert.equal(
    await evaluate("playerSyncs"),
    0,
    "Player control and caption updates do not trigger extension work",
  );
  await evaluate(`
    const spacer = document.createElement('div');
    spacer.id = 'mfc-test-spacer';
    spacer.style.height = '3000px';
    document.querySelector('#below').append(spacer);
    scrollTo(0, 2400);
  `);
  await until(`ambientFrame === 0`);
  await evaluate(`scrollTo(0, 0); document.getElementById('mfc-test-spacer').remove()`);
  await until(`ambientFrame !== 0`);
  await evaluate(`testVideo.pause()`);
  await until(`ambientFrame === 0`);
  await viewport(1440);
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 620,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await until(
    `document.querySelector('#player-container-outer').getBoundingClientRect().height < 390`,
  );
  const shortPlayer = await rect("#player-container-outer");
  assert.ok(
    shortPlayer.bottom < 620 - 70,
    "Auto size leaves the controls below the video visible on short screens",
  );
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,autoResizeVideo:false}})`,
  );
  await until(
    `!document.querySelector('ytd-watch-flexy').style.getPropertyValue('--mfc-player-width')`,
  );
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,autoResizeVideo:true}})`,
  );
  await until(
    `!!document.querySelector('ytd-watch-flexy').style.getPropertyValue('--mfc-player-width')`,
  );
  await evaluate(`document.querySelector('ytd-watch-flexy').setAttribute('theater','')`);
  await until(
    `!document.querySelector('ytd-watch-flexy').style.getPropertyValue('--mfc-player-width')`,
  );
  await evaluate(`document.querySelector('ytd-watch-flexy').removeAttribute('theater')`);
  await until(
    `!!document.querySelector('ytd-watch-flexy').style.getPropertyValue('--mfc-player-width')`,
  );
  await evaluate(`
    const fullscreenPlayer = document.querySelector('#movie_player');
    const fullscreenWatch = fullscreenPlayer.closest('ytd-watch-flexy');
    fullscreenWatch.setAttribute('fullscreen', '');
    fullscreenPlayer.style.position = 'relative';
    fullscreenPlayer.style.height = '420px';
    fullscreenPlayer.classList.add('ytp-fullscreen');
    testVideo.style.cssText = 'position:absolute;width:100%;height:100%;object-fit:contain';
  `);
  await until(`!document.querySelector('#mfc-ambient-light-layer')`);
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,ambientLightFullscreen:true}})`,
  );
  await until(
    `document.querySelector('#movie_player > #mfc-ambient-light-layer')?.classList.contains('is-ready')`,
  );
  assert.notEqual(
    await computed("#mfc-ambient-light-layer", "clipPath"),
    "none",
    "Fullscreen light cannot cover the video picture",
  );
  await evaluate(`
    fullscreenWatch.removeAttribute('fullscreen');
    fullscreenPlayer.classList.remove('ytp-fullscreen');
    fullscreenPlayer.style.height = '360px';
    testVideo.style.cssText = 'position:absolute;width:640px;height:360px;left:20px';
  `);
  await until(`!!document.querySelector('html > #mfc-ambient-light-layer')`);
  await viewport(1440);
  await evaluate(`
    const gradient = lightContext.createLinearGradient(0,0,160,90);
    gradient.addColorStop(0,'#9e75ed');gradient.addColorStop(.5,'#336ac4');gradient.addColorStop(1,'#e2a055');
    lightContext.fillStyle=gradient;lightContext.fillRect(0,0,160,90);
    testVideo.play();
  `);
  await until(`sampleLight()[0] > 35 && sampleLight()[2] > 90`);
  await evaluate("new Promise(resolve => setTimeout(resolve, 900))");
  await screenshot("layout-youtube-ambient");
  await evaluate(
    `lightSource.width=90;lightSource.height=160;lightContext.fillStyle='#6078bd';lightContext.fillRect(0,0,90,160)`,
  );
  await until(`testVideo.videoHeight > testVideo.videoWidth`);
  await until(
    `parseFloat(document.querySelector('ytd-watch-flexy').style.getPropertyValue('--mfc-player-ratio')) < 1`,
  );
  const portrait = await rect("#player-container-outer");
  assert.ok(
    Math.abs(portrait.width / portrait.height - 9 / 16) < 0.01,
    "Portrait videos retain their natural shape",
  );
  assert.ok(portrait.height < 700, "Portrait videos fit within the available height");
  await evaluate(`
    testVideo.style.left = '0';
    testVideo.style.objectFit = 'contain';
    applySettings({...activeSettings,youtube:{...activeSettings.youtube,autoResizeVideo:false}});
    for (const [x, y, color] of [[0,0,'#f00'],[45,0,'#00f'],[0,80,'#ff0'],[45,80,'#0f0']]) {
      lightContext.fillStyle = color;
      lightContext.fillRect(x,y,45,80);
    }
    testVideo.srcObject.getVideoTracks()[0].requestFrame?.();
    window.readExtension = (canvas, x, y) => Array.from(
      canvas.getContext('2d').getImageData(
        Math.floor(x * canvas.width / ambientGeometry.width),
        Math.floor(y * canvas.height / ambientGeometry.height), 1, 1
      ).data
    );
    window.extensionEdges = () => {
      const player = document.querySelector('#movie_player').getBoundingClientRect();
      const canvas = document.querySelector('.mfc-ambient-player-fill canvas');
      const upper = player.top + player.height * 0.25;
      const lower = player.top + player.height * 0.75;
      return [
        readExtension(canvas, player.left + 40, upper),
        readExtension(canvas, player.right - 40, upper),
        readExtension(canvas, player.left + 40, lower),
        readExtension(canvas, player.right - 40, lower),
      ];
    };
  `);
  const extensionMatches = `(() => {
    const fill = document.querySelector('.mfc-ambient-player-fill');
    return !fill.hidden && extensionEdges().map(rgb => rgb.slice(0, 3).map(c => c > 140 ? 1 : 0).join('')).join(',') === '100,001,110,010';
  })()`;
  await until(extensionMatches).catch(async (error) => {
    const edges = await evaluate(`extensionEdges()`);
    error.message += ` (bar pixels: ${JSON.stringify(edges)})`;
    throw error;
  });
  assert.notEqual(
    await computed(".mfc-ambient-player-fill", "clipPath"),
    "none",
    "Windowed bars leave the video picture clear",
  );
  assert.equal(
    await computed(".mfc-ambient-player-fill", "pointerEvents"),
    "none",
    "The player stays interactive",
  );
  await screenshot("layout-youtube-edge-extension");
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,autoResizeVideo:true}})`,
  );
  await until(`document.querySelector('.mfc-ambient-player-fill').hidden`);
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,ambientLight:false}})`,
  );
  await until(`!document.querySelector('#mfc-ambient-light-layer')`);
  assert.notEqual(
    await computed("body", "backgroundColor"),
    "rgba(0, 0, 0, 0)",
    "Disabling restores the original page background",
  );
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,ambientLight:true}})`,
  );
  await until(
    `document.querySelector('#mfc-ambient-light-layer')?.classList.contains('is-ready')`,
  );
  await noOverflow("Viewport ambient creates no horizontal overflow");
  await evaluate(`window.fixturePage='home';applySettings(activeSettings)`);
  await until(`!document.querySelector('#mfc-ambient-light-layer')`);
  assert.notEqual(
    await computed("#cinematics", "display"),
    "none",
    "Leaving Watch restores the native backdrop",
  );
  await evaluate(`
    testVideo.pause();
    document.body.innerHTML = ${JSON.stringify(home)};
    applySettings({...activeSettings,youtube:{...activeSettings.youtube,ambientLightHome:true}});
  `);
  await until(
    `document.querySelector('html > #mfc-ambient-light-layer')?.classList.contains('is-ready')`,
  );
  assert.equal(
    await evaluate(`ambientVideo === null && ambientFrame === 0`),
    true,
    "Home reuses the video colors without keeping a renderer running",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('#mfc-ambient-light-layer').classList.contains('is-home-background')`,
    ),
    true,
    "Home uses the soft backdrop after leaving Watch",
  );
  assert.ok(
    await evaluate(`sampleLight().slice(0,3).some(channel => channel > 20)`),
    "Home keeps the previous video's actual texture after the watch player is removed",
  );
  assert.equal(
    await computed('ytd-browse[page-subtype="home"]', "backgroundColor"),
    "rgba(0, 0, 0, 0)",
    "The Home feed lets the light show through",
  );
  await screenshot("layout-youtube-home-ambient");
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,ambientLightHome:false}})`,
  );
  await until(`!document.querySelector('#mfc-ambient-light-layer')`);
  await evaluate(
    `applySettings({...activeSettings,youtube:{...activeSettings.youtube,ambientLightHome:true}})`,
  );
  await until(`!!document.querySelector('#mfc-ambient-light-layer')`);
  await evaluate(`
    const mini = document.createElement('ytd-miniplayer');
    mini.style.cssText = 'display:block;width:320px;height:180px';
    mini.append(testVideo.closest('#movie_player'));
    document.body.append(mini);
    testVideo.play();
  `);
  await until(`ambientVideo === testVideo`);
  await evaluate(`lightContext.fillStyle='#00ff00';lightContext.fillRect(0,0,90,160)`);
  await until(`sampleLight()[1] > 200 && sampleLight()[0] < 35`);
  await evaluate(`document.querySelector('ytd-miniplayer').hidden = true`);
  await until(`ambientVideo === null && ambientFrame === 0`);
  await evaluate(`window.fixturePage='search';applySettings(activeSettings)`);
  await until(`!document.querySelector('#mfc-ambient-light-layer')`);
  await evaluate(`window.fixturePage='home';applySettings(activeSettings)`);
  await until(`!!document.querySelector('#mfc-ambient-light-layer')`);
  await evaluate(`applySettings({...activeSettings,enabled:false})`);
  await until(`!document.querySelector('#mfc-ambient-light-layer')`);
  await evaluate(`testVideo.srcObject.getTracks().forEach(track => track.stop())`);
};
