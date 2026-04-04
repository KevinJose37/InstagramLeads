/**
 * Leadstagram — Messaging System
 * 
 * AI-powered message variation generation via external API.
 * Generates unique variations for each message to avoid bot detection.
 */

const LSMessaging = (() => {

  const API_URL = 'http://217.216.85.110:8000/api/v1/variations';
  const API_KEY = 'dev-test-key-12345';

  /**
   * Generate message variations via API
   * @param {string} message - Base message text
   * @param {number} numVariations - Number of variations to generate
   * @param {string} tone - Message tone
   * @param {string} context - Business context
   * @param {string} rules - Additional rules
   * @returns {Promise<string[]>} Array of message variations
   */
  async function generateVariations(message, numVariations = 20, tone = 'amigable', context = '', rules = '') {
    LSLogger.info(`Generando ${numVariations} variaciones del mensaje...`);

    try {
      const body = {
        message,
        num_variations: numVariations,
        tone,
      };

      if (context) body.context = context;
      if (rules) body.rules = [rules];

      // Route through service worker (MV3 content scripts can't do cross-origin fetch)
      const result = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          type: 'API_PROXY',
          url: API_URL,
          options: {
            method: 'POST',
            headers: {
              'X-API-Key': API_KEY,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          },
        }, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      });

      if (!result.ok) {
        const errDetail = typeof result.body === 'string' ? result.body : JSON.stringify(result.body);
        throw new Error(`API error ${result.status}: ${errDetail}`);
      }

      const data = result.body;

      if (data.status !== 'success' || !data.variations) {
        throw new Error('Respuesta inválida de la API');
      }

      LSLogger.success(`${data.variations.length} variaciones generadas en ${data.generation_time_seconds}s`);
      return data.variations;

    } catch (error) {
      LSLogger.error(`Error generando variaciones: ${error.message}`);
      throw error;
    }
  }

  /**
   * Batch send messages via ig.me/m/ using pre-generated variations
   * @param {string[]} usernames - Target usernames
   * @param {string[]} variations - Pre-generated message variations
   */
  async function batchSendWithVariations(usernames, variations) {
    if (!variations || variations.length === 0) {
      LSLogger.error('No hay variaciones de mensaje para enviar');
      return;
    }

    LSLogger.info(`Iniciando envío masivo: ${usernames.length} destinatarios, ${variations.length} variaciones`);

    const tasks = [];
    for (let i = 0; i < usernames.length; i++) {
      const username = usernames[i];
      // Cycle through variations to avoid repeating
      const message = variations[i % variations.length];

      tasks.push(
        { type: 'openDMViaLink', username },
        { type: 'wait', ms: 2000 },
        { type: 'sendMessage', message },
        { type: 'wait', ms: Math.floor(Math.random() * 5000) + 3000 },
      );
    }

    LSRPAEngine.clearQueue();
    LSRPAEngine.addTasks(tasks);
    await LSRPAEngine.start();
  }

  /**
   * Check API health
   */
  async function checkAPIHealth() {
    try {
      const result = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          type: 'API_PROXY',
          url: 'http://217.216.85.110:8000/api/v1/health',
          options: { method: 'GET' },
        }, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      });
      return result.ok ? result.body : { status: 'error', error: result.statusText };
    } catch (error) {
      return { status: 'error', error: error.message };
    }
  }
  /**
   * Generate a comment for an Instagram post via API
   * @param {string} postContent - The text content/caption of the post
   * @param {string} tone - Comment tone
   * @param {string[]} rules - Additional rules
   * @returns {Promise<string>} The generated comment text
   */
  async function generateComment(postContent, tone = 'amigable', rules = []) {
    LSLogger.info('Generando comentario para el post...');

    try {
      const body = {
        post_content: postContent,
        tone,
      };

      if (rules && rules.length > 0) body.rules = rules;

      const result = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          type: 'API_PROXY',
          url: 'http://217.216.85.110:8000/api/v1/comments',
          options: {
            method: 'POST',
            headers: {
              'X-API-Key': API_KEY,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          },
        }, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      });

      if (!result.ok) {
        const errDetail = typeof result.body === 'string' ? result.body : JSON.stringify(result.body);
        throw new Error(`API error ${result.status}: ${errDetail}`);
      }

      const data = result.body;

      if (data.status !== 'success' || !data.comment) {
        throw new Error('Respuesta inválida de la API de comentarios');
      }

      LSLogger.success(`Comentario generado en ${data.generation_time_seconds}s`);
      return data.comment;

    } catch (error) {
      LSLogger.error(`Error generando comentario: ${error.message}`);
      throw error;
    }
  }

  return {
    generateVariations,
    batchSendWithVariations,
    generateComment,
    checkAPIHealth,
  };

})();




