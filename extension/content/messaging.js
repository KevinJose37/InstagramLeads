/**
 * InstaLeads Pro — Messaging System
 * 
 * Template-based messaging with variable substitution,
 * multiple modes (manual, template, AI-ready), and
 * batch messaging support.
 */

const ILMessaging = (() => {

  let _mode = IL_CONSTANTS.MSG_MODES.TEMPLATE;
  let _currentTemplate = null;

  /**
   * Available template variables
   */
  const VARIABLES = {
    '{username}': { label: 'Nombre de usuario', resolver: (ctx) => ctx.username || '' },
    '{fullName}': { label: 'Nombre completo', resolver: (ctx) => ctx.fullName || ctx.username || '' },
    '{bio}': { label: 'Biografía', resolver: (ctx) => ctx.bio || '' },
    '{date}': { label: 'Fecha actual', resolver: () => new Date().toLocaleDateString('es-CO') },
    '{time}': { label: 'Hora actual', resolver: () => new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) },
    '{day}': { label: 'Día de la semana', resolver: () => new Date().toLocaleDateString('es-CO', { weekday: 'long' }) },
    '{myName}': { label: 'Tu nombre', resolver: async () => {
      const settings = await ILStorage.getSettings();
      return settings.myName || 'Tu nombre';
    }},
    '{custom1}': { label: 'Campo personalizado 1', resolver: (ctx) => ctx.custom1 || '' },
    '{custom2}': { label: 'Campo personalizado 2', resolver: (ctx) => ctx.custom2 || '' },
  };

  /**
   * Sets the messaging mode
   */
  function setMode(mode) {
    _mode = mode;
    ILLogger.info(`Modo de mensajería: ${mode}`);
  }

  /**
   * Gets current mode
   */
  function getMode() {
    return _mode;
  }

  /**
   * Processes a template string by replacing variables
   */
  async function processTemplate(templateText, context = {}) {
    let result = templateText;

    for (const [variable, config] of Object.entries(VARIABLES)) {
      if (result.includes(variable)) {
        const value = await config.resolver(context);
        result = result.replaceAll(variable, value);
      }
    }

    return result;
  }

  /**
   * Creates a new message template
   */
  async function createTemplate(name, text) {
    const templates = await ILStorage.getTemplates();
    const template = {
      id: ILUtils.generateId(),
      name,
      text,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    templates.push(template);
    await ILStorage.setTemplates(templates);
    ILLogger.success(`Plantilla creada: "${name}"`);
    return template;
  }

  /**
   * Updates an existing template
   */
  async function updateTemplate(id, updates) {
    const templates = await ILStorage.getTemplates();
    const idx = templates.findIndex(t => t.id === id);
    if (idx >= 0) {
      templates[idx] = { ...templates[idx], ...updates, updatedAt: new Date().toISOString() };
      await ILStorage.setTemplates(templates);
      ILLogger.info(`Plantilla actualizada: "${templates[idx].name}"`);
      return templates[idx];
    }
    return null;
  }

  /**
   * Deletes a template
   */
  async function deleteTemplate(id) {
    const templates = await ILStorage.getTemplates();
    const filtered = templates.filter(t => t.id !== id);
    await ILStorage.setTemplates(filtered);
    ILLogger.info('Plantilla eliminada');
  }

  /**
   * Gets all templates
   */
  async function getTemplates() {
    return await ILStorage.getTemplates();
  }

  /**
   * Sends a message to a user
   * @param {string} username - Target username
   * @param {string} message - Message text (already processed)
   */
  async function sendDirectMessage(username, message) {
    ILLogger.info(`Preparando DM para @${username}...`);

    // Add tasks to the RPA engine
    ILRPAEngine.addTasks([
      { type: 'openDM', username },
      { type: 'wait', ms: 2000 },
      { type: 'sendMessage', message },
    ]);

    // Start if not already running
    const status = ILRPAEngine.getStatus();
    if (status.state === IL_CONSTANTS.STATES.IDLE || status.state === IL_CONSTANTS.STATES.COMPLETED) {
      await ILRPAEngine.start();
    }
  }

  /**
   * Batch send messages to multiple users
   * @param {string[]} usernames - Array of target usernames
   * @param {string} templateId - Template ID to use
   * @param {Object} extraContext - Additional context variables
   */
  async function batchSend(usernames, templateId, extraContext = {}) {
    const templates = await getTemplates();
    const template = templates.find(t => t.id === templateId);

    if (!template) {
      ILLogger.error('Plantilla no encontrada');
      return;
    }

    ILLogger.info(`Iniciando envío masivo: ${usernames.length} destinatarios`);

    const tasks = [];
    for (const username of usernames) {
      const context = { username, ...extraContext };
      const message = await processTemplate(template.text, context);

      tasks.push(
        { type: 'navigateToProfile', username },
        { type: 'wait', ms: 1000 },
        { type: 'openDM', username },
        { type: 'wait', ms: 1500 },
        { type: 'sendMessage', message },
        { type: 'wait', ms: Math.floor(Math.random() * 5000) + 3000 },
      );
    }

    ILRPAEngine.clearQueue();
    ILRPAEngine.addTasks(tasks);
    await ILRPAEngine.start();
  }

  /**
   * Preview a template with sample data
   */
  async function previewTemplate(templateText) {
    const sampleContext = {
      username: 'usuario_ejemplo',
      fullName: 'Juan Pérez',
      bio: 'Emprendedor | Marketing Digital',
      custom1: 'valor_personalizado1',
      custom2: 'valor_personalizado2',
    };

    return await processTemplate(templateText, sampleContext);
  }

  /**
   * Gets available variables documentation
   */
  function getVariablesDocs() {
    return Object.entries(VARIABLES).map(([key, config]) => ({
      variable: key,
      label: config.label,
    }));
  }

  return {
    setMode,
    getMode,
    processTemplate,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    getTemplates,
    sendDirectMessage,
    batchSend,
    previewTemplate,
    getVariablesDocs,
    VARIABLES,
  };

})();
