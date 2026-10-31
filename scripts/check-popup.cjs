const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { setTimeout: delay } = require("node:timers/promises");

// No browser automation dependency required. Set BROWSER_PATH for another Chromium binary.
const executable =
  process.env.BROWSER_PATH ||
  [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((file) => fs.existsSync(file));
if (!executable) throw new Error("Set BROWSER_PATH to an installed Chromium browser.");
const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist", "popup-check");
fs.mkdirSync(output, { recursive: true });
const profile = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "mindfulcloud-popup-check-"),
);
const browser = spawn(
  executable,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
let socket;
let closeBrowser;
const errors = [];
async function main() {
  let port;
  for (let i = 0; i < 100; i++) {
    const portFile = path.join(profile, "DevToolsActivePort");
    if (fs.existsSync(portFile)) {
      try {
        port = fs.readFileSync(portFile, "utf8").split("\n")[0];
        if (port) break;
      } catch (error) {
        if (!["EBUSY", "ENOENT"].includes(error.code)) throw error;
      }
    }
    await delay(100);
  }
  assert.ok(port, "Headless browser must start");
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Browser WebSocket connection timed out")),
      10000,
    );
    socket.addEventListener(
      "open",
      () => {
        clearTimeout(timeout);
        resolve();
      },
      { once: true },
    );
    socket.addEventListener(
      "error",
      () => {
        clearTimeout(timeout);
        reject(new Error("Browser WebSocket connection failed"));
      },
      { once: true },
    );
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown")
      errors.push(message.params.exceptionDetails);
    if (pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    }
  });
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const requestId = ++id;
      const timeout = setTimeout(() => {
        pending.delete(requestId);
        reject(new Error("Browser command timed out: " + method));
      }, 10000);
      pending.set(requestId, {
        resolve: (value) => {
          clearTimeout(timeout);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      });
      socket.send(JSON.stringify({ id: requestId, method, params }));
    });
  closeBrowser = () => cdp("Browser.close");
  const evaluate = async (expression) => {
    const result = await cdp("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const until = async (expression) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      await delay(30);
    }
    throw new Error(`Timed out: ${expression}`);
  };
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 420,
    height: 600,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "light" }],
  });
  let setupId;
  async function open(url, promiseApi = true, failLoad = false) {
    if (setupId)
      await cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier: setupId });
    const source = `
      window.testStore = {};
      window.failSave = false;
      window.testMessages = [];
      const mock = {
        storage: { local: {
          get: async () => { if (${failLoad}) throw new Error('Read failed'); return structuredClone(window.testStore); },
          set: async data => { await new Promise(r => setTimeout(r, 25)); if(window.failSave) throw new Error('Write failed'); window.testStore = structuredClone(data); },
          remove: async () => {}
        }},
        tabs: { query: async () => [{id: 1, url: ${JSON.stringify(url)}}], sendMessage: async (id, message) => { window.testMessages.push(message); return {features: []}; } }
      };
      if (${promiseApi}) { window.browser = mock; } else {
        const wrap = fn => (...args) => { const callback = args.pop(); fn(...args).then(callback, error => { window.chrome.runtime.lastError = {message: error.message}; callback(); delete window.chrome.runtime.lastError; }); };
        window.chrome = {runtime: {}, storage: {local: Object.fromEntries(Object.entries(mock.storage.local).map(([key, fn]) => [key, wrap(fn)]))}, tabs: Object.fromEntries(Object.entries(mock.tabs).map(([key, fn]) => [key, wrap(fn)]))};
      }
    `;
    setupId = (await cdp("Page.addScriptToEvaluateOnNewDocument", { source })).identifier;
    await cdp("Page.navigate", {
      url: pathToFileURL(path.join(root, "popup", "popup.html")).href,
    });
    await until(
      failLoad
        ? `document.querySelector('#saveState')?.dataset.state === 'error'`
        : `document.querySelector('#masterEnabled')?.checked === true`,
    );
  }
  const click = (selector) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const change = (selector, value) =>
    evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('change', {bubbles:true})); })()`,
    );
  const saved = () =>
    until(`document.querySelector('#saveState').dataset.state === 'saved'`);
  const screenshot = async (name) => {
    await evaluate(
      `document.querySelector('#statusMessage').textContent = ''; window.scrollTo(0,0)`,
    );
    const { data } = await cdp("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
    });
    fs.writeFileSync(path.join(output, `${name}.png`), Buffer.from(data, "base64"));
  };
  await open("https://music.youtube.com");
  assert.equal(await evaluate('document.querySelectorAll(".site-card").length'), 2);
  assert.equal(await evaluate('document.querySelector("#sitePaused").disabled'), true);
  await open("https://example.com");
  assert.equal(await evaluate(`document.querySelector('#sitePaused').disabled`), true);
  assert.equal(
    await evaluate(`document.querySelectorAll('.site-card:not(.collapsed)').length`),
    0,
  );
  await screenshot("light-overview");
  await click('[data-preset="focus"]');
  await saved();
  assert.equal(await evaluate(`testStore.youtube.pages.watch.hideComments`), true);
  assert.equal(
    await evaluate(
      `document.querySelector('[data-preset="focus"]').getAttribute('aria-pressed')`,
    ),
    "true",
  );
  await click("#masterEnabled");
  await saved();
  assert.equal(
    await evaluate(`testStore.preset`),
    "focus",
    "Power switch must preserve the preset",
  );
  assert.equal(
    await evaluate(`document.querySelector('#masterStatus').textContent`),
    "Off",
  );
  await open("https://www.youtube.com/watch?v=test", false);
  assert.equal(await evaluate(`document.querySelector('#ytPageScope').value`), "watch");
  assert.equal(
    await evaluate(`document.querySelector('.site-card').dataset.site`),
    "youtube",
  );
  await click('[data-preset="focus"]');
  await saved();
  await click("#ytShowCommentsOnce");
  await until(
    `document.querySelector('#ytShowCommentsOnce').classList.contains('revealed')`,
  );
  assert.equal(
    await evaluate(`testStore.youtube.pages.watch.hideComments`),
    true,
    "Show once must retain saved hiding rules",
  );
  await click("#sitePaused");
  await saved();
  assert.match(
    await evaluate(`document.querySelector('#siteLabel').textContent`),
    /paused/,
  );
  await click("#masterEnabled");
  await saved();
  assert.equal(
    await evaluate(`document.querySelector('#siteLabel').textContent`),
    "Extension is off",
  );
  await click("#masterEnabled");
  await saved();
  await click("#sitePaused");
  await saved();
  await change("#ytPageScope", "home");
  await click("#ytHideRec");
  await saved();
  assert.equal(await evaluate(`testStore.youtube.pages.home.hideRecommendations`), false);
  assert.equal(await evaluate(`testStore.youtube.pages.watch.hideRecommendations`), true);
  await click("#appearanceTab");
  await click("#ytSafeMode");
  await saved();
  assert.equal(
    await evaluate(`document.querySelector('#ytProgressColor').disabled`),
    true,
  );
  await click("#ytSafeMode");
  await saved();
  await change("#ytProgressHex", "invalid");
  assert.equal(
    await evaluate(`document.querySelector('#ytProgressHex').value`),
    "#4cafef",
  );
  await change("#ytProgressHex", "#123abc");
  await saved();
  assert.equal(await evaluate(`testStore.youtube.progressColor`), "#123abc");
  await click('[data-preset="calm"]');
  await click('[data-preset="focus"]');
  await click('[data-preset="deep-focus"]');
  await saved();
  assert.equal(
    await evaluate(`testStore.preset`),
    "deep-focus",
    "Rapid edits must save in order",
  );
  await evaluate(`window.failSave = true`);
  await click("#hidePromotedContent");
  await until(`document.querySelector('#saveState').dataset.state === 'error'`);
  await evaluate(`window.failSave = false`);
  await click("#hidePromotedContent");
  await saved();
  await click("#playerTab");
  await change("#ytPlayerMaxWidth", "1440");
  await saved();
  await change("#ytAmbientIntensity", "75");
  await saved();
  assert.equal(await evaluate(`testStore.youtube.playerMaxWidth`), 1440);
  assert.equal(await evaluate(`testStore.youtube.ambientIntensity`), 75);
  assert.equal(
    await evaluate(`document.querySelector('#ytAmbientIntensityValue').value`),
    "75%",
  );
  await click("#ytAmbientLight");
  await saved();
  assert.equal(
    await evaluate(`document.querySelector('#ytAmbientLightHome').disabled`),
    true,
  );
  assert.equal(
    await evaluate(`document.querySelector('#ytAmbientSoftness').disabled`),
    true,
  );
  await click("#ytAmbientLight");
  await saved();
  await click("#ytAmbientLightHome");
  await saved();
  assert.equal(await evaluate(`testStore.youtube.ambientLightHome`), true);
  await screenshot("light-youtube");
  await cdp("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  });
  await screenshot("dark-youtube");
  for (const width of [360, 420]) {
    await cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height: 600,
      deviceScaleFactor: 1,
      mobile: false,
    });
    assert.equal(
      await evaluate(`document.documentElement.scrollWidth <= innerWidth`),
      true,
      `No horizontal overflow at ${width}px`,
    );
  }
  await cdp("Page.bringToFront");
  await evaluate(`document.querySelector('.site-card-toggle').focus()`);
  await cdp("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    text: "\r",
    windowsVirtualKeyCode: 13,
  });
  await cdp("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  assert.equal(
    await evaluate(
      `document.querySelector('.site-card-toggle').getAttribute('aria-expanded')`,
    ),
    "false",
  );
  await open("https://example.com", true, true);
  assert.equal(await evaluate(`document.querySelector('#masterEnabled').disabled`), true);
  await cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier: setupId });
  await require("./check-layouts.cjs")({ cdp, evaluate, until, root, output });
  await require("./check-loading.cjs")({ cdp, evaluate, until, root });
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log(
    "Popup browser checks passed: both API styles, presets, pause, page rules, temporary reveals, compatibility, colors, rapid saves, failures, keyboard, and responsive layouts.",
  );
  console.log(`Screenshots: ${output}`);
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closeBrowser?.();
    } catch {
      /* Browser may already have exited. */
    }
    socket?.close();
    browser.kill();
  });
