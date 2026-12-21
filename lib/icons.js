/**
 * Built-in tab icons: a set of simple line icons that is drawn on a colored, rounded square.
 * A rule stores the icon's id in `actionIconValue` and the color in `actionIconColor`.
 */
(function (root) {
  'use strict';

  const DEFAULT_COLOR = '#2563eb';

  const COLORS = [
    { value: '#2563eb', label: 'Blue' },
    { value: '#7c3aed', label: 'Violet' },
    { value: '#db2777', label: 'Pink' },
    { value: '#dc2626', label: 'Red' },
    { value: '#ea580c', label: 'Orange' },
    { value: '#ca8a04', label: 'Yellow' },
    { value: '#16a34a', label: 'Green' },
    { value: '#0891b2', label: 'Teal' },
    { value: '#475569', label: 'Slate' },
    { value: '#111827', label: 'Black' }
  ];

  // 24 x 24 outlines, drawn with a round 2 px stroke.
  const ICONS = [
    { id: 'home', label: 'Home', body: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>' },
    { id: 'briefcase', label: 'Work', body: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>' },
    { id: 'mail', label: 'Mail', body: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>' },
    { id: 'calendar', label: 'Calendar', body: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>' },
    { id: 'chat', label: 'Chat', body: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1.1-4.5A8 8 0 1121 12z"/>' },
    { id: 'code', label: 'Code', body: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>' },
    { id: 'terminal', label: 'Terminal', body: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>' },
    { id: 'database', label: 'Database', body: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>' },
    { id: 'cloud', label: 'Cloud', body: '<path d="M7 18a4 4 0 01-.5-8A6 6 0 0118 9.5 4.5 4.5 0 0117.5 18H7z"/>' },
    { id: 'globe', label: 'Web', body: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>' },
    { id: 'cart', label: 'Shopping', body: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11L21 7H6"/>' },
    { id: 'chart', label: 'Chart', body: '<path d="M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-3"/>' },
    { id: 'document', label: 'Document', body: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>' },
    { id: 'folder', label: 'Folder', body: '<path d="M3 6a2 2 0 012-2h4l2 3h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V6z"/>' },
    { id: 'book', label: 'Book', body: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4z"/><path d="M5 17a3 3 0 013-3h11"/>' },
    { id: 'music', label: 'Music', body: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>' },
    { id: 'video', label: 'Video', body: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>' },
    { id: 'image', label: 'Image', body: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/>' },
    { id: 'game', label: 'Games', body: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.5 12.5h5M16 11h.01M18.5 14h.01"/>' },
    { id: 'star', label: 'Star', body: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 3 1.1-6.2L3 9.7l6.2-.9L12 3z"/>' },
    { id: 'heart', label: 'Heart', body: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z"/>' },
    { id: 'bookmark', label: 'Bookmark', body: '<path d="M6 3h12v18l-6-4-6 4V3z"/>' },
    { id: 'bell', label: 'Notifications', body: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4l2-2zM10 21h4"/>' },
    { id: 'lock', label: 'Private', body: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>' },
    { id: 'shield', label: 'Security', body: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/>' },
    { id: 'settings', label: 'Settings', body: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>' },
    { id: 'edit', label: 'Edit', body: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1z"/><path d="M14 7l3 3"/>' },
    { id: 'bolt', label: 'Fast', body: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>' },
    { id: 'target', label: 'Goal', body: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>' },
    { id: 'flag', label: 'Flag', body: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>' },
    { id: 'pin', label: 'Place', body: '<path d="M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>' },
    { id: 'clock', label: 'Time', body: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
    { id: 'search', label: 'Search', body: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>' },
    { id: 'user', label: 'Person', body: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>' },
    { id: 'idea', label: 'Idea', body: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z"/>' },
    { id: 'coffee', label: 'Break', body: '<path d="M4 8h13v6a5 5 0 01-5 5H9a5 5 0 01-5-5V8zM17 10h2a2 2 0 010 4h-2M8 3v2M12 3v2"/>' }
  ];

  const byId = new Map(ICONS.map((icon) => [icon.id, icon]));
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function safeColor(color) {
    return /^#[0-9a-f]{6}$/i.test(color || '') ? color : DEFAULT_COLOR;
  }

  function has(id) {
    return byId.has(id);
  }

  // The icon on its colored square, as the tab shows it. Empty for an unknown id.
  function dataUrl(id, color) {
    const icon = byId.get(id);
    if (!icon) return '';
    const svg = `<svg xmlns="${SVG_NS}" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${safeColor(color)}"/>`
      + `<g transform="translate(4 4)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${icon.body}</g></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(svg);
  }

  // A small <svg> element for pickers and lists. The outline takes the text color.
  function createGlyph(id, size = 20) {
    const icon = byId.get(id);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (icon) svg.innerHTML = icon.body; // fixed markup from this file
    return svg;
  }

  // A rule's icon shown as a little colored square, for lists.
  function createBadge(id, color, size = 20) {
    const badge = document.createElement('span');
    badge.className = 'tm-icon-badge';
    badge.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;`
      + `border-radius:${Math.round(size / 4.5)}px;color:#fff;background:${safeColor(color)};`;
    badge.appendChild(createGlyph(id, Math.round(size * 0.75)));
    return badge;
  }

  /**
   * Builds the picker: a grid of icons and a row of colors. The page styles the classes
   * tm-icon-picker, tm-icon-grid, tm-icon-option, tm-color-row, tm-color-option and "selected".
   * Calls onChange({ id, color }) after every pick.
   */
  function createPicker({ id = '', color = DEFAULT_COLOR, onChange = () => {} } = {}) {
    const state = { id: has(id) ? id : '', color: safeColor(color) };
    const element = document.createElement('div');
    element.className = 'tm-icon-picker';

    const grid = document.createElement('div');
    grid.className = 'tm-icon-grid';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Icon');
    const row = document.createElement('div');
    row.className = 'tm-color-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Icon color');
    element.append(grid, row);

    function render() {
      grid.querySelectorAll('.tm-icon-option').forEach((btn) => {
        const on = btn.dataset.id === state.id;
        btn.classList.toggle('selected', on);
        btn.setAttribute('aria-pressed', String(on));
      });
      row.querySelectorAll('.tm-color-option').forEach((btn) => {
        const on = btn.dataset.color === state.color;
        btn.classList.toggle('selected', on);
        btn.setAttribute('aria-pressed', String(on));
      });
    }

    ICONS.forEach((icon) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tm-icon-option';
      btn.dataset.id = icon.id;
      btn.title = icon.label;
      btn.setAttribute('aria-label', icon.label);
      btn.appendChild(createGlyph(icon.id, 20));
      btn.addEventListener('click', () => {
        state.id = icon.id;
        render();
        onChange({ ...state });
      });
      grid.appendChild(btn);
    });

    COLORS.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tm-color-option';
      btn.dataset.color = c.value;
      btn.title = c.label;
      btn.setAttribute('aria-label', c.label);
      btn.style.background = c.value;
      btn.addEventListener('click', () => {
        state.color = c.value;
        render();
        onChange({ ...state });
      });
      row.appendChild(btn);
    });

    render();
    return {
      element,
      get value() { return { ...state }; },
      set(next) {
        state.id = has(next.id) ? next.id : '';
        state.color = safeColor(next.color);
        render();
      }
    };
  }

  // How to open the system's emoji picker, for the platform this runs on. Empty when unknown.
  function emojiPickerHint(platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '') {
    if (/win/i.test(platform)) return 'More emojis: press Win + . (period)';
    if (/mac|iphone|ipad/i.test(platform)) return 'More emojis: press Ctrl + Cmd + Space';
    return '';
  }

  root.TabMasterIcons = { ICONS, COLORS, DEFAULT_COLOR, has, safeColor, dataUrl, createGlyph, createBadge, createPicker, emojiPickerHint };
})(globalThis);
