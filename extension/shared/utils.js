/**
 * Leadstagram Pro — Utilities
 * 
 * Shared utility functions for human-like simulation,
 * DOM interaction, and data formatting.
 */

const LSUtils = (() => {

  /**
   * Generates a random number from a Gaussian (normal) distribution.
   * Uses the Box-Muller transform.
   */
  function gaussianRandom(mean, stddev) {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    const num = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    return num * stddev + mean;
  }

  /**
   * Returns a promise that resolves after a random delay.
   * Uses Gaussian distribution for more human-like timing.
   */
  function randomDelay(minMs, maxMs, mean, stddev) {
    const m = mean || (minMs + maxMs) / 2;
    const s = stddev || (maxMs - minMs) / 4;
    let delay = Math.round(gaussianRandom(m, s));
    delay = Math.max(minMs, Math.min(maxMs, delay));
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  /**
   * Simple fixed delay.
   */
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Wait for an element to appear in the DOM.
   * @returns {Promise<Element|null>}
   */
  function waitForElement(selector, timeout = 10000, parent = document) {
    return new Promise((resolve) => {
      const existing = parent.querySelector(selector);
      if (existing) return resolve(existing);

      const observer = new MutationObserver((mutations, obs) => {
        const el = parent.querySelector(selector);
        if (el) {
          obs.disconnect();
          resolve(el);
        }
      });

      observer.observe(parent, { childList: true, subtree: true });

      setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeout);
    });
  }

  /**
   * Wait for multiple elements to appear.
   * @returns {Promise<NodeList>}
   */
  function waitForElements(selector, minCount = 1, timeout = 10000, parent = document) {
    return new Promise((resolve) => {
      const check = () => {
        const els = parent.querySelectorAll(selector);
        if (els.length >= minCount) return els;
        return null;
      };

      const existing = check();
      if (existing) return resolve(existing);

      const observer = new MutationObserver(() => {
        const els = check();
        if (els) {
          observer.disconnect();
          resolve(els);
        }
      });

      observer.observe(parent, { childList: true, subtree: true });

      setTimeout(() => {
        observer.disconnect();
        resolve(parent.querySelectorAll(selector));
      }, timeout);
    });
  }

  /**
   * Simulates a realistic mouse click on an element.
   * Dispatches the full event chain: mouseover → mousemove → mousedown → mouseup → click
   */
  function simulateClick(element) {
    if (!element) return false;

    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2 + (Math.random() - 0.5) * rect.width * 0.3;
    const y = rect.top + rect.height / 2 + (Math.random() - 0.5) * rect.height * 0.3;

    const eventOpts = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
    };

    element.dispatchEvent(new MouseEvent('mouseover', eventOpts));
    element.dispatchEvent(new MouseEvent('mousemove', eventOpts));
    element.dispatchEvent(new MouseEvent('mousedown', { ...eventOpts, button: 0 }));
    element.dispatchEvent(new MouseEvent('mouseup', { ...eventOpts, button: 0 }));
    element.dispatchEvent(new MouseEvent('click', { ...eventOpts, button: 0 }));

    // Fallback: fire native click method ONLY for standard links to avoid double-clicking React buttons
    if (element.tagName === 'A') {
      try { element.click(); } catch (e) {}
    }

    return true;
  }

  /**
   * Simulates human-like typing into any focusable text element.
   * Types character by character with random delays.
   * Uses document.execCommand('insertText') which works universally
   * on contenteditable, textarea, and input elements, and triggers
   * all native browser events that React/frameworks listen for.
   */
  async function simulateType(element, text) {
    if (!element) return false;

    element.focus();
    // For textarea/input, place cursor at end
    if (element.setSelectionRange) {
      const len = element.value?.length || 0;
      element.setSelectionRange(len, len);
    }

    for (let i = 0; i < text.length; i++) {
      const char = text[i];

      // Create and dispatch keyboard events
      const keyEventOpts = {
        key: char,
        code: `Key${char.toUpperCase()}`,
        charCode: char.charCodeAt(0),
        keyCode: char.charCodeAt(0),
        which: char.charCodeAt(0),
        bubbles: true,
        cancelable: true,
      };

      element.dispatchEvent(new KeyboardEvent('keydown', keyEventOpts));
      element.dispatchEvent(new KeyboardEvent('keypress', keyEventOpts));

      // Insert text via execCommand — works universally on focused elements
      // (contenteditable, textarea, input) and triggers React's event system
      document.execCommand('insertText', false, char);

      element.dispatchEvent(new KeyboardEvent('keyup', keyEventOpts));

      // Random delay between characters
      await randomDelay(
        LS_CONSTANTS.DELAYS.CHAR_MIN,
        LS_CONSTANTS.DELAYS.CHAR_MAX,
        LS_CONSTANTS.DELAYS.CHAR_MEAN,
        LS_CONSTANTS.DELAYS.CHAR_STDDEV
      );

      // Extra pause after spaces (simulates thinking between words)
      if (char === ' ') {
        await randomDelay(
          LS_CONSTANTS.DELAYS.WORD_PAUSE_MIN,
          LS_CONSTANTS.DELAYS.WORD_PAUSE_MAX
        );
      }
    }

    return true;
  }

  /**
   * Sets a React-controlled input/textarea value in one shot.
   * Instagram uses React which controls form values via internal state.
   * The native value setter must be used to bypass React's control,
   * then an 'input' event must be dispatched to notify React of the change.
   *
   * @param {HTMLElement} element - The input or textarea element
   * @param {string} value - The text value to set
   * @returns {boolean} Success
   */
  function setReactInputValue(element, value) {
    if (!element) return false;

    // Focus the element
    element.focus();

    // Select all existing content (if any) so we replace it
    element.select?.();
    // For textareas/inputs, also use setSelectionRange as fallback
    if (element.setSelectionRange) {
      element.setSelectionRange(0, element.value?.length || 0);
    }

    // Use execCommand('insertText') — this fires the browser's native input
    // pipeline including all events React listens for (InputEvent, etc.).
    // Unlike setting .value directly, this is indistinguishable from real typing.
    const success = document.execCommand('insertText', false, value);

    if (!success) {
      // Fallback: native setter + tracker reset (for older browsers)
      const proto = element.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      const tracker = element._valueTracker;
      if (tracker) tracker.setValue('');
      if (setter) setter.call(element, value);
      else element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }

    return true;
  }

  /**
   * Simulates smooth, human-like scrolling in a container.
   * Scrolls in small increments with random pauses.
   */
  async function simulateScroll(container, totalDistance, direction = 'down') {
    if (!container) return;

    const sign = direction === 'down' ? 1 : -1;
    let scrolled = 0;

    while (scrolled < totalDistance) {
      const step = Math.round(
        gaussianRandom(
          (LS_CONSTANTS.DELAYS.SCROLL_STEP_MIN + LS_CONSTANTS.DELAYS.SCROLL_STEP_MAX) / 2,
          50
        )
      );
      const clampedStep = Math.min(step, totalDistance - scrolled);

      container.scrollTop += clampedStep * sign;
      scrolled += clampedStep;

      // Smooth behavior — small pauses between scroll steps
      await randomDelay(80, 250);

      // Occasionally pause longer (simulates reading)
      if (Math.random() < 0.15) {
        await randomDelay(
          LS_CONSTANTS.DELAYS.SCROLL_PAUSE_MIN,
          LS_CONSTANTS.DELAYS.SCROLL_PAUSE_MAX
        );
      }
    }
  }

  /**
   * Parses Instagram formatted numbers (e.g., "1.2M", "45.3K", "1,234")
   * into actual numeric values.
   */
  function parseFormattedNumber(str) {
    if (!str) return 0;
    str = str.trim().replace(/,/g, '');

    const multipliers = {
      'k': 1000,
      'K': 1000,
      'mil': 1000,
      'm': 1000000,
      'M': 1000000,
      'mill': 1000000,
      'b': 1000000000,
      'B': 1000000000,
    };

    for (const [suffix, multiplier] of Object.entries(multipliers)) {
      if (str.toLowerCase().endsWith(suffix.toLowerCase())) {
        const num = parseFloat(str);
        return Math.round(num * multiplier);
      }
    }

    const parsed = parseInt(str.replace(/\D/g, ''), 10);
    return isNaN(parsed) ? 0 : parsed;
  }

  /**
   * Formats a number for display (e.g., 1200 → "1.2K")
   */
  function formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
  }

  /**
   * Extracts the username from a URL path.
   */
  function extractUsernameFromPath(pathname) {
    // Match /username/, /username/followers/, /username/following/
    const match = pathname.match(/^\/([a-zA-Z0-9._]{1,30})(?:\/|$)/);
    if (match && !LS_CONSTANTS.CONTEXT.RESERVED_PATHS.includes(match[1].toLowerCase())) {
      return match[1];
    }
    return null;
  }

  /**
   * Creates a unique ID.
   */
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2);
  }

  /**
   * Gets current date as YYYY-MM-DD string
   */
  function getTodayKey() {
    return new Date().toISOString().split('T')[0];
  }

  /**
   * Escapes HTML characters for safe insertion
   */
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Converts data to CSV format
   */
  function toCSV(data, headers) {
    if (!data || data.length === 0) return '';

    const keys = headers || Object.keys(data[0]);
    const headerRow = keys.join(',');

    const rows = data.map(item => {
      return keys.map(key => {
        let val = item[key] ?? '';
        val = String(val).replace(/"/g, '""');
        if (val.includes(',') || val.includes('"') || val.includes('\n')) {
          val = `"${val}"`;
        }
        return val;
      }).join(',');
    });

    return headerRow + '\n' + rows.join('\n');
  }

  /**
   * Downloads data as a file
   */
  function downloadFile(content, filename, mimeType = 'text/csv') {
    const blob = new Blob(['\ufeff' + content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /**
   * Checks if we are in a warmup period (session just started)
   */
  function isWarmupPeriod(sessionStartTime) {
    if (!sessionStartTime) return true;
    return (Date.now() - sessionStartTime) < LS_CONSTANTS.DELAYS.WARMUP_DURATION;
  }

  /**
   * Calculates the effective delay with warmup multiplier
   */
  async function actionDelay(sessionStartTime) {
    let min = LS_CONSTANTS.DELAYS.ACTION_MIN;
    let max = LS_CONSTANTS.DELAYS.ACTION_MAX;
    let mean = LS_CONSTANTS.DELAYS.ACTION_MEAN;
    let stddev = LS_CONSTANTS.DELAYS.ACTION_STDDEV;

    if (isWarmupPeriod(sessionStartTime)) {
      const mult = LS_CONSTANTS.DELAYS.WARMUP_MULTIPLIER;
      min *= mult;
      max *= mult;
      mean *= mult;
      stddev *= mult;
    }

    return randomDelay(min, max, mean, stddev);
  }

  // Public API
  return {
    gaussianRandom,
    randomDelay,
    sleep,
    waitForElement,
    waitForElements,
    simulateClick,
    simulateType,
    setReactInputValue,
    simulateScroll,
    parseFormattedNumber,
    formatNumber,
    extractUsernameFromPath,
    generateId,
    getTodayKey,
    escapeHtml,
    toCSV,
    downloadFile,
    isWarmupPeriod,
    actionDelay,
  };

})();




