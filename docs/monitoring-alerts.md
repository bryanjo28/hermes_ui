# Monitoring alerts

The **Alert** sidebar entry opens a monitoring inbox. It is available in the
desktop rail and mobile navigation, and can be hidden or reordered through
Preferences like the other optional panels.

This first version is a UI placeholder. **All** and **Unread** filters are
available, but no monitoring service is connected and no example incidents are
shown as real data. The empty state does not indicate that monitored systems
are healthy. There are no background requests or notifications.

The planned monitoring list will show time, source, message, severity
(Info / Warning / Critical), and read status. The backend endpoint, payload,
profile ownership, refresh behavior, and read-status persistence must be agreed
before connecting real data. Until then, the filter is transient browser state;
no monitoring records or read states are written to Hermes storage.

## Applying local UI edits

New HTML served with unchanged asset URLs can combine new markup with cached
CSS, panel JavaScript or translations. This shows Alert below Chat, unstyled
filter buttons, or untranslated keys. The three affected assets carry the same
`-monitoring-alerts-1` revision in both index.html and the service-worker cache
list, so introducing Alert invalidates them together even if the Git-derived
version stays unchanged. This can happen when the Git dirty probe times out on
a mounted checkout. Reload the page to fetch the revised URLs. Future edits to
these assets should update this revision consistently if the base version has
not changed; a server restart alone does not guarantee a new Git version.

## Verification

Run `node --test tests/monitoring_alerts.test.cjs` for the filter and navigation
handler checks. With Playwright available, run `node tests/browser_monitoring_alerts.cjs`
for component checks and screenshots at 1440, 820, and 390 pixels. The fixture
uses the real markup, stylesheet, navigation and filter functions with API access
disabled. It stubs unrelated settings guards and tests the Preferences chip in a
test host; it does not prove the complete live application or backend flow.
It also exercises the real locale bundle and simulates old cached shell assets.
Setting `ALERT_TEST_OLD_ASSET_VERSION=1` deliberately reuses the old asset version
and should fail the Alert/Chat visibility check, reproducing the mixed UI bug.
Also run the neighboring sidebar tests through
`./scripts/test.sh -q tests/test_sidebar_tab_visibility.py tests/test_sidebar_tab_order.py`.

For a browser check, open Alert on desktop and from the mobile menu, use both
filters with keyboard and touch, return to Chat, and toggle Alert in Preferences.
The empty state should remain readable without horizontal scrolling at narrow
widths. Monitoring integration is intentionally not verified in this version.
