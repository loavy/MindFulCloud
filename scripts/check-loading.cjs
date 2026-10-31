const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async function checkLoading({ cdp, evaluate, until, root }) {
  const helper = fs.readFileSync(path.join(root, "shared/settings.js"), "utf8");
  const content = fs.readFileSync(path.join(root, "content.js"), "utf8");
  const css = fs.readFileSync(
    path.join(root, "styles/youtube/youtube-clean.css"),
    "utf8",
  );
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  async function load(delay = 30) {
    const boot = `${helper}
      MindFulCloudSettings.getCurrentSite = () => 'youtube';
      MindFulCloudSettings.getYouTubePageType = () => 'watch';
      window.storageReads = 0;
      window.browser = {
        storage: {
          local: {get: () => {
            storageReads++;
            return ${delay < 0 ? "new Promise(() => {})" : `new Promise(resolve => setTimeout(() => resolve({pinterest:{mode:'minimal'}}), ${delay}))`};
          }},
          onChanged: {addListener: listener => {window.storageChanged = listener;}}
        },
        runtime: {onMessage: {addListener: listener => {window.receiveMessage = listener;}}}
      };
      ${content}
      window.paints = [];
      function recordPaint() {
        const player = document.querySelector('#player-container-outer');
        if (player) paints.push({
          visible: getComputedStyle(player).visibility !== 'hidden',
          recommendationsHidden: getComputedStyle(document.querySelector('#related')).display === 'none',
          width: player.getBoundingClientRect().width
        });
        if (paints.length < 30) requestAnimationFrame(recordPaint);
      }
      requestAnimationFrame(recordPaint);`;
    const markup = `<!doctype html><html><head><style>
      *{box-sizing:border-box}body{margin:0;font:14px system-ui}
      ytd-app,ytd-watch-flexy{display:block}#page-manager{padding-top:72px}
      #columns{display:flex;width:100%;padding:24px;gap:24px}#primary{flex:1;min-width:0}
      #secondary{width:320px}#player-container-outer{position:relative;aspect-ratio:16/9}
      #movie_player{width:640px;height:360px}#related{display:block}
      </style><style>${css}</style><script>${boot}</script></head>
      <body><ytd-app><div id="page-manager"><ytd-watch-flexy video-id="test">
      <div id="columns"><div id="primary"><div id="player-container-outer">
      <div id="movie_player"><video class="html5-main-video"></video></div></div>
      <div id="below">Video details</div></div><div id="secondary"><div id="related">Suggestions</div></div>
      </div></ytd-watch-flexy></div></ytd-app></body></html>`;
    await cdp("Page.navigate", {
      url: `data:text/html;charset=utf-8,${encodeURIComponent(markup)}`,
    });
    await until(`typeof paints !== 'undefined' && paints.some(paint => paint.visible)`);
  }

  await load();
  const paints = await evaluate("paints.filter(paint => paint.visible)");
  assert.ok(
    paints.every((paint) => paint.recommendationsHidden),
    "Saved hiding rules precede the first visible frame",
  );
  assert.ok(
    paints.every((paint) => Math.abs(paint.width - paints[0].width) < 1),
    "Player width does not jump after the initial paint",
  );
  assert.equal(
    await evaluate("ambientFrame"),
    0,
    "No ambient draw loop while the video has no decoded frame",
  );
  await evaluate(`
    window.preferenceMutations = 0;
    const observer = new MutationObserver(records => {preferenceMutations += records.length;});
    observer.observe(document.documentElement, {attributes:true});
    for (let i=0;i<80;i++) applySettings(activeSettings);
  `);
  await evaluate("new Promise(resolve => setTimeout(resolve, 30))");
  assert.equal(
    await evaluate("preferenceMutations"),
    0,
    "Repeated identical settings do not restyle the page",
  );
  await evaluate(`
    window.sizeCalls=0;
    const actualSize = updateYouTubePlayerSize;
    updateYouTubePlayerSize = (...args) => {sizeCalls++; return actualSize(...args);};
    for(let i=0;i<80;i++) document.querySelector('#movie_player').className = 'player-state-'+i;
  `);
  await evaluate("new Promise(resolve => setTimeout(resolve, 30))");
  assert.ok(
    await evaluate("sizeCalls <= 3"),
    "Rapid player mutations coalesce into one sync",
  );
  await evaluate(`
    storageChanged({ytHideRec:{oldValue:true}}, 'local');
    const next = {...activeSettings.youtube,autoResizeVideo:false};
    storageChanged({youtube:{newValue:next}}, 'local');
    receiveMessage({type:'UPDATE_SETTINGS',settings:activeSettings});
  `);
  assert.equal(
    await evaluate("storageReads"),
    1,
    "Storage notifications do not trigger another storage read",
  );
  assert.equal(
    await evaluate("document.documentElement.classList.contains('yt-auto-resize')"),
    false,
  );

  await load(180);
  await evaluate(`receiveMessage({type:'UPDATE_SETTINGS',settings:{enabled:false}})`);
  await evaluate("new Promise(resolve => setTimeout(resolve, 200))");
  assert.equal(
    await evaluate("document.documentElement.classList.contains('mindful-youtube')"),
    false,
    "A slow initial read cannot overwrite a newer user setting",
  );
  await load(180);
  await evaluate(`storageChanged({youtube:{newValue:{ambientLight:false}}}, 'local')`);
  await evaluate("new Promise(resolve => setTimeout(resolve, 200))");
  assert.equal(await evaluate("activeSettings.youtube.ambientLight"), false);
  assert.equal(
    await evaluate("activeSettings.pinterest.mode"),
    "minimal",
    "An early partial notification preserves the other stored preferences",
  );
  await load(-1);
  assert.equal(
    await evaluate(
      "document.documentElement.classList.contains('mfc-loading-preferences')",
    ),
    false,
    "A failed or stuck settings read cannot leave the page hidden",
  );
  console.log(
    "Loading checks passed: first paint, stable sizing, duplicate updates, coalesced player work, storage reads, and startup recovery.",
  );
};
