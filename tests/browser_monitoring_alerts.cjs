// Component browser check: real HTML/CSS and panel functions, disposable state.
// No Hermes server, provider, credentials or live API is used.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const artifacts = path.join(root, '.playwright-mcp', 'monitoring-alerts');
fs.mkdirSync(artifacts, {recursive: true});
const panels = read('static/panels.js');
const boot = read('static/boot.js');
const extract = (source, name) => {
  const match = source.match(new RegExp(`(?:async )?function ${name}\\([^]*?\\n}`));
  if (!match) throw new Error(`Missing function ${name}`);
  return match[0];
};
const functions = [
  'switchPanel', '_closeMobileSidebarAfterPanelSelection', '_availableSidebarPanels',
  '_sanitizeTabPanelList', '_getHiddenTabs', '_setHiddenTabs', '_getTabOrder',
  '_orderedSidebarPanels', '_applyTabOrder', '_applyTabVisibility',
  '_tabVisibilityChipForcedOff', '_renderTabVisibilityChips', '_toggleTabVisibilityChip',
].map(name => extract(panels, name)).join('\n');
const mobile = ['_setPanelInert', '_releaseFocusFromClosedPanel', 'closeMobileSidebar']
  .map(name => extract(boot, name)).join('\n');
const setup = `
let _currentPanel='chat', _hiddenTabsResolved=null, _tabVisibilityDragSuppressUntil=0;
const _HIDDEN_TABS_LS_KEY='test-hidden', _TAB_ORDER_LS_KEY='test-order';
const _ALWAYS_VISIBLE_TABS=new Set(['chat','settings']);
${panels.match(/const MAIN_VIEW_PANELS = .*;/)[0]}
const $=id=>document.getElementById(id);
const _isDesktopWidth=()=>innerWidth>640, _isPhoneWidthViewport=()=>innerWidth<=640;
const _isCompactWorkspaceViewport=()=>innerWidth<=900;
const _beforePanelSwitch=()=>true, _beginSettingsPanelSession=()=>{};
const _syncLogsAutoRefresh=()=>{}, _resyncChatSidebarAfterPanelSwitch=()=>{};
const syncAppTitlebar=()=>{}, syncTopbar=()=>{}, loadSettingsPanel=()=>{};
const switchSettingsSection=()=>{}, _currentSettingsSection='appearance';
const _wireTabChipDrag=()=>{}, _renderDashboardVisibilityChip=()=>null;
const _scheduleAppearanceAutosave=()=>{};
${functions}
${mobile}
`;
const baseline = execFileSync('git', ['-c', `safe.directory=${root.replaceAll('\\', '/')}`,
  'show', 'HEAD:static/index.html'], {cwd: root, encoding: 'utf8', maxBuffer: 2e6})
  .replaceAll('__WEBUI_VERSION__', 'before-alert');
// Keep the base version unchanged, as when a slow Git dirty probe times out.
// Removing the feature revision intentionally reproduces the mixed UI bug.
const currentHtml = read('static/index.html').replaceAll('__WEBUI_VERSION__',
  'before-alert').replaceAll(process.env.ALERT_TEST_OLD_ASSET_VERSION
    ? '-monitoring-alerts-1' : '__NO_REVISION_TO_REMOVE__', '');
const baselineCss = execFileSync('git', ['-c', `safe.directory=${root.replaceAll('\\', '/')}`,
  'show', 'HEAD:static/style.css'], {cwd: root, encoding: 'utf8', maxBuffer: 4e6});
const baselinePanels = execFileSync('git', ['-c', `safe.directory=${root.replaceAll('\\', '/')}`,
  'show', 'HEAD:static/panels.js'], {cwd: root, encoding: 'utf8', maxBuffer: 4e6});
const baselineLocale = execFileSync('git', ['-c', `safe.directory=${root.replaceAll('\\', '/')}`,
  'show', 'HEAD:static/i18n.js'], {cwd: root, encoding: 'utf8', maxBuffer: 4e6});
const assetUrl = (html, name) => new URL(
  html.match(new RegExp(`(?:href|src)="(static/${name}[^\"]*)"`))[1].replaceAll('&amp;', '&'),
  'http://monitoring-alerts.test/').href;
const isStale = name => assetUrl(currentHtml, name) === assetUrl(baseline, name);

