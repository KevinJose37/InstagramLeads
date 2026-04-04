/**
 * Leadstagram Pro — Storage Manager
 * 
 * Wrapper around chrome.storage.local with defaults management,
 * typed getters/setters, and migration support.
 */

const LSStorage = (() => {

  /**
   * Gets a value from chrome.storage.local
   * Falls back to default value if not found.
   */
  async function get(key, defaultValue = null) {
    try {
      const result = await chrome.storage.local.get(key);
      return result[key] !== undefined ? result[key] : defaultValue;
    } catch (e) {
      // Silently return default during early initialization
      return defaultValue;
    }
  }

  /**
   * Sets a value in chrome.storage.local
   */
  async function set(key, value) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch (e) {
      LSLogger.error(`Error escribiendo storage [${key}]`, e.message);
    }
  }

  /**
   * Removes a key from chrome.storage.local
   */
  async function remove(key) {
    try {
      await chrome.storage.local.remove(key);
    } catch (e) {
      LSLogger.error(`Error eliminando storage [${key}]`, e.message);
    }
  }

  /**
   * Gets all stored data
   */
  async function getAll() {
    try {
      return await chrome.storage.local.get(null);
    } catch (e) {
      LSLogger.error('Error leyendo todo el storage', e.message);
      return {};
    }
  }

  /**
   * Clears all extension storage
   */
  async function clearAll() {
    try {
      await chrome.storage.local.clear();
      LSLogger.info('Storage limpiado completamente');
    } catch (e) {
      LSLogger.error('Error limpiando storage', e.message);
    }
  }

  // ── Typed Accessors ──

  /**
   * Get/Set user settings (merged with defaults)
   */
  async function getSettings() {
    const saved = await get(LS_CONSTANTS.STORAGE.SETTINGS, {});
    return { ...LS_CONSTANTS.DEFAULTS.settings, ...saved };
  }

  async function setSettings(settings) {
    const current = await getSettings();
    const merged = { ...current, ...settings };
    await set(LS_CONSTANTS.STORAGE.SETTINGS, merged);
    return merged;
  }

  /**
   * Get/Set daily stats (auto-resets if date changed)
   */
  async function getDailyStats() {
    const today = LSUtils.getTodayKey();
    const stats = await get(LS_CONSTANTS.STORAGE.DAILY_STATS, { ...LS_CONSTANTS.DEFAULTS.dailyStats });

    // Reset if new day
    if (stats.date !== today) {
      const fresh = { ...LS_CONSTANTS.DEFAULTS.dailyStats, date: today };
      await set(LS_CONSTANTS.STORAGE.DAILY_STATS, fresh);
      return fresh;
    }

    return stats;
  }

  async function incrementDailyStat(field, amount = 1) {
    const stats = await getDailyStats();
    stats[field] = (stats[field] || 0) + amount;
    await set(LS_CONSTANTS.STORAGE.DAILY_STATS, stats);
    return stats;
  }

  async function addErrorTimestamp() {
    const stats = await getDailyStats();
    stats.errorsCount = (stats.errorsCount || 0) + 1;
    stats.errorTimestamps = stats.errorTimestamps || [];
    stats.errorTimestamps.push(Date.now());
    // Keep only last 10
    if (stats.errorTimestamps.length > 10) {
      stats.errorTimestamps = stats.errorTimestamps.slice(-10);
    }
    await set(LS_CONSTANTS.STORAGE.DAILY_STATS, stats);
    return stats;
  }

  /**
   * Get/Set message templates
   */
  async function getTemplates() {
    return await get(LS_CONSTANTS.STORAGE.TEMPLATES, LS_CONSTANTS.DEFAULTS.templates);
  }

  async function setTemplates(templates) {
    await set(LS_CONSTANTS.STORAGE.TEMPLATES, templates);
  }

  /**
   * Add scraped profile data
   */
  async function addScrapedProfile(profileData) {
    const profiles = await get(LS_CONSTANTS.STORAGE.SCRAPED_DATA, []);
    // Check if profile already exists, update if so
    const existingIdx = profiles.findIndex(p => p.username === profileData.username);
    if (existingIdx >= 0) {
      profiles[existingIdx] = { ...profiles[existingIdx], ...profileData, updatedAt: new Date().toISOString() };
    } else {
      profiles.push({ ...profileData, scrapedAt: new Date().toISOString() });
    }
    await set(LS_CONSTANTS.STORAGE.SCRAPED_DATA, profiles);
    return profiles;
  }

  async function getScrapedProfiles() {
    return await get(LS_CONSTANTS.STORAGE.SCRAPED_DATA, []);
  }

  async function clearScrapedProfiles() {
    await set(LS_CONSTANTS.STORAGE.SCRAPED_DATA, []);
  }

  return {
    get,
    set,
    remove,
    getAll,
    clearAll,
    getSettings,
    setSettings,
    getDailyStats,
    incrementDailyStat,
    addErrorTimestamp,
    getTemplates,
    setTemplates,
    addScrapedProfile,
    getScrapedProfiles,
    clearScrapedProfiles,
  };

})();




