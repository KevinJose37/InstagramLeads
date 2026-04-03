/**
 * LeadsGram — RPA Engine
 * 
 * Task queue-based automation controller with human-like behavior.
 * State machine: idle → running → paused → completed / error
 */

const ILRPAEngine = (() => {

  // ── State ──
  let _state = IL_CONSTANTS.STATES.IDLE;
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
        chrome.storage.local.set({ 'il_pending_tasks': JSON.stringify(remaining) }, resolve);
      });
      ILLogger.info(`💾 ${remaining.length} tareas guardadas para reanudar tras navegación`);
    }
  }

  /**
   * Loads pending tasks from a previous session (after page reload)
   */
  async function loadPendingTasks() {
    return new Promise((resolve) => {
      chrome.storage.local.get('il_pending_tasks', (data) => {
        if (data.il_pending_tasks) {
          try {
            const tasks = JSON.parse(data.il_pending_tasks);
            chrome.storage.local.remove('il_pending_tasks');
            resolve(tasks);
          } catch (e) {
            chrome.storage.local.remove('il_pending_tasks');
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
      ILLogger.info(`Navegando a perfil: @${task.username}`);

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
      ILLogger.info('Ejecutando scraping de perfil actual...');

      const data = ILScraper.scrapeProfile();
      await ILStorage.addScrapedProfile(data);
      await ILAntiBlock.recordAction('scrape');

      return { success: true, data };
    },

    /**
     * Open followers modal
     */
    async openFollowers(task) {
      ILLogger.info('Abriendo lista de seguidores...');

      const link = document.querySelector(IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK);
      if (!link) {
        ILLogger.error('No se encontró el enlace de seguidores');
        return { success: false, error: 'Enlace de seguidores no encontrado' };
      }

      ILUtils.simulateClick(link);
      await ILUtils.sleep(1500);

      // Wait for modal
      const dialog = await ILUtils.waitForElement(IL_CONSTANTS.SELECTORS.MODAL.DIALOG, 10000);
      if (!dialog) {
        ILLogger.error('El diálogo de seguidores no se abrió');
        return { success: false, error: 'Modal no abierto' };
      }

      ILLogger.success('Lista de seguidores abierta');
      return { success: true };
    },

    /**
     * Open following modal
     */
    async openFollowing(task) {
      ILLogger.info('Abriendo lista de seguidos...');

      const link = document.querySelector(IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK);
      if (!link) {
        ILLogger.error('No se encontró el enlace de seguidos');
        return { success: false, error: 'Enlace de seguidos no encontrado' };
      }

      ILUtils.simulateClick(link);
      await ILUtils.sleep(1500);

      const dialog = await ILUtils.waitForElement(IL_CONSTANTS.SELECTORS.MODAL.DIALOG, 10000);
      if (!dialog) {
        ILLogger.error('El diálogo de seguidos no se abrió');
        return { success: false, error: 'Modal no abierto' };
      }

      ILLogger.success('Lista de seguidos abierta');
      return { success: true };
    },

    /**
     * Scrape followers/following list from open modal
     */
    async scrapeList(task) {
      const maxCount = task.maxCount || IL_CONSTANTS.LIMITS.FOLLOWERS_SCRAPE_MAX;

      const usernames = await ILScraper.scrapeFollowerList(
        maxCount,
        (current, total) => {
          _emit('progress', { current, total, type: 'scrape-list' });
        },
        _abortController?.signal
      );

      await ILAntiBlock.recordAction('scrape');

      return { success: true, usernames, count: usernames.length };
    },

    /**
     * Close any open modal
     */
    async closeModal(task) {
      const closeBtn = document.querySelector(IL_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
      if (closeBtn) {
        ILUtils.simulateClick(closeBtn);
        await ILUtils.sleep(800);
        ILLogger.info('Modal cerrado');
      } else {
        // Try pressing Escape
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await ILUtils.sleep(500);
      }
      return { success: true };
    },

    /**
     * Open DM conversation with a user
     */
    async openDM(task) {
      ILLogger.info(`Abriendo DM con @${task.username}...`);

      // First navigate to profile if not already there
      const ctx = ILContextDetector.getContext();
      if (ctx.type !== 'profile' || ctx.username !== task.username) {
        await TASK_EXECUTORS.navigateToProfile({ username: task.username });
        await ILUtils.actionDelay(_sessionStartTime);
      }

      // Find and click message button
      const msgBtn = document.querySelector(IL_CONSTANTS.SELECTORS.DM.MESSAGE_BUTTON);
      if (!msgBtn) {
        ILLogger.error('Botón de mensaje no encontrado');
        return { success: false, error: 'Botón de mensaje no encontrado' };
      }

      ILUtils.simulateClick(msgBtn);
      await ILUtils.sleep(2000);

      // Wait for text input
      const textInput = await ILUtils.waitForElement(IL_CONSTANTS.SELECTORS.DM.TEXT_INPUT, 10000);
      if (!textInput) {
        ILLogger.error('Campo de texto de DM no encontrado');
        return { success: false, error: 'Input de DM no encontrado' };
      }

      ILLogger.success(`Conversación DM abierta con @${task.username}`);
      return { success: true };
    },

    /**
     * Send a message in the current DM conversation
     */
    async sendMessage(task) {
      ILLogger.info('Enviando mensaje...');

      // Wait for text input to be available (important after page reload)
      const textInput = await ILUtils.waitForElement(IL_CONSTANTS.SELECTORS.DM.TEXT_INPUT, 12000);
      if (!textInput) {
        ILLogger.error('Campo de texto no encontrado');
        return { success: false, error: 'Input no encontrado' };
      }

      await ILUtils.sleep(1000);

      // Type message character by character
      const message = task.message;
      await ILUtils.simulateType(textInput, message);
      await ILUtils.sleep(1200); // Pause before sending

      // Click send button
      const sendBtn = document.querySelector(IL_CONSTANTS.SELECTORS.DM.SEND_BUTTON);
      if (sendBtn) {
        ILUtils.simulateClick(sendBtn);
      } else {
        // Fallback: press Enter
        textInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }

      await ILUtils.sleep(1500);
      await ILAntiBlock.recordAction('dm');

      ILLogger.success('Mensaje enviado ✓');
      return { success: true };
    },

    /**
     * Open DM via ig.me/m/ direct link.
     * This causes a full page reload so we persist remaining tasks first.
     */
    async openDMViaLink(task) {
      const url = `https://ig.me/m/${task.username}`;
      ILLogger.info(`Abriendo DM via enlace directo: @${task.username}`);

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
      ILLogger.info(`Siguiendo a @${task.username}...`);

      const ctx = ILContextDetector.getContext();
      if (ctx.type !== 'profile' || ctx.username !== task.username) {
        await TASK_EXECUTORS.navigateToProfile({ username: task.username });
        await ILUtils.actionDelay(_sessionStartTime);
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
        ILLogger.warn(`No se encontró botón de seguir para @${task.username} (ya lo sigues?)`);
        return { success: false, error: 'Follow button not found' };
      }

      ILUtils.simulateClick(targetBtn);
      await ILUtils.sleep(1500);
      await ILAntiBlock.recordAction('follow');

      ILLogger.success(`Seguido: @${task.username} ✓`);
      return { success: true };
    },

    /**
     * Unfollow a user from their profile page
     */
    async unfollowUser(task) {
      ILLogger.info(`Dejando de seguir a @${task.username}...`);

      const ctx = ILContextDetector.getContext();
      if (ctx.type !== 'profile' || ctx.username !== task.username) {
        await TASK_EXECUTORS.navigateToProfile({ username: task.username });
        await ILUtils.actionDelay(_sessionStartTime);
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
        ILLogger.warn(`No se encontró botón de siguiendo para @${task.username}`);
        return { success: false, error: 'Following button not found' };
      }

      ILUtils.simulateClick(targetBtn);
      await ILUtils.sleep(1500);

      // Confirm unfollow if dialog appears
      const dialog = await ILUtils.waitForElement('[role="dialog"]', 3000);
      if (dialog) {
        const dialogBtns = dialog.querySelectorAll('button');
        for (const btn of dialogBtns) {
          const text = btn.textContent.trim().toLowerCase();
          if (text.includes('dejar') || text.includes('unfollow')) {
            ILUtils.simulateClick(btn);
            break;
          }
        }
        await ILUtils.sleep(1000);
      }

      await ILAntiBlock.recordAction('unfollow');

      ILLogger.success(`Dejado de seguir: @${task.username} ✓`);
      return { success: true };
    },

    /**
     * Wait/delay action (for inserting pauses)
     * Emits countdown events for UI progress display.
     */
    async wait(task) {
      const ms = task.ms || 5000;
      const totalSecs = Math.ceil(ms / 1000);
      ILLogger.debug(`Esperando ${totalSecs}s...`);

      // Emit countdown every second for UI
      const startTime = Date.now();
      const endTime = startTime + ms;
      while (Date.now() < endTime) {
        const remaining = Math.ceil((endTime - Date.now()) / 1000);
        _emit('wait-tick', { remaining, total: totalSecs });
        await ILUtils.sleep(Math.min(1000, endTime - Date.now()));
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
    ILLogger.info(`${tasks.length} tarea(s) añadida(s) a la cola (total: ${_taskQueue.length})`);
    _emit('queue-update', { queueSize: _taskQueue.length });
  }

  /**
   * Clears the task queue
   */
  function clearQueue() {
    _taskQueue = [];
    _currentTaskIndex = -1;
    ILLogger.info('Cola de tareas limpiada');
    _emit('queue-update', { queueSize: 0 });
  }

  /**
   * Starts processing the task queue
   */
  async function start() {
    if (_state === IL_CONSTANTS.STATES.RUNNING) {
      ILLogger.warn('El motor ya está en ejecución');
      return;
    }

    if (_taskQueue.length === 0) {
      ILLogger.warn('No hay tareas en la cola');
      return;
    }

    _setState(IL_CONSTANTS.STATES.RUNNING);
    _abortController = new AbortController();
    _sessionStartTime = Date.now();
    _isPaused = false;

    ILAntiBlock.startSession();
    ILLogger.info(`▶ Motor RPA iniciado — ${_taskQueue.length} tareas pendientes`);

    for (let i = 0; i < _taskQueue.length; i++) {
      // Check abort
      if (_abortController.signal.aborted) break;

      // Handle pause
      while (_isPaused) {
        _setState(IL_CONSTANTS.STATES.PAUSED);
        await new Promise(resolve => { _pauseResolver = resolve; });
        if (_abortController.signal.aborted) break;
        _setState(IL_CONSTANTS.STATES.RUNNING);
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
      const check = await ILAntiBlock.preActionCheck(task.type === 'sendMessage' ? 'dm' : 'general');
      if (!check.proceed) {
        ILLogger.warn(`Tarea omitida por seguridad: ${check.reason}`);
        _emit('task-skipped', { index: i, reason: check.reason });
        continue;
      }

      // Execute task
      try {
        const executor = TASK_EXECUTORS[task.type];
        if (!executor) {
          ILLogger.error(`Tipo de tarea desconocido: ${task.type}`);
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
          await ILUtils.actionDelay(_sessionStartTime);
        }

      } catch (error) {
        ILLogger.error(`Error en tarea ${task.type}: ${error.message}`);
        const backoffMs = await ILAntiBlock.recordError(error.message);
        ILLogger.warn(`Backoff: esperando ${Math.round(backoffMs/1000)}s`);
        await ILUtils.sleep(backoffMs);
      }
    }

    if (_abortController.signal.aborted) {
      _setState(IL_CONSTANTS.STATES.PAUSED);
      ILLogger.info('⏸ Motor RPA detenido');
    } else {
      _setState(IL_CONSTANTS.STATES.COMPLETED);
      ILLogger.success('✅ Todas las tareas completadas');
    }

    _currentTaskIndex = -1;
  }

  /**
   * Pauses execution
   */
  function pause() {
    if (_state !== IL_CONSTANTS.STATES.RUNNING) return;
    _isPaused = true;
    ILLogger.info('⏸ Motor RPA pausado');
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
    ILLogger.info('▶ Motor RPA reanudado');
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
    _setState(IL_CONSTANTS.STATES.IDLE);
    ILLogger.info('⏹ Motor RPA detenido');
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
