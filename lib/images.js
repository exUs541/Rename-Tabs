/**
 * Custom icon images: shrinking and the history of recently used ones.
 *
 * The history keeps the last 14 images and offers the newest 7 when a custom image is chosen.
 * Showing the history can be switched off, and it can be cleared at any time.
 */
(function (root) {
  'use strict';

  const HISTORY_KEY = 'imageHistory';
  const HIDDEN_KEY = 'imageHistoryHidden';
  const MAX_STORED = 14;
  const MAX_SHOWN = 7;
  const ICON_SIZE = 64;

  // Scales an image to at most 64 x 64 pixels so rules and the history stay small in browser storage.
  function downscale(dataUrl, max = ICON_SIZE) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        let width = img.naturalWidth || max;
        let height = img.naturalHeight || max;
        const ratio = Math.min(1, max / Math.max(width, height));
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('The image could not be read.'));
      img.src = dataUrl;
    });
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('The file could not be read.'));
      reader.readAsDataURL(file);
    });
  }

  async function loadHistory() {
    const stored = await chrome.storage.local.get([HISTORY_KEY, HIDDEN_KEY]);
    const all = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    return { all, shown: all.slice(0, MAX_SHOWN), hidden: stored[HIDDEN_KEY] === true };
  }

  // Puts an image first, drops a duplicate of it and everything beyond the 14th.
  async function addToHistory(dataUrl) {
    if (!dataUrl || !/^data:image\//.test(dataUrl)) return;
    const { all } = await loadHistory();
    const next = [dataUrl, ...all.filter((item) => item !== dataUrl)].slice(0, MAX_STORED);
    try {
      await chrome.storage.local.set({ [HISTORY_KEY]: next });
    } catch (err) {
      console.warn('TabMaster: the image history could not be saved.', err);
    }
  }

  function clearHistory() {
    return chrome.storage.local.remove(HISTORY_KEY);
  }

  function setHistoryHidden(hidden) {
    return chrome.storage.local.set({ [HIDDEN_KEY]: !!hidden });
  }

  root.TabMasterImages = {
    HISTORY_KEY, HIDDEN_KEY, MAX_STORED, MAX_SHOWN,
    downscale, readFile, loadHistory, addToHistory, clearHistory, setHistoryHidden
  };
})(globalThis);
