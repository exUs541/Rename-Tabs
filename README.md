# TabMaster (Rename-Tabs) 🚀

TabMaster is a powerful yet lightweight browser extension that allows you to easily customize your browser tabs. You can rename tabs and change their icons (using emojis or custom images) based on customizable URL matching rules.

## ✨ Features

- **Rename Tabs**: Dynamically override the document title of any tab based on URL rules.
- **Change Tab Icons**: Replace standard favicons with your favorite emojis or custom images.
- **URL Rules**: Create flexible rules using conditions like `Starts with`, `Ends with`, `Contains`, `Does not contain`, or `Is exactly`.
- **Quick Add**: Easily add a new rule for the current tab directly from the extension popup.
- **SPA Support**: Automatically detects and applies rules on Single Page Applications (SPAs) without needing a page reload.
- **Settings Dashboard**: An interactive options page to view, edit, and manage all your tab rules.

## 📦 Installation

Install TabMaster from the store for your browser:

- [Chrome Web Store](https://chromewebstore.google.com/detail/rename-tabs-change-tab-ic/mojpahfolammhpfnfdnghcnnpbaelnko) (Chrome, Brave and other Chromium browsers)
- [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/rename-tabs-change-tab-/gjmmkdhondjbofkenaaooiknoffmmclc)

Or run it from source:

1. Clone or download this repository to your local machine:
   ```bash
   git clone https://github.com/exUs541/Rename-Tabs.git
   ```
2. Open your Chromium-based browser (Chrome, Edge, Brave, etc.).
3. Navigate to the extensions page (`chrome://extensions/` or `edge://extensions/`).
4. Enable **"Developer mode"** in the top right corner.
5. Click **"Load unpacked"** and select the folder where you cloned/downloaded this repository (`Rename-Tabs`).
6. The extension is now installed and ready to be used!

## 🛠️ How to use

1. Click on the handy **TabMaster icon** in your browser's toolbar when you are on a webpage you want to customize.
2. The current URL will be automatically populated. Choose a condition (e.g., *Starts with*), enter the **Tab name**, and provide an emoji as the **Icon**.
3. Click the **save** button (floppy disk).
4. The tab will instantly update. 
5. To manage all your rules, click the **Manage all rules** button (list icon) in the extension popup to open the full Settings Dashboard.

## 🔒 Permissions Used

- `tabs` and `activeTab`: To read the current tab's URL so it can be easily added as a new rule.
- `storage`: To save your custom rules locally (`chrome.storage.local`).
- `contextMenus`: Adds the right-click entry to rename the current tab or change its icon.
- `<all_urls>`: Allows the content script to run and modify tab titles/icons across all websites you visit.

## 📜 License

MIT License. See the repository for more details.