(async () => {
  const browser = await chromium.launch({headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined});
  try {
    for (const [label, width, height] of [['desktop',1440,900],['narrow',820,900],['mobile',390,844]]) {
      for (const before of [true, false]) {
        const context = await browser.newContext({viewport:{width,height},hasTouch:width<641});
        await context.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (route.request().isNavigationRequest()) {
            return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'});
          }
          if (url.pathname.endsWith('style.css')) {
            // Reproduce an already-open browser with old, still-fresh asset URLs.
            return route.fulfill({contentType:'text/css',body:before||isStale('style.css')?baselineCss:read('static/style.css')});
          }
          return route.fulfill({status:204,body:''});
        });
        const page = await context.newPage();
        const errors=[];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('http://monitoring-alerts.test');
        const html=(before?baseline:currentHtml)
          .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
        await page.setContent(html);
        await page.evaluate(() => document.documentElement.classList.add('dark'));
        // Local stylesheet has been intercepted above; no real network access.
        await page.addScriptTag({content:before||isStale('i18n.js')?baselineLocale:read('static/i18n.js')});
        const panelSetup = !before&&isStale('panels.js')
          ? setup.replace(panels.match(/const MAIN_VIEW_PANELS = .*;/)[0], baselinePanels.match(/const MAIN_VIEW_PANELS = .*;/)[0])
          : setup;
        await page.addScriptTag({content:panelSetup});
        if (!before) {
          await page.addScriptTag({content:read('static/alerts.js')});
          await page.evaluate(() => {
            _setHiddenTabs(['skills','kanban','memory']);
            _applyTabVisibility(_getHiddenTabs());
          });
          if (width<641) {
            await page.evaluate(() => document.querySelector('.sidebar').classList.add('mobile-open'));
          }
          const nav=page.locator(width<641?'.sidebar-nav [data-panel="alerts"]':'.rail [data-panel="alerts"]');
          if(width<641)await nav.tap();
          else await nav.click();
          await page.locator('#mainAlerts').waitFor({state:'visible'});
          if(width<641)await page.locator('.sidebar').waitFor({state:'hidden'});
          assert.equal(await page.locator('#monitoringAlertsTitle').evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.locator('#mainChat').isVisible(),false);
          await page.locator('[data-alert-filter="unread"]').focus();
          await page.keyboard.press('Enter');
          assert.equal(await page.locator('[data-alert-filter="unread"]').getAttribute('aria-pressed'),'true');
          assert.equal(await page.locator('#monitoringAlertsEmptyTitle').textContent(),'No unread monitoring alerts');
          if(width<641)await page.locator('[data-alert-filter="all"]').tap();
          else await page.locator('[data-alert-filter="all"]').click();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth>innerWidth),false);
          if(width<641)assert.equal(await page.locator('.sidebar').getAttribute('inert'),'');
          await page.screenshot({path:path.join(artifacts,`${label}-after.png`),fullPage:true,animations:'disabled'});
          // Exercise the actual Preferences chip handler and both mirrored navs.
          await page.evaluate(() => {
            _currentPanel='settings';
            document.querySelectorAll('[data-panel]').forEach(el=>el.classList.toggle('active',el.dataset.panel==='settings'));
            document.querySelector('main.main').className='main showing-settings';
            document.querySelectorAll('.settings-pane').forEach(el=>el.style.display='none');
            const host=document.createElement('div');
            host.id='test-chip-host';
            host.appendChild(document.getElementById('tabVisibilityChips'));
            document.getElementById('mainSettings').appendChild(host);
            _renderTabVisibilityChips();
          });
          const chip=page.locator('[data-tab-panel="alerts"]');
          await chip.click();
          assert.equal(await chip.getAttribute('aria-checked'),'false');
          assert.equal(await page.locator('[data-panel="alerts"].nav-tab-hidden').count(),2);
          await chip.click();
          assert.equal(await chip.getAttribute('aria-checked'),'true');
          await page.evaluate(() => switchPanel('chat'));
          assert.equal(await page.locator('#mainAlerts').isVisible(),false);
          assert.equal(await page.locator('#mainChat').isVisible(),true);
        } else {
          await page.screenshot({path:path.join(artifacts,`${label}-before.png`),fullPage:true});
        }
        assert.deepEqual(errors,[]);
        console.log(`${label} ${before?'before':'after'}: PASS`);
        await context.close();
      }
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
