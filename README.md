<div align="center">

<img src="icons/icon128.png" alt="MindFulCloud logo" width="96" height="96">

# MindFulCloud

**A calmer cloud for loud websites.**

Quiet the feeds on YouTube and Pinterest without blocking the sites you love.<br>
Hide what pulls you in, keep what you came for.

<p>
  <a href="https://chromewebstore.google.com/detail/mindfulcloud/glcdileonafegdigonahhcffifkoggkp"><img alt="Get it on the Chrome Web Store" src="https://img.shields.io/badge/Chrome_Web_Store-install-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white"></a>
  <a href="https://addons.mozilla.org/en-GB/firefox/addon/mindfulcloud/"><img alt="Get it on Firefox Add-ons" src="https://img.shields.io/badge/Firefox_Add--ons-install-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white"></a>
</p>
<p>
  <img alt="Version 7.15.1" src="https://img.shields.io/badge/version-7.15.1-4E7A51?style=flat-square">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-34A853?style=flat-square">
  <img alt="No tracking" src="https://img.shields.io/badge/privacy-no_tracking-18A058?style=flat-square">
  <img alt="No dependencies at runtime" src="https://img.shields.io/badge/runtime_dependencies-0-6E7F6A?style=flat-square">
</p>

[Features](#-features) ·
[Install](#-install) ·
[Using it](#-using-mindfulcloud) ·
[Privacy](#-privacy-and-permissions) ·
[Troubleshooting](#-troubleshooting) ·
[Development](#-development)

<br>

<img src="docs/images/popup-tour.png" alt="The MindFulCloud popup: the Player tab in dark mode, the Focus rules tab, and the Appearance tab" width="100%">

</div>

---

## ✨ Features

|                                                                                                                                                          |                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 🧘 **Hide the pull**<br>Remove the Home feed, recommendations, comments, playlists and Shorts, with separate rules for Home, Watch, Search and Channels. | 🎬 **Shorts without the swipe**<br>Shorts links open in the regular player, so one video stays one video.                      |
| 🌅 **Ambient light**<br>The picture extends beyond the video's edges, and its colors can follow you back to Home.                                        | 🖥️ **Fit video to window**<br>With recommendations hidden, the player grows to fill the space while keeping its title in view. |
| 👀 **Show once**<br>Peek at hidden content in the current tab without changing your saved rules.                                                         | ⏸️ **Pause in one keystroke**<br>Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> to pause or resume the current site.       |
| 🎨 **Make it yours**<br>Videos per row, floating sidebar, custom progress-bar colors, and a dark theme for Pinterest.                                    | 🔒 **Private by design**<br>No account, no analytics, no network requests. Your settings never leave your browser.             |

## 📥 Install

| Browser                                         | Get it                                                                                                     |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Chrome, Edge, Brave and other Chromium browsers | [Chrome Web Store](https://chromewebstore.google.com/detail/mindfulcloud/glcdileonafegdigonahhcffifkoggkp) |
| Firefox                                         | [Firefox Add-ons](https://addons.mozilla.org/en-GB/firefox/addon/mindfulcloud/)                            |

After installing, **reload any YouTube or Pinterest tab that was already open**.

<details>
<summary><b>Install from source</b> (latest code, for testing)</summary>
<br>

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
git clone https://github.com/loavy/MindFulCloud.git
cd MindFulCloud
npm run build
```

**Chrome, Edge or Brave:** open `chrome://extensions`, turn on **Developer mode**, click
**Load unpacked** and choose the `dist/google` folder.

**Firefox:** open `about:debugging`, click **This Firefox** → **Load Temporary Add-on…**
and choose `dist/firefox/manifest.json`. Temporary add-ons are removed when Firefox
closes.

</details>

## 🧭 Using MindFulCloud

Click the MindFulCloud icon in your toolbar. Everything saves automatically.

1. **Pick a preset:** Calm, Focus or Deep Focus is a good place to start.
2. **Fine-tune a site:** open the YouTube or Pinterest card to adjust its controls.
3. **Choose a page on YouTube:** under **Focus rules → Rules for**, pick Home, Watch,
   Search or Channels, then set what to hide on that page.
4. **Take a break:** use **Pause** for the current site, or the **Enabled** switch to
   turn MindFulCloud off everywhere.

### Presets

Presets set up every site at once. Changing any single setting switches to **Custom**.

| Preset         | YouTube                                                                 | Pinterest |
| -------------- | ----------------------------------------------------------------------- | --------- |
| **Calm**       | Hides Watch recommendations and Shorts; keeps Home and playlists        | Minimal   |
| **Focus**      | Hides Home, Watch recommendations, comments and Shorts; keeps playlists | Dark      |
| **Deep Focus** | Everything in Focus, plus a floating sidebar                            | Dark      |

### Keyboard shortcut and badge

| You see or press                             | Meaning                                          |
| -------------------------------------------- | ------------------------------------------------ |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> | Pause or resume MindFulCloud on the current site |
| `II` badge on the icon                       | MindFulCloud is paused on this site              |
| `OFF` badge on the icon                      | MindFulCloud is turned off everywhere            |

Change the shortcut at `chrome://extensions/shortcuts`, or in Firefox under
**Add-ons → ⚙️ → Manage Extension Shortcuts**.

## 📺 YouTube controls

The YouTube card has three tabs.

### Focus rules

Each page type keeps its own rules, so hiding recommendations beside a video does not
empty your Home page.

| Page         | What you can hide                               |
| ------------ | ----------------------------------------------- |
| **Home**     | The home feed and Shorts                        |
| **Watch**    | Recommendations, playlists, comments and Shorts |
| **Search**   | Shorts in search results                        |
| **Channels** | Shorts on channel pages                         |

- **Show once** reveals a hidden section in the current tab only. It ends when you move
  to another page or reload, and your saved rules stay the same.
- **Play Shorts as regular videos** opens any Shorts link in the normal player.
  It stays off while you use **Show once → Shorts**.
- With recommendations hidden and playlists kept, an active playlist moves directly
  under the video.

### Player

- **Fit video to window** sizes the player to the screen when recommendations are
  hidden. Choose a maximum width from 960 to 1600 px and the spacing above the player.
  Portrait videos keep their shape, and theater and fullscreen use YouTube's own sizing.
- **Ambient light** extends the video from its edges into the page and any bars
  around the picture. Adjust brightness and softness, enable it in fullscreen,
  or choose **Also on Home / For you** to carry a soft blur of the last video onto
  the Home feed.
  It pauses while the video buffers or is scrolled out of view, and blends smoothly
  from one video to the next.

### Appearance

- **Compatibility mode** keeps your hiding rules but restores YouTube's own layout.
  Turn it on if a YouTube update causes blank space, clipped thumbnails or overlapping
  headers.
- **Floating sidebar**, **videos per row** (2–8) and custom **progress** and
  **scrubber** colors.

### Pinterest

Choose **Minimal** for a quieter grid or **Dark** for a full dark theme.

### Promoted content

The global **Hide promoted content** option removes in-feed ads, merch shelves and
promo banners on YouTube, and promoted pins on Pinterest, wherever they can be
detected reliably.

## 🔒 Privacy and permissions

MindFulCloud has no servers. It doesn't collect, send or sell anything.

- ✅ No analytics, tracking or account
- ✅ No remote code and no network requests
- ✅ Settings stored only in your browser
- ✅ Runs only on YouTube and Pinterest

| Permission         | Why it's needed                                           |
| ------------------ | --------------------------------------------------------- |
| `storage`          | Saves your settings and paused sites in your browser      |
| `activeTab`        | Lets the popup and the shortcut see which site you are on |
| `host_permissions` | Applies MindFulCloud on YouTube and Pinterest only        |

It does not ask for the broader `tabs` permission. YouTube Music is not modified.

## 🩺 Troubleshooting

| Problem                                                    | What to do                                                                                                              |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| An open page didn't change after installing or updating    | Reload the tab once.                                                                                                    |
| Nothing happens in Firefox                                 | Open the popup. If it shows **Allow site access**, click **Allow** and reload.                                          |
| YouTube shows blank space, clipped cards or header overlap | Turn on **YouTube → Appearance → Compatibility mode**.                                                                  |
| A **Show once** button is greyed out                       | That section isn't hidden on the current page.                                                                          |
| You want something to stay visible                         | Turn its rule off for that page instead of using **Show once**.                                                         |
| The shortcut doesn't work                                  | Another extension may use it. Set a new one in your browser's shortcut settings.                                        |
| A site redesign broke something                            | [Open an issue](https://github.com/loavy/MindFulCloud/issues/new) with the page address, your browser and a screenshot. |

## 🛠️ Development

MindFulCloud is plain JavaScript and CSS with no build step and no runtime
dependencies. Node.js is used only for tests, formatting and packaging.

```bash
git clone https://github.com/loavy/MindFulCloud.git
cd MindFulCloud
npm install        # installs Prettier for formatting checks
npm test           # unit tests
npm run build      # creates dist/google and dist/firefox
```

### Scripts

| Command                 | What it does                                                              |
| ----------------------- | ------------------------------------------------------------------------- |
| `npm test`              | Runs the unit tests with Node's built-in test runner                      |
| `npm run test:popup`    | Checks the popup and YouTube layouts in a real Chrome or Edge (see below) |
| `npm run check`         | Checks formatting with Prettier                                           |
| `npm run format`        | Formats every file with Prettier                                          |
| `npm run build`         | Builds every browser into `dist/`, with store-ready ZIPs                  |
| `npm run build:google`  | Builds only the Chrome version                                            |
| `npm run build:firefox` | Builds only the Firefox version                                           |

<details>
<summary><b>Build output</b></summary>
<br>

Each build deletes and recreates its folder, so `dist/` never contains stale files.

| Output                          | Use it for                               |
| ------------------------------- | ---------------------------------------- |
| `dist/google/`                  | Load unpacked in Chrome, Edge or Brave   |
| `dist/chrome/`                  | Same as `google` (kept for older guides) |
| `dist/firefox/`                 | Load as a temporary add-on in Firefox    |
| `dist/MindFulCloud-chrome.zip`  | Upload to the Chrome Web Store           |
| `dist/MindFulCloud-firefox.zip` | Upload to Firefox Add-ons                |

Each ZIP has its browser's manifest as `manifest.json` at the root. On Windows,
`scripts/build-extension.ps1 all` produces the same output with PowerShell.

</details>

<details>
<summary><b>Browser checks</b> (<code>npm run test:popup</code>)</summary>
<br>

These checks open the popup and sample YouTube pages in a locally installed Chrome or
Edge, with mocked extension APIs. They cover presets, page rules, pausing, Show once,
saving failures, keyboard use, narrow layouts, player sizing, ambient light and page
switching. Screenshots are written to `dist/popup-check/`.

Set `BROWSER_PATH` if your browser is installed somewhere unusual. The checks use sample
pages, not live YouTube, so test real pages by hand before a release.

</details>

### How it works

```mermaid
flowchart LR
    Popup["Popup<br/><sub>popup/</sub>"] -- saves settings --> Storage[("Browser storage<br/><sub>local only</sub>")]
    Shortcut["Alt+Shift+M"] --> Background["Background<br/><sub>background.js</sub>"]
    Background -- toggles pause --> Storage
    Storage -- changes --> Content["Content script<br/><sub>content.js</sub>"]
    Storage -- changes --> Background
    Background -- OFF / II badge --> Icon["Toolbar icon"]
    Content -- adds classes to the page --> Page["YouTube / Pinterest"]
    CSS["Site styles<br/><sub>styles/</sub>"] -- hide and restyle --> Page
```

The content script reads your settings and adds classes such as `yt-watch-hide-rec` to
the page. The stylesheets in `styles/` do the hiding and theming based on those classes.
Hiding rules are attached to each page's own element instead of the address bar, so
nothing flashes back while YouTube switches pages.

<details>
<summary><b>Project structure</b></summary>
<br>

```text
MindFulCloud/
├── background.js            Toolbar badge and keyboard shortcut
├── content.js               Applies your settings to YouTube and Pinterest
├── shared/settings.js       Defaults, validation and migration (used everywhere)
├── popup/                   Popup page, styles and behavior
├── styles/
│   ├── youtube/             YouTube hiding, layout and ambient light styles
│   └── pinterest/           Minimal and Dark themes
├── icons/                   Extension icons
├── manifest.chrome.json     Chrome manifest (service worker background)
├── manifest.firefox.json    Firefox manifest (Gecko ID, background scripts)
├── manifest.json            Default manifest for loading the repo root directly
├── scripts/
│   ├── build.cjs            Cross-platform builder (npm run build)
│   ├── build-extension.ps1  Windows PowerShell builder
│   └── check-*.cjs          Browser checks for the popup and layouts
├── test/                    Unit tests (node --test)
└── docs/images/             Screenshots for this README
```

</details>

<details>
<summary><b>Release checklist</b></summary>
<br>

1. Bump `version` in `package.json`, `package-lock.json`, all three manifests and the
   badge in this README (`npm test` checks they match).
2. Run `npm run check`, `npm test` and `npm run test:popup`.
3. Run `npm run build` and load both `dist/google` and `dist/firefox`.
4. On real pages, check: power, pause, the shortcut, presets, Reset, every YouTube page
   type, Show once, Compatibility mode, ambient light and Shorts links.
5. Upload `dist/MindFulCloud-chrome.zip` and `dist/MindFulCloud-firefox.zip` to the stores.

</details>

<details>
<summary><b>Keeping up with site changes</b></summary>
<br>

YouTube and Pinterest change their pages often, so selectors need occasional updates.
Keep fixes narrow, never hide a main content container, and retest every page type
you touched in both browsers. Pinterest dark mode is scoped to
`html.mindful-pinterest.pt-dark`.

</details>

## 🤝 Contributing

Bug reports and pull requests are welcome. For a bug, include the page address, your
browser and version, and a screenshot. Before opening a pull request, run `npm run check`
and `npm test`.

## 📄 License

No license has been chosen yet, so all rights are reserved by the author. Please ask
before reusing or redistributing the code.

<div align="center">
<br>
<sub>Made for a quieter web 🌿</sub>
</div>
