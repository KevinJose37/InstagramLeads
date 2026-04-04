/**
 * Leadstagram — RPA Engine
 * 
 * Task queue-based automation controller with human-like behavior.
 * State machine: idle → running → paused → completed / error
 */

const LSRPAEngine = (() => {

  // ── State ──
  let _state = LS_CONSTANTS.STATES.IDLE;
  let _taskQueue = [];
  let _currentTaskIndex = -1;
  let _abortController = null;
  let _listeners = [];
  let _sessionStartTime = null;
  let _isPaused = false;
  let _pauseResolver = null;

  /**
   * Register a listener for state changes
   */
  function onStateChange(callback) {
    _listeners.push(callback);
    return () => { _listeners = _listeners.filter(l => l !== callback); };
  }

  function _emit(event, data = {}) {
    const payload = { event, state: _state, ...data };
    _listeners.forEach(cb => { try { cb(payload); } catch(e) {/* */} });
  }

  function _setState(newState) {
    const old = _state;
    _state = newState;
    _emit('state-change', { from: old, to: newState });
  }

  /**
   * Persists remaining tasks to chrome.storage before page navigation.
   * This allows resuming tasks after a full page reload.
   */
  async function _persistRemainingTasks() {
    const remaining = _taskQueue.slice(_currentTaskIndex + 1);
    if (remaining.length > 0) {
      await new Promise((resolve) => {
        chrome.storage.local.set({ 'LS_pending_tasks': JSON.stringify(remaining) }, resolve);
      });
      LSLogger.info(`💾 ${remaining.length} tareas guardadas para reanudar tras navegación`);
    }
  }

  /**
   * Loads pending tasks from a previous session (after page reload)
   */
  async function loadPendingTasks() {
    return new Promise((resolve) => {
      chrome.storage.local.get('LS_pending_tasks', (data) => {
        if (data.LS_pending_tasks) {
          try {
            const tasks = JSON.parse(data.LS_pending_tasks);
            chrome.storage.local.remove('LS_pending_tasks');
            resolve(tasks);
          } catch (e) {
            chrome.storage.local.remove('LS_pending_tasks');
            resolve([]);
          }
        } else {
          resolve([]);
        }
      });
    });
  }

  // ── Task Definitions ──

  /**
   * Available task types and their executors
   */
  const TASK_EXECUTORS = {
    /**
     * Navigate to a profile
     */
    async navigateToProfile(task) {
      const url = `https://www.instagram.com/${task.username}/`;
      LSLogger.info(`Navegando a perfil: @${task.username}`);

      // Persist remaining tasks — page will fully reload
      await _persistRemainingTasks();

      window.location.href = url;
      // Execution stops here due to page reload
      await new Promise(() => {});
    },

    /**
     * Scrape current profile
     */
    async scrapeCurrentProfile(task) {
      LSLogger.info('Ejecutando scraping de perfil actual...');

      const data = LSScraper.scrapeProfile();
      await LSStorage.addScrapedProfile(data);
      await LSAntiBlock.recordAction('scrape');

      return { success: true, data };
    },

    /**
     * Open followers modal
     */
    async openFollowers(task) {
      LSLogger.info('Abriendo lista de seguidores...');

      const link = document.querySelector(LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK);
      if (!link) {
        LSLogger.error('No se encontró el enlace de seguidores');
        return { success: false, error: 'Enlace de seguidores no encontrado' };
      }

      LSUtils.simulateClick(link);
      await LSUtils.sleep(1500);

      // Wait for modal
      const dialog = await LSUtils.waitForElement(LS_CONSTANTS.SELECTORS.MODAL.DIALOG, 10000);
      if (!dialog) {
        LSLogger.error('El diálogo de seguidores no se abrió');
        return { success: false, error: 'Modal no abierto' };
      }

      LSLogger.success('Lista de seguidores abierta');
      return { success: true };
    },

    /**
     * Open following modal
     */
    async openFollowing(task) {
      LSLogger.info('Abriendo lista de seguidos...');

      const link = document.querySelector(LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK);
      if (!link) {
        LSLogger.error('No se encontró el enlace de seguidos');
        return { success: false, error: 'Enlace de seguidos no encontrado' };
      }

      LSUtils.simulateClick(link);
      await LSUtils.sleep(1500);

      const dialog = await LSUtils.waitForElement(LS_CONSTANTS.SELECTORS.MODAL.DIALOG, 10000);
      if (!dialog) {
        LSLogger.error('El diálogo de seguidos no se abrió');
        return { success: false, error: 'Modal no abierto' };
      }

      LSLogger.success('Lista de seguidos abierta');
      return { success: true };
    },

    /**
     * Scrape followers/following list from open modal
     */
    async scrapeList(task) {
      const maxCount = task.maxCount || LS_CONSTANTS.LIMITS.FOLLOWERS_SCRAPE_MAX;

      const usernames = await LSScraper.scrapeFollowerList(
        maxCount,
        (current, total) => {
          _emit('progress', { current, total, type: 'scrape-list' });
        },
        _abortController?.signal
      );

      await LSAntiBlock.recordAction('scrape');

      return { success: true, usernames, count: usernames.length };
    },

    /**
     * Close any open modal
     */
    async closeModal(task) {
      const closeBtn = document.querySelector(LS_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
      if (closeBtn) {
        LSUtils.simulateClick(closeBtn);
        await LSUtils.sleep(800);
        LSLogger.info('Modal cerrado');
      } else {
        // Try pressing Escape
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await LSUtils.sleep(500);
      }
      return { success: true };
    },

    /**
     * Open DM conversation with a user
     */
    async openDM(task) {
      LSLogger.info(`Abriendo DM con @${task.username}...`);

      // First navigate to profile if not already there
      const ctx = LSContextDetector.getContext();
      if (ctx.type !== 'profile' || ctx.username !== task.username) {
        await TASK_EXECUTORS.navigateToProfile({ username: task.username });
        await LSUtils.actionDelay(_sessionStartTime);
      }

      // Find and click message button
      const msgBtn = document.querySelector(LS_CONSTANTS.SELECTORS.DM.MESSAGE_BUTTON);
      if (!msgBtn) {
        LSLogger.error('Botón de mensaje no encontrado');
        return { success: false, error: 'Botón de mensaje no encontrado' };
      }

      LSUtils.simulateClick(msgBtn);
      await LSUtils.sleep(2000);

      // Wait for text input
      const textInput = await LSUtils.waitForElement(LS_CONSTANTS.SELECTORS.DM.TEXT_INPUT, 10000);
      if (!textInput) {
        LSLogger.error('Campo de texto de DM no encontrado');
        return { success: false, error: 'Input de DM no encontrado' };
      }

      LSLogger.success(`Conversación DM abierta con @${task.username}`);
      return { success: true };
    },

    /**
     * Send a message in the current DM conversation
     */
    async sendMessage(task) {
      LSLogger.info('Enviando mensaje...');

      // Wait for text input to be available (important after page reload)
      const textInput = await LSUtils.waitForElement(LS_CONSTANTS.SELECTORS.DM.TEXT_INPUT, 12000);
      if (!textInput) {
        LSLogger.error('Campo de texto no encontrado');
        return { success: false, error: 'Input no encontrado' };
      }

      await LSUtils.sleep(1000);

      // Type message character by character
      const message = task.message;
      await LSUtils.simulateType(textInput, message);
      await LSUtils.sleep(1200); // Pause before sending

      // Click send button
      const sendBtn = document.querySelector(LS_CONSTANTS.SELECTORS.DM.SEND_BUTTON);
      if (sendBtn) {
        LSUtils.simulateClick(sendBtn);
      } else {
        // Fallback: press Enter
        textInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }

      await LSUtils.sleep(1500);
      await LSAntiBlock.recordAction('dm');

      LSLogger.success('Mensaje enviado ✓');
      return { success: true };
    },

    /**
     * Open DM via ig.me/m/ direct link.
     * This causes a full page reload so we persist remaining tasks first.
     */
    async openDMViaLink(task) {
      const url = `https://ig.me/m/${task.username}`;
      LSLogger.info(`Abriendo DM via enlace directo: @${task.username}`);

      // Persist remaining tasks — page will fully reload
      await _persistRemainingTasks();

      window.location.href = url;
      // Execution stops here due to page redirect
      await new Promise(() => {});
    },

    /**
     * Follow a user from their profile page
     */
    async followUser(task) {
      LSLogger.info(`Siguiendo a @${task.username}...`);

      const ctx = LSContextDetector.getContext();
      if (ctx.type !== 'profile' || ctx.username !== task.username) {
        await TASK_EXECUTORS.navigateToProfile({ username: task.username });
        await LSUtils.actionDelay(_sessionStartTime);
      }

      // Find follow button by text content
      const buttons = document.querySelectorAll('header button');
      let targetBtn = null;
      for (const btn of buttons) {
        const text = btn.textContent.trim().toLowerCase();
        if (text === 'seguir' || text === 'follow') {
          targetBtn = btn;
          break;
        }
      }

      if (!targetBtn) {
        LSLogger.warn(`No se encontró botón de seguir para @${task.username} (ya lo sigues?)`);
        return { success: false, error: 'Follow button not found' };
      }

      LSUtils.simulateClick(targetBtn);
      await LSUtils.sleep(1500);
      await LSAntiBlock.recordAction('follow');

      LSLogger.success(`Seguido: @${task.username} ✓`);
      return { success: true };
    },

    /**
     * Unfollow a user from their profile page
     */
    async unfollowUser(task) {
      LSLogger.info(`Dejando de seguir a @${task.username}...`);

      const ctx = LSContextDetector.getContext();
      if (ctx.type !== 'profile' || ctx.username !== task.username) {
        await TASK_EXECUTORS.navigateToProfile({ username: task.username });
        await LSUtils.actionDelay(_sessionStartTime);
      }

      // Find "Following"/"Siguiendo" button
      const buttons = document.querySelectorAll('header button');
      let targetBtn = null;
      for (const btn of buttons) {
        const text = btn.textContent.trim().toLowerCase();
        if (text.includes('siguiendo') || text.includes('following')) {
          targetBtn = btn;
          break;
        }
      }

      if (!targetBtn) {
        LSLogger.warn(`No se encontró botón de siguiendo para @${task.username}`);
        return { success: false, error: 'Following button not found' };
      }

      LSUtils.simulateClick(targetBtn);
      await LSUtils.sleep(1500);

      // Confirm unfollow if dialog appears
      const dialog = await LSUtils.waitForElement('[role="dialog"]', 3000);
      if (dialog) {
        const dialogBtns = dialog.querySelectorAll('button');
        for (const btn of dialogBtns) {
          const text = btn.textContent.trim().toLowerCase();
          if (text.includes('dejar') || text.includes('unfollow')) {
            LSUtils.simulateClick(btn);
            break;
          }
        }
        await LSUtils.sleep(1000);
      }

      await LSAntiBlock.recordAction('unfollow');

      LSLogger.success(`Dejado de seguir: @${task.username} ✓`);
      return { success: true };
    },

    /**
     * Wait/delay action (for inserting pauses)
     * Emits countdown events for UI progress display.
     */
    async wait(task) {
      const ms = task.ms || 5000;
      const totalSecs = Math.ceil(ms / 1000);
      LSLogger.debug(`Esperando ${totalSecs}s...`);

      // Emit countdown every second for UI
      const startTime = Date.now();
      const endTime = startTime + ms;
      while (Date.now() < endTime) {
        const remaining = Math.ceil((endTime - Date.now()) / 1000);
        _emit('wait-tick', { remaining, total: totalSecs });
        await LSUtils.sleep(Math.min(1000, endTime - Date.now()));
      }
      return { success: true, waitMs: ms };
    },
  };

  // ── Queue Management ──

  /**
   * Adds tasks to the queue
   * @param {Array<Object>} tasks - Array of task objects { type, ...params }
   */
  function addTasks(tasks) {
    _taskQueue.push(...tasks);
    LSLogger.info(`${tasks.length} tarea(s) añadida(s) a la cola (total: ${_taskQueue.length})`);
    _emit('queue-update', { queueSize: _taskQueue.length });
  }

  /**
   * Clears the task queue
   */
  function clearQueue() {
    _taskQueue = [];
    _currentTaskIndex = -1;
    LSLogger.info('Cola de tareas limpiada');
    _emit('queue-update', { queueSize: 0 });
  }

  /**
   * Starts processing the task queue
   */
  async function start() {
    if (_state === LS_CONSTANTS.STATES.RUNNING) {
      LSLogger.warn('El motor ya está en ejecución');
      return;
    }

    if (_taskQueue.length === 0) {
      LSLogger.warn('No hay tareas en la cola');
      return;
    }

    _setState(LS_CONSTANTS.STATES.RUNNING);
    _abortController = new AbortController();
    _sessionStartTime = Date.now();
    _isPaused = false;

    LSAntiBlock.startSession();
    LSLogger.info(`▶ Motor RPA iniciado — ${_taskQueue.length} tareas pendientes`);

    for (let i = 0; i < _taskQueue.length; i++) {
      // Check abort
      if (_abortController.signal.aborted) break;

      // Handle pause
      while (_isPaused) {
        _setState(LS_CONSTANTS.STATES.PAUSED);
        await new Promise(resolve => { _pauseResolver = resolve; });
        if (_abortController.signal.aborted) break;
        _setState(LS_CONSTANTS.STATES.RUNNING);
      }

      if (_abortController.signal.aborted) break;

      _currentTaskIndex = i;
      const task = _taskQueue[i];

      _emit('task-start', {
        index: i,
        total: _taskQueue.length,
        task: task.type,
        username: task.username || null,
        waitMs: task.ms || null,
      });

      // Pre-action safety check
      const check = await LSAntiBlock.preActionCheck(task.type === 'sendMessage' ? 'dm' : 'general');
      if (!check.proceed) {
        LSLogger.warn(`Tarea omitida por seguridad: ${check.reason}`);
        _emit('task-skipped', { index: i, reason: check.reason });
        continue;
      }

      // Execute task
      try {
        const executor = TASK_EXECUTORS[task.type];
        if (!executor) {
          LSLogger.error(`Tipo de tarea desconocido: ${task.type}`);
          continue;
        }

        const result = await executor(task);

        _emit('task-complete', {
          index: i,
          total: _taskQueue.length,
          task: task.type,
          username: task.username || null,
          result,
        });

        // Delay between tasks (human simulation)
        if (i < _taskQueue.length - 1) {
          await LSUtils.actionDelay(_sessionStartTime);
        }

      } catch (error) {
        LSLogger.error(`Error en tarea ${task.type}: ${error.message}`);
        const backoffMs = await LSAntiBlock.recordError(error.message);
        LSLogger.warn(`Backoff: esperando ${Math.round(backoffMs/1000)}s`);
        await LSUtils.sleep(backoffMs);
      }
    }

    if (_abortController.signal.aborted) {
      _setState(LS_CONSTANTS.STATES.PAUSED);
      LSLogger.info('⏸ Motor RPA detenido');
    } else {
      _setState(LS_CONSTANTS.STATES.COMPLETED);
      LSLogger.success('✅ Todas las tareas completadas');
    }

    _currentTaskIndex = -1;
  }

  /**
   * Pauses execution
   */
  function pause() {
    if (_state !== LS_CONSTANTS.STATES.RUNNING) return;
    _isPaused = true;
    LSLogger.info('⏸ Motor RPA pausado');
  }

  /**
   * Resumes execution
   */
  function resume() {
    if (!_isPaused) return;
    _isPaused = false;
    if (_pauseResolver) {
      _pauseResolver();
      _pauseResolver = null;
    }
    LSLogger.info('▶ Motor RPA reanudado');
  }

  /**
   * Stops execution completely
   */
  function stop() {
    if (_abortController) {
      _abortController.abort();
    }
    _isPaused = false;
    if (_pauseResolver) {
      _pauseResolver();
      _pauseResolver = null;
    }
    _setState(LS_CONSTANTS.STATES.IDLE);
    LSLogger.info('⏹ Motor RPA detenido');
  }

  /**
   * Gets the current state and progress
   */
  function getStatus() {
    return {
      state: _state,
      currentTask: _currentTaskIndex,
      totalTasks: _taskQueue.length,
      progress: _taskQueue.length > 0
        ? Math.round((_currentTaskIndex + 1) / _taskQueue.length * 100)
        : 0,
      isPaused: _isPaused,
    };
  }

  /**
   * Gets the task queue
   */
  function getQueue() {
    return [..._taskQueue];
  }

  return {
    addTasks,
    clearQueue,
    start,
    pause,
    resume,
    stop,
    getStatus,
    getQueue,
    onStateChange,
    loadPendingTasks,
    TASK_EXECUTORS,
  };

})();




