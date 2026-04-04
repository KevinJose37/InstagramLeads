/**
 * Leadstagram Pro — Anti-Block Guard
 * 
 * Rate limiting, error detection, circuit breaker, and
 * exponential backoff to prevent Instagram from blocking the account.
 */

const LSAntiBlock = (() => {

  let _consecutiveErrors = 0;
  let _isCircuitBroken = false;
  let _circuitBrokenUntil = null;
  let _sessionStartTime = null;
  let _listeners = [];

  /**
   * Register a listener for anti-block events
   */
  function onEvent(callback) {
    _listeners.push(callback);
    return () => { _listeners = _listeners.filter(l => l !== callback); };
  }

  function _emit(event, data) {
    _listeners.forEach(cb => { try { cb(event, data); } catch(e) {/* */} });
  }

  /**
   * Initializes the guard for a new session
   */
  function startSession() {
    _sessionStartTime = Date.now();
    _consecutiveErrors = 0;
    _isCircuitBroken = false;
    _circuitBrokenUntil = null;
    LSLogger.info('Anti-Block: Sesión iniciada');
  }

  /**
   * Checks if an action is allowed based on rate limits.
   * Returns { allowed: boolean, reason?: string, waitMs?: number }
   */
  async function canPerformAction(actionType = 'general') {
    // Check circuit breaker
    if (_isCircuitBroken) {
      const remaining = _circuitBrokenUntil - Date.now();
      if (remaining > 0) {
        return {
          allowed: false,
          reason: `Pausa de seguridad activa. Reinicio en ${Math.ceil(remaining / 60000)} min.`,
          waitMs: remaining,
        };
      } else {
        _isCircuitBroken = false;
        _circuitBrokenUntil = null;
        _consecutiveErrors = 0;
        LSLogger.info('Anti-Block: Circuit breaker desactivado');
      }
    }

    const stats = await LSStorage.getDailyStats();
    const settings = await LSStorage.getSettings();

    // Check daily limits
    if (stats.actionsCount >= settings.actionsPerDay) {
      return {
        allowed: false,
        reason: `Límite diario alcanzado (${settings.actionsPerDay} acciones). Reinicia mañana.`,
      };
    }

    // Check DM specific limit
    if (actionType === 'dm' && stats.dmsCount >= settings.dmsPerDay) {
      return {
        allowed: false,
        reason: `Límite diario de DMs alcanzado (${settings.dmsPerDay}). Reinicia mañana.`,
      };
    }

    // Check hourly limit (approximate: last hour of actions)
    const hourlyRate = _estimateHourlyRate(stats);
    if (hourlyRate >= settings.actionsPerHour) {
      const waitMs = 60000 * 5; // Wait 5 minutes
      return {
        allowed: false,
        reason: `Velocidad alta: ${hourlyRate} acciones/hora. Esperando para reducir velocidad.`,
        waitMs,
      };
    }

    return { allowed: true };
  }

  function _estimateHourlyRate(stats) {
    // Simple estimation — if we've been active less than an hour,
    // project the rate
    if (!_sessionStartTime) return 0;
    const elapsed = (Date.now() - _sessionStartTime) / 1000 / 3600; // hours
    if (elapsed < 0.05) return 0; // less than 3 minutes
    return Math.round(stats.actionsCount / Math.max(elapsed, 1));
  }

  /**
   * Records a successful action
   */
  async function recordAction(actionType = 'general') {
    _consecutiveErrors = 0;
    await LSStorage.incrementDailyStat('actionsCount');
    if (actionType === 'dm') {
      await LSStorage.incrementDailyStat('dmsCount');
    }
    if (actionType === 'scrape') {
      await LSStorage.incrementDailyStat('profilesScraped');
    }

    // Report to backend (fire-and-forget for performance)
    try {
      chrome.runtime.sendMessage({ type: 'REPORT_USAGE', actionType });
    } catch (e) {
      // Background context might be lost/refreshing
    }
  }

  /**
   * Records an error and manages backoff/circuit breaking
   */
  async function recordError(errorMessage) {
    _consecutiveErrors++;
    await LSStorage.addErrorTimestamp();

    LSLogger.error(`Anti-Block: Error registrado (${_consecutiveErrors} consecutivos): ${errorMessage}`);
    _emit('error', { consecutiveErrors: _consecutiveErrors, message: errorMessage });

    // Check for circuit break condition
    const stats = await LSStorage.getDailyStats();
    const recentErrors = (stats.errorTimestamps || []).filter(
      ts => Date.now() - ts < LS_CONSTANTS.LIMITS.CIRCUIT_BREAK_WINDOW
    );

    if (recentErrors.length >= LS_CONSTANTS.LIMITS.ERRORS_BEFORE_CIRCUIT_BREAK) {
      _triggerCircuitBreak();
    }

    return _getBackoffDelay();
  }

  /**
   * Triggers the circuit breaker - pauses all operations
   */
  function _triggerCircuitBreak() {
    _isCircuitBroken = true;
    _circuitBrokenUntil = Date.now() + LS_CONSTANTS.LIMITS.CIRCUIT_BREAK_PAUSE;
    const minutes = LS_CONSTANTS.LIMITS.CIRCUIT_BREAK_PAUSE / 60000;

    LSLogger.error(`Anti-Block: ⚠️ CIRCUIT BREAKER ACTIVADO — Pausa de ${minutes} minutos`);
    _emit('circuit-break', { until: _circuitBrokenUntil, minutes });
  }

  /**
   * Calculates exponential backoff delay
   */
  function _getBackoffDelay() {
    const base = LS_CONSTANTS.DELAYS.BACKOFF_BASE;
    const max = LS_CONSTANTS.DELAYS.BACKOFF_MAX;
    const delay = Math.min(base * Math.pow(2, _consecutiveErrors - 1), max);
    // Add jitter (±20%)
    const jitter = delay * 0.2 * (Math.random() * 2 - 1);
    return Math.round(delay + jitter);
  }

  /**
   * Checks the DOM for Instagram error/block indicators
   * @returns {Object|null} Error info if detected
   */
  function detectPageError() {
    const S = LS_CONSTANTS.SELECTORS.ERRORS;

    // Check for "Try again later" / "Inténtalo más tarde"
    const dialogs = document.querySelectorAll(S.ACTION_BLOCKED);
    for (const dialog of dialogs) {
      const text = dialog.textContent.toLowerCase();
      if (text.includes('try again later') || text.includes('inténtalo más tarde')
        || text.includes('intentalo mas tarde') || text.includes('vuelve a intentarlo')) {
        return { type: 'rate_limited', message: 'Instagram: Inténtalo más tarde' };
      }
      if (text.includes('action blocked') || text.includes('acción bloqueada')
        || text.includes('we restrict certain') || text.includes('restringimos ciertas')) {
        return { type: 'action_blocked', message: 'Instagram: Acción bloqueada' };
      }
      if (text.includes('suspicious activity') || text.includes('actividad sospechosa')) {
        return { type: 'suspicious', message: 'Instagram: Actividad sospechosa detectada' };
      }
    }

    // Check for challenge/captcha page
    if (document.querySelector(S.CHALLENGE_PAGE)) {
      return { type: 'challenge', message: 'Instagram: Verificación requerida (captcha)' };
    }

    return null;
  }

  /**
   * Performs a full pre-action check:
   * 1. Check rate limits
   * 2. Check for page errors
   * 3. Wait appropriate delay
   * 
   * @returns {{ proceed: boolean, reason?: string }}
   */
  async function preActionCheck(actionType = 'general') {
    // Check for page errors first
    const pageError = detectPageError();
    if (pageError) {
      const backoffMs = await recordError(pageError.message);
      LSLogger.warn(`Anti-Block: Esperando ${Math.round(backoffMs/1000)}s por error detectado`);
      _emit('waiting', { ms: backoffMs, reason: pageError.message });
      await LSUtils.sleep(backoffMs);
      return { proceed: false, reason: pageError.message };
    }

    // Check rate limits
    const check = await canPerformAction(actionType);
    if (!check.allowed) {
      LSLogger.warn(`Anti-Block: ${check.reason}`);
      _emit('limited', { reason: check.reason, waitMs: check.waitMs });
      if (check.waitMs) {
        await LSUtils.sleep(check.waitMs);
      }
      return { proceed: false, reason: check.reason };
    }

    return { proceed: true };
  }

  /**
   * Gets current guard status for display
   */
  async function getStatus() {
    const stats = await LSStorage.getDailyStats();
    const settings = await LSStorage.getSettings();

    return {
      isCircuitBroken: _isCircuitBroken,
      circuitBrokenUntil: _circuitBrokenUntil,
      consecutiveErrors: _consecutiveErrors,
      todayActions: stats.actionsCount,
      todayDMs: stats.dmsCount,
      todayProfiles: stats.profilesScraped,
      maxActions: settings.actionsPerDay,
      maxDMs: settings.dmsPerDay,
      maxActionsPerHour: settings.actionsPerHour,
      isWarmup: LSUtils.isWarmupPeriod(_sessionStartTime),
    };
  }

  /**
   * Force reset the circuit breaker (manual override)
   */
  function resetCircuitBreaker() {
    _isCircuitBroken = false;
    _circuitBrokenUntil = null;
    _consecutiveErrors = 0;
    LSLogger.info('Anti-Block: Circuit breaker reiniciado manualmente');
    _emit('reset', {});
  }

  return {
    startSession,
    canPerformAction,
    recordAction,
    recordError,
    detectPageError,
    preActionCheck,
    getStatus,
    resetCircuitBreaker,
    onEvent,
  };

})();




