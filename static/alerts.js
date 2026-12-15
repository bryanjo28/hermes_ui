// UI placeholder: monitoring transport and read-status ownership belong to the
// future backend integration. Do not infer monitoring health from an empty inbox.
function setMonitoringAlertFilter(filter) {
  if (filter !== 'all' && filter !== 'unread') return;
  document.querySelectorAll('[data-alert-filter]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.alertFilter === filter));
  });
  const title = document.getElementById('monitoringAlertsEmptyTitle');
  if (title) {
    const key = filter === 'unread' ? 'alerts_empty_unread' : 'alerts_empty_title';
    title.setAttribute('data-i18n', key);
    title.textContent = t(key);
  }
}

document.querySelectorAll('[data-alert-filter]').forEach(button => {
  button.addEventListener('click', () => setMonitoringAlertFilter(button.dataset.alertFilter));
});
document.querySelectorAll('.nav-tab[data-panel="alerts"]').forEach(button => {
  button.addEventListener('click', async () => {
    const changed = await switchPanel('alerts', {fromRailClick: true});
    if (!changed) return;
    _closeMobileSidebarAfterPanelSelection();
    document.getElementById('monitoringAlertsTitle')?.focus();
  });
});
setMonitoringAlertFilter('all');
