const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('page and service worker request the same revised Alert assets', () => {
  const html = read('static/index.html');
  const context = {self: {addEventListener() {}}};
  vm.createContext(context);
  vm.runInContext(read('static/sw.js') + '\nglobalThis.shellAssets = SHELL_ASSETS;', context);
  for (const file of ['style.css', 'panels.js', 'i18n.js', 'alerts.js']) {
    const url = html.match(new RegExp(`(?:href|src)="(static/${file}[^\"]*)"`))[1];
    assert.ok(context.shellAssets.includes('./' + url), `${file} cache URL must match the page`);
  }
});

test('navigation closes the drawer and focuses content only when switching succeeds', async () => {
  const buttons = [0, 1].map(() => ({
    addEventListener(event, handler) { this[event] = handler; },
  }));
  let changed = false;
  let closed = 0;
  let focused = 0;
  const context = {
    document: {
      querySelectorAll: selector => selector === '.nav-tab[data-panel="alerts"]' ? buttons : [],
      getElementById: id => id === 'monitoringAlertsTitle' ? {focus() { focused++; }} : null,
    },
    async switchPanel(name, options) {
      assert.equal(name, 'alerts');
      assert.equal(options.fromRailClick, true);
      return changed;
    },
    _closeMobileSidebarAfterPanelSelection() { closed++; },
  };
  vm.createContext(context);
  vm.runInContext(read('static/alerts.js'), context);
  await buttons[0].click();
  assert.equal(closed, 0);
  assert.equal(focused, 0);
  changed = true;
  for (const button of buttons) await button.click();
  assert.equal(closed, 2);
  assert.equal(focused, 2);
});

test('filters update pressed state and empty copy without contacting a backend', () => {
  const buttons = ['all', 'unread'].map(filter => ({
    dataset: {alertFilter: filter},
    attrs: {},
    setAttribute(key, value) { this.attrs[key] = value; },
    addEventListener(event, handler) { this[event] = handler; },
  }));
  const empty = {textContent: '', setAttribute() {}};
  const context = {
    document: {
      querySelectorAll: selector => selector === '[data-alert-filter]' ? buttons : [],
      getElementById: id => id === 'monitoringAlertsEmptyTitle' ? empty : null,
    },
    t: key => key,
  };
  vm.createContext(context);
  vm.runInContext(read('static/alerts.js'), context);
  assert.equal(buttons[0].attrs['aria-pressed'], 'true');
  assert.equal(buttons[1].attrs['aria-pressed'], 'false');
  assert.equal(empty.textContent, 'alerts_empty_title');
  buttons[1].click();
  assert.equal(buttons[0].attrs['aria-pressed'], 'false');
  assert.equal(buttons[1].attrs['aria-pressed'], 'true');
  assert.equal(empty.textContent, 'alerts_empty_unread');
  context.setMonitoringAlertFilter('invalid');
  assert.equal(buttons[1].attrs['aria-pressed'], 'true');
  buttons[0].click();
  assert.equal(empty.textContent, 'alerts_empty_title');
});
