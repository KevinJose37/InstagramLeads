/**
 * Leadstagram Pro — Auth Stub
 * 
 * Stub module for future authentication integration.
 * Currently operates in "developer mode" — all features unlocked.
 * Ready to swap with real API calls when backend is connected.
 */

const ILAuth = (() => {

  const DEV_MODE = true;

  /**
   * Mock login — returns a fake JWT token
   */
  async function login(email, password) {
    if (DEV_MODE) {
      LSLogger.info('Auth: Modo desarrollador — login simulado');
      const mockToken = 'dev_' + btoa(JSON.stringify({
        email,
        plan: 'developer',
        exp: Date.now() + 24 * 60 * 60 * 1000,
      }));
      await LSStorage.set(LS_CONSTANTS.STORAGE.AUTH_TOKEN, mockToken);
      return { success: true, token: mockToken };
    }

    // Future: Real API call
    // const response = await fetch(API_URL + '/api/login', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify({ email, password }),
    // });
    // return await response.json();
  }

  /**
   * Mock token validation — always returns valid in dev mode
   */
  async function validateToken() {
    if (DEV_MODE) {
      return { valid: true, plan: 'developer' };
    }

    // Future: Real API call
    // const token = await LSStorage.get(LS_CONSTANTS.STORAGE.AUTH_TOKEN);
    // const response = await fetch(API_URL + '/api/validate-token', {
    //   headers: { 'Authorization': `Bearer ${token}` },
    // });
    // return await response.json();
  }

  /**
   * Mock get user plan — returns full developer plan
   */
  async function getUserPlan() {
    if (DEV_MODE) {
      return {
        plan: 'developer',
        features: {
          scraping: true,
          messaging: true,
          export: true,
          templates: true,
          aiMessages: false, // Not yet implemented
          batchScrape: true,
          unlimitedFollowers: false,
        },
        limits: {
          actionsPerDay: 999,
          dmsPerDay: 999,
          followersPerScrape: 500,
        }
      };
    }

    // Future: Real API call
    // const token = await LSStorage.get(LS_CONSTANTS.STORAGE.AUTH_TOKEN);
    // const response = await fetch(API_URL + '/api/get-user-plan', {
    //   headers: { 'Authorization': `Bearer ${token}` },
    // });
    // return await response.json();
  }

  /**
   * Logout — clears stored token
   */
  async function logout() {
    await LSStorage.remove(LS_CONSTANTS.STORAGE.AUTH_TOKEN);
    await LSStorage.remove(LS_CONSTANTS.STORAGE.USER_PLAN);
    LSLogger.info('Auth: Sesión cerrada');
  }

  /**
   * Check if user is authenticated (dev mode = always true)
   */
  async function isAuthenticated() {
    if (DEV_MODE) return true;
    const token = await LSStorage.get(LS_CONSTANTS.STORAGE.AUTH_TOKEN);
    return !!token;
  }

  return {
    login,
    validateToken,
    getUserPlan,
    logout,
    isAuthenticated,
    DEV_MODE,
  };

})();




