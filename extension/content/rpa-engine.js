/**
 * InstaLeads Pro — RPA Engine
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
      window.location.href = url;

      // Wait for page to load
      await ILUtils.waitForElement(IL_CONSTANTS.SELECTORS.PROFILE.HEADER, 15000);
      await ILUtils.sleep(2000); // Extra wait for full render

      ILLogger.success(`Perfil cargado: @${task.username}`);
      return { success: true, username: task.username };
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

      const textInput = document.querySelector(IL_CONSTANTS.SELECTORS.DM.TEXT_INPUT);
      if (!textInput) {
        ILLogger.error('Campo de texto no encontrado');
        return { success: false, error: 'Input no encontrado' };
      }

      // Type message character by character
      const message = task.message;
      await ILUtils.simulateType(textInput, message);
      await ILUtils.sleep(1000); // Pause before sending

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
     * Wait/delay action (for inserting pauses)
     */
    async wait(task) {
      const ms = task.ms || 5000;
      ILLogger.debug(`Esperando ${Math.round(ms/1000)}s...`);
      await ILUtils.sleep(ms);
      return { success: true };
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
    TASK_EXECUTORS,
  };

})();
