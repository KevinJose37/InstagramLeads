/**
 * Leadstagram Pro — Popup Script
 * 
 * Controls the extension popup (shown when clicking the extension icon).
 */

document.addEventListener('DOMContentLoaded', async () => {

  // ── Check Instagram connection ──
  chrome.runtime.sendMessage({ type: 'GET_TAB_STATUS' }, (response) => {
    const dot = document.getElementById('popup-status-dot');
    const text = document.getElementById('popup-status-text');

    if (response?.isInstagramOpen) {
      dot.classList.add('connected');
      text.textContent = `Conectado a Instagram (${response.tabCount} pestaña${response.tabCount > 1 ? 's' : ''})`;
    } else {
      dot.classList.add('disconnected');
      text.textContent = 'Instagram no está abierto';
    }
  });

  // ── Load daily stats ──
  const stats = await chrome.storage.local.get('LS_daily_stats');
  const dailyStats = stats.LS_daily_stats || {};

  document.getElementById('popup-actions').textContent = dailyStats.actionsCount || 0;
  document.getElementById('popup-dms').textContent = dailyStats.dmsCount || 0;
  document.getElementById('popup-profiles').textContent = dailyStats.profilesScraped || 0;

  // ── Toggle Panel Button ──
  document.getElementById('popup-btn-toggle').addEventListener('click', () => {
    chrome.runtime.sendMessage({
      type: 'SEND_TO_CONTENT',
      data: { type: 'TOGGLE_PANEL' },
    });
    window.close();
  });

  // ── Go to Instagram Button ──
  document.getElementById('popup-btn-instagram').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.instagram.com/' });
    window.close();
  });

});




