document.addEventListener('DOMContentLoaded', () => {
  const Rules = TabMasterRules;
  const $ = (id) => document.getElementById(id);

  const ruleForm = $('ruleForm');
  const actionTitle = $('actionTitle');
  const actionEmoji = $('actionEmoji');
  const addressInput = $('addressInput');
  const addressChips = $('addressChips');
  const summary = $('summary');
  const previewIcon = $('previewIcon');
  const saveRuleBtn = $('saveRuleBtn');
  const deleteRuleBtn = $('deleteRuleBtn');
  const successMessage = $('successMessage');
  const removedNote = $('removedNote');
  const undoBtn = $('undoBtn');

  $('version').textContent = 'v' + chrome.runtime.getManifest().version;

  // ---- master switch: while it is off Tab Master leaves every tab title and icon alone
  const masterToggle = $('masterToggle');
  const offNote = $('offNote');
  const mainContent = $('mainContent');
  let supported = true;
  function renderEnabled(on) {
    masterToggle.checked = on;
    document.body.classList.toggle('ext-off', !on);
    offNote.classList.toggle('hidden', on);
    mainContent.inert = !on || !supported;
    saveRuleBtn.disabled = !on || !supported;
    deleteRuleBtn.disabled = !on || !supported;
  }
  chrome.storage.local.get(['extensionEnabled'], (stored) => renderEnabled(stored.extensionEnabled !== false));
  masterToggle.addEventListener('change', () => chrome.storage.local.set({ extensionEnabled: masterToggle.checked }));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.extensionEnabled) renderEnabled(changes.extensionEnabled.newValue !== false);
  });

  $('openSettingsBtn').addEventListener('click', () => chrome.runtime.openOptionsPage());

  // ---- keyboard shortcut: the browser keeps the assignment, so the button opens its shortcuts page
  const shortcutBtn = $('shortcutBtn');
  chrome.commands.getAll((commands) => {
    const command = (commands || []).find((c) => c.name === 'set-rule');
    const label = command && command.shortcut
      ? `Keyboard shortcut: ${command.shortcut}. Click to change it.`
      : 'No keyboard shortcut set. Click to choose one.';
    shortcutBtn.title = label;
    shortcutBtn.setAttribute('aria-label', label);
  });
  shortcutBtn.addEventListener('click', () => {
    const scheme = /\bEdg\//.test(navigator.userAgent) ? 'edge' : 'chrome';
    chrome.tabs.create({ url: scheme + '://extensions/shortcuts' });
  });

  // ---- state
  let tab = null;
  let rules = [];
  let tempRules = [];
  let applied = null;        // { rule, temporary } that acts on this tab now
  let mode = 'tab';          // 'below' | 'exact' | 'tab'
  let duration = 'temporary'; // 'temporary' | 'permanent'
  let iconType = 'emoji';    // 'emoji' | 'icon' | 'image'
  let imageDataUrl = '';
  let removed = null;        // what the last delete took away, for Undo
  let levels = [];

  const iconPicker = TabMasterIcons.createPicker({ onChange: () => renderPreview() });
  $('iconSection').appendChild(iconPicker.element);

  // ---- live preview: the tab as it will look
  function renderPreview() {
    previewIcon.textContent = '';
    if (iconType === 'icon' && iconPicker.value.id) {
      previewIcon.appendChild(TabMasterIcons.createBadge(iconPicker.value.id, iconPicker.value.color, 16));
    } else if (iconType === 'image' && imageDataUrl) {
      const img = document.createElement('img');
      img.src = imageDataUrl;
      img.alt = '';
      previewIcon.appendChild(img);
    } else if (iconType === 'emoji' && actionEmoji.value.trim()) {
      previewIcon.textContent = actionEmoji.value.trim();
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'placeholder';
      previewIcon.appendChild(placeholder);
    }
    // Empty means "keep the original name", so the original shows through.
    if (tab && tab.title) actionTitle.placeholder = tab.title;
  }

  // ---- icon: emoji, built-in icon or image
  const QUICK_EMOJIS = ['🚀', '🔥', '💻', '📊', '📝', '🛠️', '💡', '🔒', '🎨', '💬'];
  const quickEmojis = $('quickEmojis');
  QUICK_EMOJIS.forEach((emoji) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-emoji';
    btn.textContent = emoji;
    btn.addEventListener('click', () => {
      actionEmoji.value = emoji;
      syncQuickEmojis();
      renderPreview();
    });
    quickEmojis.appendChild(btn);
  });
  const emojiHint = $('emojiHint');
  emojiHint.textContent = TabMasterIcons.emojiPickerHint();
  emojiHint.classList.toggle('hidden', !emojiHint.textContent);
  function syncQuickEmojis() {
    quickEmojis.querySelectorAll('.quick-emoji').forEach((btn) => {
      btn.classList.toggle('selected', btn.textContent === actionEmoji.value);
    });
  }
  actionEmoji.addEventListener('input', () => { syncQuickEmojis(); renderPreview(); });

  function renderIconType() {
    document.querySelectorAll('[data-icon-type]').forEach((btn) => btn.classList.toggle('active', btn.dataset.iconType === iconType));
    $('emojiSection').classList.toggle('hidden', iconType !== 'emoji');
    $('iconSection').classList.toggle('hidden', iconType !== 'icon');
    $('imageSection').classList.toggle('hidden', iconType !== 'image');
  }
  document.querySelectorAll('[data-icon-type]').forEach((btn) => btn.addEventListener('click', () => {
    iconType = btn.dataset.iconType;
    renderIconType();
    renderPreview();
  }));

  const imagePreview = $('imagePreview');
  function renderImagePreview() {
    imagePreview.textContent = '';
    if (imageDataUrl) {
      const img = document.createElement('img');
      img.src = imageDataUrl;
      img.alt = 'Selected icon';
      imagePreview.appendChild(img);
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'preview-placeholder';
      placeholder.textContent = 'No image';
      imagePreview.appendChild(placeholder);
    }
  }

  $('chooseImageBtn').addEventListener('click', () => $('imageFileInput').click());
  $('imageFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      // Shrunk to 64 x 64 at most so rules and the history stay small in browser storage.
      imageDataUrl = await TabMasterImages.downscale(await TabMasterImages.readFile(file));
    } catch (err) {
      console.warn('TabMaster: could not use this image.', err);
      imageDataUrl = '';
    }
    renderImagePreview();
    renderHistory();
    renderPreview();
  });

  // ---- recent images: the newest 7 of the last 14, can be hidden and cleared
  const historyToggleBtn = $('historyToggleBtn');
  const historyClearBtn = $('historyClearBtn');
  const historyGrid = $('historyGrid');
  const historyEmpty = $('historyEmpty');
  const EYE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.4 10.4 0 0 1 12 5c7 0 11 7 11 7a18.5 18.5 0 0 1-2.2 3.2M1 1l22 22"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/></svg>';

  async function renderHistory() {
    const { shown, hidden } = await TabMasterImages.loadHistory();
    const label = hidden ? 'Show recent images' : 'Hide recent images';
    historyToggleBtn.innerHTML = hidden ? EYE_OFF : EYE;
    historyToggleBtn.title = label;
    historyToggleBtn.setAttribute('aria-label', label);
    historyToggleBtn.setAttribute('aria-pressed', String(!hidden));
    historyClearBtn.classList.toggle('hidden', hidden || shown.length === 0);
    historyGrid.classList.toggle('hidden', hidden || shown.length === 0);
    historyEmpty.classList.toggle('hidden', hidden || shown.length > 0);

    historyGrid.textContent = '';
    shown.forEach((dataUrl, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'history-item' + (dataUrl === imageDataUrl ? ' selected' : '');
      item.title = 'Use this image';
      item.setAttribute('aria-label', `Use recent image ${index + 1}`);
      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = '';
      item.appendChild(img);
      item.addEventListener('click', () => {
        imageDataUrl = dataUrl;
        renderImagePreview();
        renderHistory();
        renderPreview();
      });
      historyGrid.appendChild(item);
    });
  }
  historyToggleBtn.addEventListener('click', async () => {
    const { hidden } = await TabMasterImages.loadHistory();
    await TabMasterImages.setHistoryHidden(!hidden);
    renderHistory();
  });
  historyClearBtn.addEventListener('click', async () => {
    await TabMasterImages.clearHistory();
    renderHistory();
  });

  // ---- apply to: address, coverage and duration
  function currentCondition() {
    return mode === 'tab'
      ? { conditionType: Rules.TAB, conditionValue: '' }
      : Rules.ruleFromScope(mode, addressInput.value);
  }

  // One sentence that says what the rule will do, or what is wrong with it.
  function renderScope() {
    document.querySelectorAll('[data-mode]').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mode));
    document.querySelectorAll('[data-duration]').forEach((btn) => btn.classList.toggle('active', btn.dataset.duration === duration));
    addressInput.classList.toggle('dim', mode === 'tab');
    const typed = Rules.normalizeAddress(addressInput.value);
    addressChips.querySelectorAll('.suggestion-chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.value === typed));

    const condition = currentCondition();
    summary.textContent = '';
    summary.classList.remove('warn');
    if (mode !== 'tab' && !condition.conditionValue) {
      summary.textContent = 'Enter the address this rule should apply to.';
      summary.classList.add('warn');
      return;
    }
    if (mode !== 'tab' && !Rules.matches(condition, tab.url)) {
      summary.textContent = 'This address does not match the page you are on, so the rule will not apply here.';
      summary.classList.add('warn');
      return;
    }

    const append = (text) => summary.append(text);
    const address = document.createElement('strong');
    address.textContent = condition.conditionValue;
    if (mode === 'tab') append('Every page in this tab');
    else {
      summary.append(address);
      append(mode === 'below' ? ' and everything below it' : ' only');
    }
    append(duration === 'temporary' ? '. Until the tab is closed.' : '. Kept until you delete it.');
    const existing = (duration === 'temporary' ? tempRules : rules)
      .some((rule) => Rules.scopeKey(rule) === Rules.scopeKey(condition));
    if (existing) append(' Updates the saved rule.');
  }

  document.querySelectorAll('[data-mode]').forEach((btn) => btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    if (mode === 'tab') duration = 'temporary'; // a rule for every page cannot be permanent
    renderScope();
  }));
  document.querySelectorAll('[data-duration]').forEach((btn) => btn.addEventListener('click', () => {
    duration = btn.dataset.duration;
    if (duration === 'permanent' && mode === 'tab') mode = 'below';
    renderScope();
  }));
  addressInput.addEventListener('input', () => {
    if (mode === 'tab') mode = 'below';
    renderScope();
  });

  function renderChips() {
    addressChips.textContent = '';
    levels.forEach((level, index) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'suggestion-chip';
      chip.textContent = level.label;
      chip.title = level.value;
      chip.dataset.value = level.value;
      // The longest chip is the page itself, every shorter one stands for a section above it.
      chip.addEventListener('click', () => {
        addressInput.value = level.value;
        mode = index === levels.length - 1 ? 'exact' : 'below';
        renderScope();
      });
      addressChips.appendChild(chip);
    });
    addressChips.classList.toggle('hidden', levels.length < 2);
  }

  // Where the form starts: the address and duration of the rule that applies to this tab.
  function initialScope() {
    const address = Rules.pageAddress(tab.url);
    if (!applied) return { duration: 'permanent', mode: 'exact', address };
    const kept = applied.temporary ? 'temporary' : 'permanent';
    if (applied.rule.conditionType === Rules.TAB) return { duration: kept, mode: 'tab', address };
    const scope = Rules.toAddressScope(applied.rule);
    // Rules this form cannot express (ends with, does not contain, ...) only lend their name and icon.
    return scope ? { duration: kept, mode: scope.mode, address: scope.address } : { duration: kept, mode: 'below', address };
  }

  // Fill the form with the rule that applies to this tab, or with defaults for a new one.
  function showTabRule() {
    chrome.storage.local.get(['rules', 'tempTabRules'], (result) => {
      rules = result.rules || [];
      tempRules = Rules.tempRulesOf((result.tempTabRules || {})[tab.id]);
      applied = Rules.pickRule(tempRules, rules, tab.url);
      const rule = applied ? applied.rule : null;

      actionTitle.value = rule ? rule.actionTitle || '' : '';
      const type = rule && ['icon', 'image'].includes(rule.actionIconType) ? rule.actionIconType : 'emoji';
      iconType = type;
      actionEmoji.value = rule && rule.actionIconType === 'emoji' ? rule.actionIconValue || '' : '';
      imageDataUrl = rule && rule.actionIconType === 'image' ? rule.actionIconValue || '' : '';
      iconPicker.set({
        id: rule && rule.actionIconType === 'icon' ? rule.actionIconValue : '',
        color: rule ? rule.actionIconColor : undefined
      });
      syncQuickEmojis();
      renderIconType();
      renderImagePreview();
      renderHistory();

      const scope = initialScope();
      mode = scope.mode;
      duration = scope.duration;
      addressInput.value = scope.address;
      levels = Rules.addressLevels(tab.url);
      renderChips();
      renderScope();
      renderPreview();

      const label = rule ? 'Update rule' : 'Save rule';
      saveRuleBtn.title = label;
      saveRuleBtn.setAttribute('aria-label', label);
      deleteRuleBtn.classList.toggle('hidden', !rule);
    });
  }

  // ---- save
  ruleForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const condition = currentCondition();
    if (mode !== 'tab' && !condition.conditionValue) {
      addressInput.focus();
      return;
    }

    const rule = {
      ...condition,
      actionTitle: actionTitle.value.trim(),
      actionIconType: iconType,
      actionIconValue: iconType === 'image' ? imageDataUrl : iconType === 'icon' ? iconPicker.value.id : actionEmoji.value.trim()
    };
    if (iconType === 'icon') rule.actionIconColor = iconPicker.value.color;
    if (iconType === 'image' && rule.actionIconValue) TabMasterImages.addToHistory(rule.actionIconValue);

    const done = () => {
      ruleForm.classList.add('hidden');
      saveRuleBtn.classList.add('hidden');
      deleteRuleBtn.classList.add('hidden');
      removedNote.classList.add('hidden');
      successMessage.classList.remove('hidden');
      setTimeout(() => window.close(), 900);
    };

    chrome.storage.local.get(['rules', 'tempTabRules'], (result) => {
      const key = Rules.scopeKey(rule);
      const tempTabRules = result.tempTabRules || {};

      if (duration === 'temporary') {
        const list = Rules.tempRulesOf(tempTabRules[tab.id]).filter((r) => Rules.scopeKey(r) !== key);
        tempTabRules[tab.id] = [...list, rule];
        chrome.storage.local.set({ tempTabRules }, done);
        return;
      }

      const current = result.rules || [];
      const index = current.findIndex((r) => Rules.scopeKey(r) === key);
      // A rule for the same address is updated in place, a new address adds another rule.
      const next = current.filter((r, i) => i === index || Rules.scopeKey(r) !== key);
      if (index >= 0) next[next.indexOf(current[index])] = { ...rule, id: current[index].id };
      else next.unshift({ ...rule, id: 'rule_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11) });

      // A temporary rule for the same address or the whole tab would hide what was just saved.
      const left = Rules.tempRulesOf(tempTabRules[tab.id]).filter((r) => ![key, Rules.TAB].includes(Rules.scopeKey(r)));
      if (left.length) tempTabRules[tab.id] = left;
      else delete tempTabRules[tab.id];
      chrome.storage.local.set({ rules: next, tempTabRules }, done);
    });
  });

  // ---- delete the rule that acts on this tab, with Undo
  deleteRuleBtn.addEventListener('click', () => {
    if (!applied) return;
    const target = applied;
    const finished = () => {
      removedNote.classList.remove('hidden');
      showTabRule();
    };

    chrome.storage.local.get(['rules', 'tempTabRules'], (result) => {
      if (target.temporary) {
        const tempTabRules = result.tempTabRules || {};
        const key = Rules.scopeKey(target.rule);
        const list = Rules.tempRulesOf(tempTabRules[tab.id]).filter((r) => Rules.scopeKey(r) !== key);
        if (list.length) tempTabRules[tab.id] = list;
        else delete tempTabRules[tab.id];
        removed = { temp: target.rule };
        chrome.storage.local.set({ tempTabRules }, finished);
        return;
      }
      const current = result.rules || [];
      const index = current.findIndex((r) => r.id === target.rule.id);
      if (index === -1) return;
      removed = { rule: current[index], index };
      current.splice(index, 1);
      chrome.storage.local.set({ rules: current }, finished);
    });
  });

  undoBtn.addEventListener('click', () => {
    const last = removed;
    if (!last) return;
    removed = null;
    const finished = () => {
      removedNote.classList.add('hidden');
      showTabRule();
    };

    chrome.storage.local.get(['rules', 'tempTabRules'], (result) => {
      if (last.temp) {
        const tempTabRules = result.tempTabRules || {};
        tempTabRules[tab.id] = [...Rules.tempRulesOf(tempTabRules[tab.id]), last.temp];
        chrome.storage.local.set({ tempTabRules }, finished);
        return;
      }
      const current = result.rules || [];
      current.splice(last.index, 0, last.rule);
      chrome.storage.local.set({ rules: current }, finished);
    });
  });

  // ---- start: the tab to edit is the active one, or the one named in the address (?tabId=)
  // when the background opens this page in its own window.
  function findTab(callback) {
    const requested = Number(new URLSearchParams(location.search).get('tabId'));
    if (requested) chrome.tabs.get(requested, (found) => callback(chrome.runtime.lastError ? null : found));
    else chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => callback(tabs && tabs[0]));
  }

  findTab((found) => {
    if (!found || !found.url) return;
    tab = found;
    supported = /^(https?|file|ftp):/i.test(tab.url);
    $('unsupportedNote').classList.toggle('hidden', supported);
    chrome.storage.local.get(['extensionEnabled'], (stored) => renderEnabled(stored.extensionEnabled !== false));
    if (supported) showTabRule();
  });
});
