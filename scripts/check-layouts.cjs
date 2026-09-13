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

  const reddit = `<shreddit-app><header>reddit <input placeholder="Search Reddit" /></header><div class="shell"><nav><a href="/">Home</a><a href="/r/popular">Popular</a><a href="/r/design">r/design</a></nav><div class="main-container"><main id="main-content"><h1>Your communities</h1><nav aria-label="Sort"><a href="#">Best · New · Top</a></nav>${["A small workspace with a little room to think", "What have you been making this week?", "The details that make a place feel like home"].map((title) => `<shreddit-post><small>r/design · 2 hours ago</small><h2 slot="title">${title}</h2><p slot="text-body">A space for thoughtful ideas and conversations. Share something that made your day a little better.</p><button>↑ 128</button> <button>32 comments</button></shreddit-post>`).join("")}</main><aside id="right-sidebar-container">Related communities</aside></div></div></shreddit-app>`;
  const redditBaseline = `shreddit-app,shreddit-post{display:block}header{height:64px;padding:16px 24px;border-bottom:1px solid #8884;font-size:22px}header input{margin-left:32px;padding:6px;border-radius:18px}.shell{display:flex;padding:24px;gap:32px}.shell>nav{width:190px;flex-shrink:0}nav a{display:block;padding:12px;text-decoration:none}.main-container{display:grid;grid-template-columns:1fr 280px;gap:32px;flex:1;min-width:0}main{min-width:0}shreddit-post{padding:8px;border-bottom:1px solid #8884}h1{font-size:24px}h2{font-size:20px}button{border:0;padding:8px 12px;border-radius:18px} @media(max-width:767px){.shell{padding:12px;gap:0}.shell>nav{display:none}}`;
  await load("reddit", reddit, redditBaseline);
  for (const [mode, width] of [
    ["minimal", 820],
    ["compact", 900],
    ["focus", 720],
  ]) {
    await evaluate(
      `applySettings({...activeSettings,reddit:{...activeSettings.reddit,mode:${JSON.stringify(mode)}}})`,
    );
    assert.equal(await visible("#right-sidebar-container"), false);
    assert.equal(
      await visible('nav[aria-label="Sort"]'),
      true,
      "Reddit sort navigation stays available",
    );
    assert.ok(
      (await rect("#main-content")).width <= width + 1,
      JSON.stringify({
        mode,
        expected: width,
        rect: await rect("#main-content"),
        maxWidth: await computed("#main-content", "maxWidth"),
      }),
    );
    await noOverflow("Reddit desktop");
  }
  await screenshot("layout-reddit");
  await viewport(390);
  await noOverflow("Reddit mobile");
  await evaluate("applySettings({...activeSettings,enabled:false})");
  assert.equal(await visible("#right-sidebar-container"), true);

  const twitter = `<div id="react-root"><div class="shell"><header role="banner"><strong>𝕏</strong><nav aria-label="Primary"><a href="/home">Home</a><a href="/explore">Explore</a><a href="/notifications">Notifications</a><a href="/messages">Messages</a><a href="/profile">Profile</a></nav><button>Post</button></header><main role="main"><div class="columns"><div data-testid="primaryColumn"><h1>For you <small>Following</small></h1>${["Make a little space for the things you enjoy.", "Good design gives you room to breathe.", "An afternoon outside is always a good idea."].map((text) => `<article data-testid="tweet"><strong>Studio Notes</strong> <small>@studionotes · 2h</small><p data-testid="tweetText">${text}</p><div role="group"><button>Reply</button><button>Repost</button><button>Like</button></div></article>`).join("")}</div><aside data-testid="sidebarColumn">What's happening</aside></div></main></div></div>`;
  const twitterBaseline = `.shell{display:flex;justify-content:flex-end}header[role=banner]{width:240px;padding:24px;flex-shrink:0}header strong{font-size:32px}nav a{display:block;padding:14px 0;text-decoration:none;font-size:19px}main{flex-grow:1}.columns{display:flex;width:1000px}[data-testid=primaryColumn]{width:600px;border:1px solid #8884}[data-testid=sidebarColumn]{width:350px;padding:24px}article{padding:12px}h1{font-size:18px;padding:22px;margin:0;border-bottom:1px solid #8884}h1 small{margin-left:60px}button{border:0;background:transparent;color:inherit;padding:8px 14px;cursor:pointer}article small{opacity:.65} @media(max-width:699px){header[role=banner]{width:64px;padding:12px 8px}header nav a{font-size:10px;overflow-wrap:anywhere}header button{padding:6px}h1 small{margin-left:20px}}`;
  for (const dark of [false, true]) {
    await load("twitter", twitter, twitterBaseline, "home", dark);
    const background = await computed("body", "backgroundColor");
    for (const [mode, width] of [
      ["minimal", 660],
      ["focus", 720],
      ["zen", 600],
    ]) {
      await evaluate(
        `applySettings({...activeSettings,twitter:{...activeSettings.twitter,mode:${JSON.stringify(mode)}}})`,
      );
      assert.equal(await visible('[data-testid="sidebarColumn"]'), false);
      assert.equal(
        await visible('nav[aria-label="Primary"]'),
        true,
        "X navigation stays usable",
      );
      assert.equal(
        await computed("body", "backgroundColor"),
        background,
        "X theme stays native",
      );
      assert.ok((await rect('[data-testid="primaryColumn"]')).width <= width);
      await noOverflow("X desktop");
    }
    await screenshot(`layout-x-${dark ? "dark" : "light"}`);
    await viewport(390);
    await noOverflow("X mobile");
    await evaluate("applySettings({...activeSettings,enabled:false})");
    assert.equal(await visible('[data-testid="sidebarColumn"]'), true);
  }
  console.log(
    "Layout fixtures passed: adaptive YouTube grid, header spacing, native navigation/player modes, quiet Home reveal, playlist restoration, X/Reddit reading widths, mobile overflow, themes, and disable restoration.",
  );
};
