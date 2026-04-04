/**
 * Leadstagram — Background Service Worker
 * 
 * Handles extension lifecycle, message routing,
 * daily counter resets, badge updates, and API proxying.
 */

// ── Extension Install/Update ──
chrome.runtime.onInstalled.addListener((details) => {
  console.log(`[Leadstagram] ${details.reason === 'install' ? 'Instalado' : 'Actualizado'}`);

  // Set default settings on install
  if (details.reason === 'install') {
    chrome.storage.local.set({
      LS_settings: {
        delayMin: 5000,
        delayMax: 30000,
        actionsPerHour: 20,
        actionsPerDay: 150,
        dmsPerDay: 30,
        followersLimit: 500,
        humanSimLevel: 'medium',
        businessContext: '',
        autoExport: false,
        exportFormat: 'csv',
        panelPosition: { x: null, y: null },
        panelCollapsed: false,
        panelVisible: true,
      },
      LS_scraped_data: [],
      LS_daily_stats: {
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
    console.log('[Leadstagram] Reseteando contadores diarios');
    chrome.storage.local.set({
      LS_daily_stats: {
        date: new Date().toISOString().split('T')[0],
        actionsCount: 0,
        dmsCount: 0,
        profilesScraped: 0,
        errorsCount: 0,
        errorTimestamps: [],
      }
    });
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
      chrome.tabs.query({ url: '*://*.instagram.com/*' }, (tabs) => {
        sendResponse({
          isInstagramOpen: tabs.length > 0,
          tabCount: tabs.length,
          tabs: tabs.map(t => ({ id: t.id, url: t.url, title: t.title })),
        });
      });
      return true;

    case 'SEND_TO_CONTENT':
      if (message.tabId) {
        chrome.tabs.sendMessage(message.tabId, message.data, (response) => {
          sendResponse(response);
        });
        return true;
      }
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

    case 'API_PROXY':
      // Proxy fetch requests from content scripts (MV3 cross-origin restriction)
      _proxyFetch(message.url, message.options)
        .then(result => sendResponse(result))
        .catch(err => sendResponse({ error: err.message }));
      return true; // async

    case 'EXECUTE_LIKE_CLICK':
      // Execute like-click code in the page's MAIN world.
      // Content scripts run in an isolated world where dispatchEvent
      // doesn't reach React. This is the MV3-correct way to bridge that gap.
      chrome.scripting.executeScript({
        target: { tabId: sender.tab.id },
        world: 'MAIN',
        func: () => {
          // Check if already liked first
          const allUnlikeSvgs = document.querySelectorAll('svg[aria-label="Ya no me gusta"], svg[aria-label="Unlike"]');
          for (let i = 0; i < allUnlikeSvgs.length; i++) {
            const btn = allUnlikeSvgs[i].closest('[role="button"]');
            if (btn) {
              const rect = btn.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0 && rect.top >= 0) {
                return 'already_liked';
              }
            }
          }

          // Find ALL possible like SVGs
          const allLikeSvgs = document.querySelectorAll('svg[aria-label="Like"], svg[aria-label="Me gusta"]');
          let targetBtn = null;
          let coords = { x: 0, y: 0 };

          for (let j = 0; j < allLikeSvgs.length; j++) {
            const btn2 = allLikeSvgs[j].closest('[role="button"]');
            if (btn2) {
              const rect2 = btn2.getBoundingClientRect();
              if (rect2.width > 0 && rect2.height > 0 && rect2.top >= 0) {
                targetBtn = btn2;
                coords.x = rect2.left + rect2.width / 2;
                coords.y = rect2.top + rect2.height / 2;
                break;
              }
            }
          }

          if (targetBtn && coords.x > 0) {
            const config = {
              bubbles: true,
              cancelable: true,
              view: window,
              clientX: coords.x,
              clientY: coords.y,
              buttons: 1
            };

            targetBtn.dispatchEvent(new MouseEvent('mousedown', config));
            targetBtn.dispatchEvent(new MouseEvent('mouseup', config));
            targetBtn.dispatchEvent(new MouseEvent('click', config));
            return 'liked';
          }

          return 'not_found';
        },
      }).then((results) => {
        const result = results?.[0]?.result || 'not_found';
        sendResponse({ result });
      }).catch((err) => {
        console.error('[Leadstagram] EXECUTE_LIKE_CLICK error:', err);
        sendResponse({ result: 'not_found', error: err.message });
      });
      return true; // async

    case 'REPORT_USAGE':
      _reportUsage(message.actionType)
        .then(result => sendResponse(result))
        .catch(err => sendResponse({ error: err.message }));
      return true; // async

    default:
      sendResponse({ error: 'Unknown message type' });
  }
});

// ── API Proxy for Content Script ──
async function _proxyFetch(url, options = {}) {
  try {
    const response = await fetch(url, options);
    const contentType = response.headers.get('content-type') || '';
    let body;

    if (contentType.includes('application/json')) {
      body = await response.json();
    } else {
      body = await response.text();
    }

    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      body,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      statusText: 'Network Error',
      error: error.message,
    };
  }
}

// ── Badge Update ──
function _updateBadge(count) {
  const text = count > 0 ? count.toString() : '';
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: '#8B5CF6' });
}

// ── Usage Reporting ──
async function _reportUsage(actionType) {
  try {
    const data = await chrome.storage.local.get(['LS_token']);
    if (!data.LS_token) return { ok: false, error: 'No token' };

    // LS_API_URL matching content.js
    const API_URL = 'http://217.216.85.110:4000';

    return await _proxyFetch(`${API_URL}/api/usage/report`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${data.LS_token}`
      },
      body: JSON.stringify({ actionType }),
    });
  } catch (error) {
    console.error('[Leadstagram] Report usage error:', error);
    return { ok: false, error: error.message };
  }
}

// ── Helpers ──
function _getNextMidnight() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime();
}




