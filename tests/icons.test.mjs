// Unit tests for lib/icons.js. Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import '../lib/icons.js';

const I = globalThis.TabMasterIcons;

test('every icon has a unique id, a label and drawing', () => {
  const ids = I.ICONS.map((icon) => icon.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const icon of I.ICONS) {
    assert.match(icon.id, /^[a-z]+$/);
    assert.ok(icon.label && icon.body.startsWith('<'));
  }
});

test('dataUrl draws the icon in the chosen color and rejects unknown ids', () => {
  const url = I.dataUrl('home', '#dc2626');
  assert.ok(url.startsWith('data:image/svg+xml;base64,'));
  const svg = Buffer.from(url.split(',')[1], 'base64').toString('utf8');
  assert.ok(svg.includes('fill="#dc2626"'));
  assert.equal(I.dataUrl('nope', '#dc2626'), '');
});

test('colors that are not plain hex fall back to the default', () => {
  assert.equal(I.safeColor('red;" onload="x'), I.DEFAULT_COLOR);
  assert.equal(I.safeColor(undefined), I.DEFAULT_COLOR);
  assert.equal(I.safeColor('#16A34A'), '#16A34A');
  const svg = Buffer.from(I.dataUrl('home', '"><script>').split(',')[1], 'base64').toString('utf8');
  assert.ok(!svg.includes('script'));
});

test('emojiPickerHint names the shortcut of the platform', () => {
  assert.match(I.emojiPickerHint('Win32'), /Win \+ \./);
  assert.match(I.emojiPickerHint('Windows'), /Win \+ \./);
  assert.match(I.emojiPickerHint('MacIntel'), /Ctrl \+ Cmd \+ Space/);
  assert.equal(I.emojiPickerHint('Linux x86_64'), '');
});
