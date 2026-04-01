/**
 * InstaLeads Pro — Background Service Worker
 * 
 * Handles extension lifecycle, message routing,
 * daily counter resets, and badge updates.
 */

// ── Extension Install/Update ──
chrome.runtime.onInstalled.addListener((details) => {
  console.log(`[InstaLeads Pro] ${details.reason === 'install' ? 'Instalado' : 'Actualizado'}`);

  // Set default settings on install
  if (details.reason === 'install') {
    chrome.storage.local.set({
      il_settings: {
        delayMin: 5000,
        delayMax: 30000,
        actionsPerHour: 20,
        actionsPerDay: 150,
        dmsPerDay: 30,
        followersLimit: 500,
        humanSimLevel: 'medium',
        autoExport: false,
        exportFormat: 'csv',
        panelPosition: { x: null, y: null },
        panelCollapsed: false,
        panelVisible: true,
        myName: '',
      },
      il_templates: [
        {
          id: 'default_1',
          name: 'Presentación básica',
          text: 'Hola {username}, vi tu perfil y me pareció muy interesante tu contenido. ¿Podríamos conversar?',
          isDefault: true,
        },
        {
          id: 'default_2',
          name: 'Propuesta de colaboración',
          text: 'Hola {username}, soy {myName}. Me encantaría explorar una posible colaboración contigo. ¿Tienes un momento para hablar?',
          isDefault: true,
        }
      ],
      il_scraped_data: [],
      il_daily_stats: {
        date: new Date().toISOString().split('T')[0],
        actionsCount: 0,
        dmsCount: 0,
        profilesScraped: 0,
        errorsCount: 0,
        errorTimestamps: [],
      }
    });
  }

  // Create daily reset alarm
  chrome.alarms.create('dailyReset', {
    when: _getNextMidnight(),
    periodInMinutes: 24 * 60,
  });
});

// ── Alarm Handler ──
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'dailyReset') {
    console.log('[InstaLeads Pro] Reseteando contadores diarios');
    chrome.storage.local.set({
      il_daily_stats: {
        date: new Date().toISOString().split('T')[0],
        actionsCount: 0,
        dmsCount: 0,
        profilesScraped: 0,
        errorsCount: 0,
        errorTimestamps: [],
      }
    });
    // Reset badge
    chrome.action.setBadgeText({ text: '' });
  }
});

// ── Message Handler ──
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'UPDATE_BADGE':
      _updateBadge(message.count);
      sendResponse({ ok: true });
      break;

    case 'GET_TAB_STATUS':
      // Check if Instagram is open in any tab
      chrome.tabs.query({ url: '*://*.instagram.com/*' }, (tabs) => {
        sendResponse({
          isInstagramOpen: tabs.length > 0,
          tabCount: tabs.length,
          tabs: tabs.map(t => ({ id: t.id, url: t.url, title: t.title })),
        });
      });
      return true; // async

    case 'SEND_TO_CONTENT':
      // Forward message to content script
      if (message.tabId) {
        chrome.tabs.sendMessage(message.tabId, message.data, (response) => {
          sendResponse(response);
        });
        return true;
      }
      // Send to all Instagram tabs
      chrome.tabs.query({ url: '*://*.instagram.com/*' }, (tabs) => {
        if (tabs.length > 0) {
          chrome.tabs.sendMessage(tabs[0].id, message.data, (response) => {
            sendResponse(response);
          });
        } else {
          sendResponse({ error: 'No Instagram tab found' });
        }
      });
      return true;

    default:
      sendResponse({ error: 'Unknown message type' });
  }
});

// ── Badge Update ──
function _updateBadge(count) {
  const text = count > 0 ? count.toString() : '';
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: '#8B5CF6' });
}

// ── Helpers ──
function _getNextMidnight() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime();
}
