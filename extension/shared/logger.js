/**
 * Leadstagram Pro — Logger
 * 
 * Logging system with levels, timestamps, and in-memory buffer.
 * Pushes logs to the panel UI in real-time.
 */

const LSLogger = (() => {

  const MAX_LOGS = 500;
  let logs = [];
  let listeners = [];

  /**
   * Adds a listener for new log entries (used by Panel UI)
   */
  function onLog(callback) {
    listeners.push(callback);
    return () => {
      listeners = listeners.filter(l => l !== callback);
    };
  }

  /**
   * Creates a log entry
   */
  function _log(level, message, data = null) {
    const entry = {
      id: LSUtils.generateId(),
      timestamp: new Date().toISOString(),
      time: new Date().toLocaleTimeString('es-CO', { hour12: false }),
      level,
      message,
      data,
    };

    logs.push(entry);

    // Trim old logs
    if (logs.length > MAX_LOGS) {
      logs = logs.slice(-MAX_LOGS);
    }

    // Notify listeners
    listeners.forEach(cb => {
      try { cb(entry); } catch (e) { /* ignore */ }
    });

    // Also console log with styling
    const styles = {
      debug: 'color: #6B6B80',
      info: 'color: #60A5FA',
      success: 'color: #34D399; font-weight: bold',
      warn: 'color: #FBBF24',
      error: 'color: #F87171; font-weight: bold',
    };

    const prefix = `[Leadstagram ${entry.time}]`;
    console.log(`%c${prefix} [${level.toUpperCase()}] ${message}`, styles[level] || '', data || '');

    return entry;
  }

  function debug(msg, data) { return _log('debug', msg, data); }
  function info(msg, data) { return _log('info', msg, data); }
  function success(msg, data) { return _log('success', msg, data); }
  function warn(msg, data) { return _log('warn', msg, data); }
  function error(msg, data) { return _log('error', msg, data); }

  /**
   * Returns all logs, optionally filtered by level
   */
  function getLogs(filterLevel = null) {
    if (!filterLevel) return [...logs];
    return logs.filter(l => l.level === filterLevel);
  }

  /**
   * Clears all logs
   */
  function clear() {
    logs = [];
    listeners.forEach(cb => {
      try { cb({ type: 'clear' }); } catch (e) { /* ignore */ }
    });
  }

  /**
   * Exports logs as text
   */
  function exportLogs() {
    return logs.map(l => `[${l.time}] [${l.level.toUpperCase()}] ${l.message}`).join('\n');
  }

  return {
    debug,
    info,
    success,
    warn,
    error,
    getLogs,
    clear,
    exportLogs,
    onLog,
  };

})();




