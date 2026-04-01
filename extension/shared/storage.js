/**
 * InstaLeads Pro — Storage Manager
 * 
 * Wrapper around chrome.storage.local with defaults management,
 * typed getters/setters, and migration support.
 */

const ILStorage = (() => {

  /**
   * Gets a value from chrome.storage.local
   * Falls back to default value if not found.
   */
  async function get(key, defaultValue = null) {
    try {
      const result = await chrome.storage.local.get(key);
      return result[key] !== undefined ? result[key] : defaultValue;
    } catch (e) {
      ILLogger.error(`Error leyendo storage [${key}]`, e.message);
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
      ILLogger.error(`Error escribiendo storage [${key}]`, e.message);
    }
  }

  /**
   * Removes a key from chrome.storage.local
   */
  async function remove(key) {
    try {
      await chrome.storage.local.remove(key);
    } catch (e) {
      ILLogger.error(`Error eliminando storage [${key}]`, e.message);
    }
  }

  /**
   * Gets all stored data
   */
  async function getAll() {
    try {
      return await chrome.storage.local.get(null);
    } catch (e) {
      ILLogger.error('Error leyendo todo el storage', e.message);
      return {};
    }
  }

  /**
   * Clears all extension storage
   */
  async function clearAll() {
    try {
      await chrome.storage.local.clear();
      ILLogger.info('Storage limpiado completamente');
    } catch (e) {
      ILLogger.error('Error limpiando storage', e.message);
    }
  }

  // ── Typed Accessors ──

  /**
   * Get/Set user settings (merged with defaults)
   */
  async function getSettings() {
    const saved = await get(IL_CONSTANTS.STORAGE.SETTINGS, {});
    return { ...IL_CONSTANTS.DEFAULTS.settings, ...saved };
  }

  async function setSettings(settings) {
    const current = await getSettings();
    const merged = { ...current, ...settings };
    await set(IL_CONSTANTS.STORAGE.SETTINGS, merged);
    return merged;
  }

  /**
   * Get/Set daily stats (auto-resets if date changed)
   */
  async function getDailyStats() {
    const today = ILUtils.getTodayKey();
    const stats = await get(IL_CONSTANTS.STORAGE.DAILY_STATS, { ...IL_CONSTANTS.DEFAULTS.dailyStats });

    // Reset if new day
    if (stats.date !== today) {
      const fresh = { ...IL_CONSTANTS.DEFAULTS.dailyStats, date: today };
      await set(IL_CONSTANTS.STORAGE.DAILY_STATS, fresh);
      return fresh;
    }

    return stats;
  }

  async function incrementDailyStat(field, amount = 1) {
    const stats = await getDailyStats();
    stats[field] = (stats[field] || 0) + amount;
    await set(IL_CONSTANTS.STORAGE.DAILY_STATS, stats);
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
    await set(IL_CONSTANTS.STORAGE.DAILY_STATS, stats);
    return stats;
  }

  /**
   * Get/Set message templates
   */
  async function getTemplates() {
    return await get(IL_CONSTANTS.STORAGE.TEMPLATES, IL_CONSTANTS.DEFAULTS.templates);
  }

  async function setTemplates(templates) {
    await set(IL_CONSTANTS.STORAGE.TEMPLATES, templates);
  }

  /**
   * Add scraped profile data
   */
  async function addScrapedProfile(profileData) {
    const profiles = await get(IL_CONSTANTS.STORAGE.SCRAPED_DATA, []);
    // Check if profile already exists, update if so
    const existingIdx = profiles.findIndex(p => p.username === profileData.username);
    if (existingIdx >= 0) {
      profiles[existingIdx] = { ...profiles[existingIdx], ...profileData, updatedAt: new Date().toISOString() };
    } else {
      profiles.push({ ...profileData, scrapedAt: new Date().toISOString() });
    }
    await set(IL_CONSTANTS.STORAGE.SCRAPED_DATA, profiles);
    return profiles;
  }

  async function getScrapedProfiles() {
    return await get(IL_CONSTANTS.STORAGE.SCRAPED_DATA, []);
  }

  async function clearScrapedProfiles() {
    await set(IL_CONSTANTS.STORAGE.SCRAPED_DATA, []);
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
