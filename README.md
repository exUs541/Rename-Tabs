<p align="center"><img src="icons/icon128.png" width="96" alt="TabMaster logo"></p>

<h1 align="center">TabMaster – Rename Tabs & Change Tab Icons</h1>

<p align="center"><b>Rename your browser tabs and give them custom icons, automatically, with URL rules.<br>Your rules stay in your browser: no account, no tracking.</b></p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/mojpahfolammhpfnfdnghcnnpbaelnko"><img alt="Chrome Web Store" src="https://img.shields.io/badge/Chrome%20Web%20Store-Install-4285F4?logo=googlechrome&logoColor=white"></a>
  <a href="https://microsoftedge.microsoft.com/addons/detail/rename-tabs-change-tab-/gjmmkdhondjbofkenaaooiknoffmmclc"><img alt="Microsoft Edge Add-ons" src="https://img.shields.io/badge/Edge%20Add--ons-Install-0078D4?logo=microsoftedge&logoColor=white"></a>
  <a href="https://exus541.github.io/portfolio/details/tabmaster.html"><img alt="Website" src="https://img.shields.io/badge/Website-exus541.github.io-111827"></a>
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-34A853">
  <a href="https://github.com/exUs541/Rename-Tabs/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/exUs541/Rename-Tabs/actions/workflows/ci.yml/badge.svg"></a>
</p>

<p align="center"><img src="store-assets/screenshots/screenshot-1-rename-tabs-and-icons.png" alt="Tabs renamed and given emoji icons by URL rules" width="760"></p>

## Features

- **Rename tabs**: replace the title of any page with a name you choose, or keep the original title and only change the icon.
- **Change tab icons**: use any emoji as the favicon, or upload your own image (PNG, JPG, ICO or SVG).
- **Flexible URL rules**: match addresses that start with, end with, contain, do not contain or exactly equal your text. Matching ignores upper and lower case.
- **One-click suggestions**: the popup offers ready-made matches for the current page, such as the whole site or its first folder.
- **Works on modern web apps**: your title and icon stay in place when a site changes its own title or navigates without a reload.
- **One window for everything**: the toolbar popup sets the tab name, the icon and where the rule applies. The right-click menu and the "Set a rule for this tab" keyboard shortcut (default `Alt+Shift+R`, change it under `chrome://extensions/shortcuts` or with the keyboard button in the popup) open the same popup.
- **Three kinds of icons**: an emoji, one of 36 built-in line icons in a color of your choice, or your own image (PNG, JPG, GIF, ICO or SVG). Browsers show a GIF as a still image: they do not animate tab icons.
- **Editable address scope**: the popup shows the page address and lets you shorten or edit it, for example `website.com/module1` for everything below that section, or the full address for one page. Choose whether the rule lasts until the tab is closed or stays for good. When several rules match, the most specific address wins.
- **Recent images**: pick a custom icon from your last 7 images (the last 14 are kept). Hide the list or clear the history at any time.
- **Delete in one click**: remove the rule of the current page right in the popup, with Undo.
- **On/off button**: switch TabMaster off to get the original titles and icons back.
- **Rules dashboard**: see, edit and delete all your rules in one place.
- **Sync across devices (optional)**: text and emoji rules sync through your browser account. Custom images stay on the device where you added them.
- **Backup and restore**: export your rules as a JSON file, import them and merge, or replace everything.
- **Light and dark theme**: follows your system setting.

| | |
|---|---|
| ![Quick rule popup](store-assets/screenshots/screenshot-2-quick-rule-popup.png) | ![Rules dashboard](store-assets/screenshots/screenshot-3-rules-dashboard.png) |
| ![Five URL conditions](store-assets/screenshots/screenshot-4-five-url-conditions.png) | ![Private and synced backup](store-assets/screenshots/screenshot-5-private-synced-backup.png) |

## Install

- **Chrome, Brave and other Chromium browsers:** [Chrome Web Store](https://chromewebstore.google.com/detail/mojpahfolammhpfnfdnghcnnpbaelnko)
- **Microsoft Edge:** [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/rename-tabs-change-tab-/gjmmkdhondjbofkenaaooiknoffmmclc)
- **From source:** see [Development](#development).

## Getting started

1. Click the TabMaster icon on any page. The address of the page is already filled in.
2. Type a new tab name, pick an emoji, a built-in icon or your own image, and choose where the rule applies.
3. Click the save button (floppy disk). The tab updates instantly, no reload needed.
4. To remove the rule again, click the trash button on that page.
5. The list button opens the rules dashboard with all your rules.

## Permissions and privacy

Your rules are stored locally in your browser. Only if you switch on **Sync across devices**, text and emoji rules also travel through your browser's own sync service. TabMaster has no account, no analytics and no server. Read the [privacy policy](PRIVACY_POLICY.md).

| Permission | Why it is needed |
|---|---|
| `storage` | save your rules locally and, if enabled, sync them |
| `tabs` | tell open tabs to refresh their rules after a change, and clean up when a tab closes |
| `activeTab` | read the current tab's address to prefill a new rule from the popup |
| `contextMenus` | the "customize this tab" entry in the right-click menu |
| Access to all websites | a rule can target any address, so the script that sets titles and icons must run on every page. It reads only the page address. |

## Support

- Questions, bugs or ideas: [open an issue](https://github.com/exUs541/Rename-Tabs/issues).
- More about TabMaster and the other extensions: [exus541.github.io/portfolio](https://exus541.github.io/portfolio/index.html), with a [feedback form](https://exus541.github.io/portfolio/feedback.html).

## Development

The extension runs straight from this folder, there is no build step.

1. Clone the repository.
2. Open `chrome://extensions` (or `edge://extensions`) and switch on **Developer mode**.
3. Choose **Load unpacked** and select the repository folder.

| Path | Purpose |
|---|---|
| `manifest.json` | extension manifest (Manifest V3) |
| `background.js` | service worker: right-click menu, temporary rules of a tab, sync |
| `content.js` | applies titles and icons on the page |
| `lib/` | shared code: rule matching (`rules.js`), built-in icons (`icons.js`), image history (`images.js`) |
| `tests/` | unit tests for the rule matching, run with `node --test tests/*.test.mjs` |
| `popup/` | the popup: name, icon and where a rule applies |
| `options/` | rules dashboard |
| `icons/` | extension icons |
| `store-assets/` | store texts, screenshots, logo sources and their generator, see its [README](store-assets/README.md) |
| `.github/` | release pipeline, see [RELEASING.md](.github/RELEASING.md) |

Contributions are welcome, see [CONTRIBUTING](.github/CONTRIBUTING.md). Please report security problems privately, see [SECURITY](.github/SECURITY.md).

## License

This project is licensed under [CC BY-NC 4.0](LICENSE) (Creative Commons Attribution-NonCommercial 4.0 International).

- Free to use, share and adapt for non-commercial purposes.
- Attribution is required: credit the author (exUs541), link to this repository and the license, and indicate changes.
- Commercial use only by prior agreement with the author. Commercial licenses are available on request: contact [exUs541](https://github.com/exUs541).
