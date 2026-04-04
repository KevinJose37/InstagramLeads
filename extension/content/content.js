/**
 * Leadstagram — Main Content Script
 * 
 * Entry point injected into Instagram pages.
 * Initializes all modules and injects the floating panel UI.
 */

(async () => {
  'use strict';

  // Prevent double initialization
  if (window.__Leadstagram_INITIALIZED) return;
  window.__Leadstagram_INITIALIZED = true;

  LSLogger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  LSLogger.info(`${LS_CONSTANTS.META.NAME} v${LS_CONSTANTS.META.VERSION}`);
  LSLogger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // ── Inject Google Fonts ──
  const fontLink = document.createElement('link');
  fontLink.rel = 'stylesheet';
  fontLink.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
  document.head.appendChild(fontLink);

  // ── Start Context Monitoring ──
  LSContextDetector.startMonitoring();

  // ── Initialize Anti-Block ──
  LSAntiBlock.startSession();

  // ── Build & Inject Panel UI ──
  const panel = _buildPanel();
  document.body.appendChild(panel);

  LSLogger.success('Panel flotante inyectado correctamente');

  // ── Setup Message Listeners ──
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    _handleMessage(message, sendResponse);
    return true;
  });

  // ── Context Change Handler ──
  LSContextDetector.onChange((newCtx, oldCtx) => {
    _updatePanelContext(newCtx);
  });

  _updatePanelContext(LSContextDetector.getContext());

  // ── RPA State Change Handler ──
  LSRPAEngine.onStateChange((payload) => {
    _updatePanelState(payload);
  });

  // ── Anti-Block Event Handler ──
  LSAntiBlock.onEvent((event, data) => {
    _handleAntiBlockEvent(event, data);
  });

  // ── Logger listener for panel logs ──
  LSLogger.onLog((entry) => {
    if (entry.type === 'clear') {
      _clearPanelLogs();
    } else {
      _appendPanelLog(entry);
    }
  });

  // ── Check for pending tasks from previous page navigation ──
  const pendingTasks = await LSRPAEngine.loadPendingTasks();
  if (pendingTasks.length > 0) {
    LSLogger.info(`♻️ Reanudando ${pendingTasks.length} tareas pendientes...`);
    _showRPAControls();
    // Wait for page to fully load before resuming
    await new Promise(resolve => setTimeout(resolve, 5000));
    LSRPAEngine.addTasks(pendingTasks);
    LSRPAEngine.start();
  }

  // ── Check for pending jobs (separate from RPA tasks) ──
  const hasCommentJob = await _resumeCommentJob();
  if (hasCommentJob) LSLogger.info('♻️ Trabajo de comentarios reanudado tras navegación');

  const hasLikeJob = await _resumeAutoLikeJob();
  if (hasLikeJob) LSLogger.info('♻️ Trabajo de likes reanudado tras navegación');

  // [DISABLED] Close Friends feature temporarily disabled
  // const hasCFJob = await _resumeCloseFriendsJob();
  // if (hasCFJob) LSLogger.info('♻️ Trabajo de close friends reanudado tras navegación');

  // Story jobs resume differently — they execute on the home page
  const storyData = await new Promise(r => chrome.storage.local.get('LS_story_job', r));
  if (storyData.LS_story_job) {
    try {
      const storyJob = JSON.parse(storyData.LS_story_job);
      if (window.location.pathname === '/') {
        LSLogger.info('♻️ Reanudando interacción con historias...');
        const pf = document.querySelector('#ls-story-progress-fill');
        const pt = document.querySelector('#ls-story-progress-text');
        const pc = document.querySelector('#ls-story-progress-container');
        if (pc) pc.style.display = 'block';
        setTimeout(() => { const t = document.querySelector('.ls-tab[data-tab="actions"]'); if (t) t.click(); }, 500);
        await _executeStoryInteraction(storyJob.maxStories, pf, pt);
      }
    } catch (e) { chrome.storage.local.remove('LS_story_job'); }
  }

  LSLogger.success('Leadstagram inicializado correctamente 🚀');

  // ══════════════════════════════════════
  // Panel Builder
  // ══════════════════════════════════════

  function _buildPanel() {
    const container = document.createElement('div');
    container.id = 'ls-panel-root';
    container.innerHTML = _getPanelHTML();
    _attachPanelEvents(container);
    _makeDraggable(container.querySelector('#ls-panel'));
    return container;
  }

  const LS_API_URL = 'http://217.216.85.110:4000';

  function _getPanelHTML() {
    return `
    <div id="ls-panel" class="ls-panel">

      <!-- ═══ LOGIN SCREEN ═══ -->
      <div id="ls-login-screen" class="ls-login-screen">
        <div class="ls-login-logo">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="url(#lg-grad)" stroke-width="1.5"><defs><linearGradient id="lg-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#6366F1"/><stop offset="100%" stop-color="#06B6D4"/></linearGradient></defs><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          <span class="ls-login-brand">Leadstagram</span>
        </div>
        <p class="ls-login-subtitle">Inicia sesión para usar la extensión</p>
        <div class="ls-login-form">
          <div class="ls-form-group">
            <label class="ls-label">Email</label>
            <input type="email" id="ls-login-email" class="ls-input" placeholder="tu@email.com" autocomplete="email" />
          </div>
          <div class="ls-form-group">
            <label class="ls-label">Contraseña</label>
            <input type="password" id="ls-login-password" class="ls-input" placeholder="••••••••" autocomplete="current-password" />
          </div>
          <div id="ls-login-error" class="ls-login-error" style="display:none;"></div>
          <button id="ls-btn-login" class="ls-btn ls-btn-primary ls-btn-full">Iniciar Sesión</button>
        </div>
        <div class="ls-login-footer">
          <span class="ls-text-tertiary">¿No tienes cuenta? <a href="https://leadstagram.net" target="_blank" class="ls-login-link">Adquirir plan</a></span>
        </div>
      </div>

      <!-- ═══ MAIN PANEL (hidden until auth) ═══ -->
      <div id="ls-main-panel" style="display:none;">
      <!-- Header -->
      <div id="ls-panel-header" class="ls-panel-header">
        <div class="ls-panel-header-left">
          <div class="ls-status-dot" id="ls-status-dot"></div>
          <span class="ls-panel-title">Leadstagram</span>
        </div>
        <div class="ls-panel-header-right">
          <button id="ls-btn-settings-toggle" class="ls-header-btn ls-header-btn-settings" title="Configuración">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button id="ls-btn-minimize" class="ls-header-btn" title="Minimizar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/></svg>
          </button>
          <button id="ls-btn-close" class="ls-header-btn" title="Cerrar panel">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </div>

      <!-- Context Bar -->
      <div id="ls-context-bar" class="ls-context-bar">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        <span id="ls-context-text">Detectando contexto...</span>
      </div>

      <!-- Navigation Pills -->
      <div class="ls-nav">
        <button class="ls-nav-pill active" data-tab="dashboard">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          Panel
        </button>
        <button class="ls-nav-pill" data-tab="campaigns">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          Campañas
        </button>
        <button class="ls-nav-pill" data-tab="logs">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22,12 18,12 15,21 9,3 6,12 2,12"/></svg>
          Actividad
        </button>
        <!-- Hidden compatibility tabs for resume functions -->
        <button class="ls-tab" data-tab="actions" style="display:none !important;"></button>
        <button class="ls-tab" data-tab="messaging" style="display:none !important;"></button>
      </div>

      <!-- Tab Content -->
      <div class="ls-tab-content">

        <!-- ═══ Dashboard ═══ -->
        <div id="ls-tab-dashboard" class="ls-tab-pane active">
          <!-- Profile Card — Inline single row -->
          <div id="ls-profile-card" class="ls-profile-inline" style="display:none;">
            <img id="ls-profile-avatar" class="ls-avatar-sm" src="" alt="Avatar"/>
            <div class="ls-profile-inline-info">
              <span id="ls-profile-name" class="ls-profile-inline-name">—</span>
              <span id="ls-verified-badge" class="ls-badge-verified" style="display:none">✓</span>
            </div>
            <div class="ls-profile-inline-stats">
              <span><strong id="ls-stat-followers">—</strong> Followers</span>
              <span class="ls-profile-inline-sep">|</span>
              <span><strong id="ls-stat-following">—</strong> Following</span>
            </div>
            <!-- Hidden elements for backward compat -->
            <span id="ls-profile-fullname" style="display:none;"></span>
            <span id="ls-stat-posts" style="display:none;"></span>
            <div id="ls-profile-bio" style="display:none;"></div>
          </div>

          <!-- Tools — Horizontal full-width cards (Option B) -->
          <div class="ls-section">
            <div class="ls-tools-list">
              <button class="ls-tool-row" data-campaign="messaging">
                <span class="ls-tool-row-icon ls-icon-indigo">📨</span>
                <div class="ls-tool-row-info">
                  <span class="ls-tool-row-name">Centro de Mensajería</span>
                  <span class="ls-tool-row-desc">DMs a Followers/Following</span>
                </div>
                <span class="ls-tool-row-arrow">→</span>
              </button>
              <button class="ls-tool-row" data-campaign="follow">
                <span class="ls-tool-row-icon ls-icon-cyan">👥</span>
                <div class="ls-tool-row-info">
                  <span class="ls-tool-row-name">Seguir / Dejar de seguir</span>
                  <span class="ls-tool-row-desc">Gestionar seguimientos</span>
                </div>
                <span class="ls-tool-row-arrow">→</span>
              </button>
              <button class="ls-tool-row" data-campaign="comments">
                <span class="ls-tool-row-icon ls-icon-teal">💬</span>
                <div class="ls-tool-row-info">
                  <span class="ls-tool-row-name">Comentarios IA</span>
                  <span class="ls-tool-row-desc">Comentar posts automáticamente</span>
                </div>
                <span class="ls-tool-row-arrow">→</span>
              </button>
              <button class="ls-tool-row" data-campaign="likes">
                <span class="ls-tool-row-icon ls-icon-pink">❤️</span>
                <div class="ls-tool-row-info">
                  <span class="ls-tool-row-name">Me gusta automático</span>
                  <span class="ls-tool-row-desc">Likear posts de perfiles</span>
                </div>
                <span class="ls-tool-row-arrow">→</span>
              </button>
              <button class="ls-tool-row" data-campaign="stories">
                <span class="ls-tool-row-icon ls-icon-purple">📖</span>
                <div class="ls-tool-row-info">
                  <span class="ls-tool-row-name">Interacción Historias</span>
                  <span class="ls-tool-row-desc">Like a stories del feed</span>
                </div>
                <span class="ls-tool-row-arrow">→</span>
              </button>
            </div>
          </div>

          <!-- RPA Controls (shown when campaign running) -->
          <div id="ls-rpa-controls" class="ls-section" style="display:none;">
            <div class="ls-section-title">⚙️ Motor RPA</div>
            <div class="ls-rpa-status">
              <div class="ls-progress-bar"><div id="ls-progress-fill" class="ls-progress-fill" style="width:0%"></div></div>
              <span id="ls-rpa-status-text" class="ls-text-secondary">Inactivo</span>
            </div>
            <div class="ls-rpa-buttons">
              <button id="ls-btn-rpa-pause" class="ls-btn ls-btn-warning" disabled>⏸ Pausar</button>
              <button id="ls-btn-rpa-resume" class="ls-btn ls-btn-success" disabled>▶ Reanudar</button>
              <button id="ls-btn-rpa-stop" class="ls-btn ls-btn-danger" disabled>⏹ Detener</button>
            </div>
          </div>

          <!-- Stats — Compact bottom row -->
          <div class="ls-section">
            <div class="ls-section-title">ESTADÍSTICAS DEL DÍA</div>
            <div class="ls-stats-row">
              <div class="ls-stat-mini">
                <span class="ls-stat-mini-badge ls-badge-primary">⚡</span>
                <div class="ls-stat-mini-data"><span id="ls-stat-daily-actions" class="ls-stat-mini-value">0/150</span><span class="ls-stat-mini-label">Acciones</span></div>
              </div>
              <div class="ls-stat-mini">
                <span class="ls-stat-mini-badge ls-badge-accent">✉️</span>
                <div class="ls-stat-mini-data"><span id="ls-stat-daily-dms" class="ls-stat-mini-value">0/30</span><span class="ls-stat-mini-label">DMs</span></div>
              </div>
              <div class="ls-stat-mini">
                <span class="ls-stat-mini-badge ls-badge-info">📊</span>
                <div class="ls-stat-mini-data"><span id="ls-stat-daily-profiles" class="ls-stat-mini-value">0</span><span class="ls-stat-mini-label">Perfiles</span></div>
              </div>
            </div>
          </div>

          <!-- Hidden safety elements for backward compat -->
          <div id="ls-safety-label" style="display:none;">Excelente</div>
          <div id="ls-safety-fill" style="display:none;"></div>
        </div>

        <!-- ═══ Campaigns ═══ -->
        <div id="ls-tab-campaigns" class="ls-tab-pane">
          <!-- Campaign Selector -->
          <div id="ls-campaign-selector" class="ls-campaign-selector">
            <button class="ls-campaign-card" data-campaign="messaging">
              <span class="ls-campaign-card-icon">📨</span>
              <div class="ls-campaign-card-info"><span class="ls-campaign-card-name">Envío de DMs</span><span class="ls-campaign-card-desc">Mensajes masivos personalizados con IA</span></div>
              <span class="ls-campaign-card-arrow">→</span>
            </button>
            <button class="ls-campaign-card" data-campaign="follow">
              <span class="ls-campaign-card-icon">👥</span>
              <div class="ls-campaign-card-info"><span class="ls-campaign-card-name">Seguir / Dejar de seguir</span><span class="ls-campaign-card-desc">Gestionar seguimientos masivos</span></div>
              <span class="ls-campaign-card-arrow">→</span>
            </button>
            <button class="ls-campaign-card" data-campaign="comments">
              <span class="ls-campaign-card-icon">💬</span>
              <div class="ls-campaign-card-info"><span class="ls-campaign-card-name">Comentarios IA</span><span class="ls-campaign-card-desc">Comentar posts automáticamente</span></div>
              <span class="ls-campaign-card-arrow">→</span>
            </button>
            <button class="ls-campaign-card" data-campaign="likes">
              <span class="ls-campaign-card-icon">❤️</span>
              <div class="ls-campaign-card-info"><span class="ls-campaign-card-name">Me gusta automático</span><span class="ls-campaign-card-desc">Likear posts de perfiles</span></div>
              <span class="ls-campaign-card-arrow">→</span>
            </button>
            <button class="ls-campaign-card" data-campaign="stories">
              <span class="ls-campaign-card-icon">📖</span>
              <div class="ls-campaign-card-info"><span class="ls-campaign-card-name">Interacción con Historias</span><span class="ls-campaign-card-desc">Like automático a stories</span></div>
              <span class="ls-campaign-card-arrow">→</span>
            </button>
          </div>

          <!-- Wizard: Messaging -->
          <div id="ls-wizard-messaging" class="ls-wizard" style="display:none;">
            <div class="ls-wizard-header">
              <button class="ls-wizard-back" data-wizard-close>← Volver</button>
              <span class="ls-wizard-title">📨 Envío de DMs</span>
            </div>
            <div class="ls-section">
              <div class="ls-section-title">📍 Cuenta Actual</div>
              <div class="ls-current-account-card">
                <div class="ls-current-account-dot"></div>
                <span id="ls-msg-account-name">Detectando cuenta...</span>
              </div>
            </div>
            <div class="ls-section">
              <div class="ls-section-title">🎯 Destinatarios</div>
              <div class="ls-target-selector">
                <label class="ls-radio-card"><input type="radio" name="ls-msg-target" value="followers" checked><div class="ls-radio-card-content"><span class="ls-radio-card-icon">👥</span><span class="ls-radio-card-label">Followers</span></div></label>
                <label class="ls-radio-card"><input type="radio" name="ls-msg-target" value="following"><div class="ls-radio-card-content"><span class="ls-radio-card-icon">➡️</span><span class="ls-radio-card-label">Following</span></div></label>
              </div>
              <p class="ls-text-secondary" style="margin-top:6px;font-size:10px;">La lista se extraerá automáticamente al iniciar el envío.</p>
            </div>
            <div class="ls-section">
              <div class="ls-section-title">✉️ Configuración del Mensaje</div>
              <div class="ls-form-group">
                <label class="ls-label">Mensaje base</label>
                <textarea id="ls-msg-base" class="ls-textarea" rows="4" placeholder="Escribe el mensaje base. Ej: Hola, vi tu perfil y me interesa tu contenido..."></textarea>
              </div>
              <div class="ls-form-row">
                <div class="ls-form-group"><label class="ls-label">Variaciones</label><input type="number" id="ls-msg-variations" class="ls-input" value="20" min="1" max="100" /></div>
                <div class="ls-form-group"><label class="ls-label">Tono</label><select id="ls-msg-tone" class="ls-select"><option value="profesional">Profesional</option><option value="casual">Casual</option><option value="amigable" selected>Amigable</option><option value="directo">Directo</option><option value="entusiasta">Entusiasta</option></select></div>
              </div>
              <div class="ls-form-group"><label class="ls-label">Reglas adicionales</label><input type="text" id="ls-msg-rules" class="ls-input" placeholder="Ej: No usar emojis, máximo 2 líneas..." /></div>
            </div>
            <div class="ls-section">
              <div class="ls-section-title">💼 Contexto de Negocio</div>
              <div class="ls-form-group"><label class="ls-label">Descripción de tu negocio</label><textarea id="ls-set-business-context" class="ls-textarea" rows="3" placeholder="Ej: Agencia de marketing digital especializada en redes sociales para pymes..."></textarea></div>
            </div>
            <div class="ls-section">
              <div class="ls-form-group"><label class="ls-label">Máximo de usuarios a contactar</label><input type="number" id="ls-msg-max-users" class="ls-input" value="50" min="1" max="500" /></div>
              <button id="ls-btn-start-messaging" class="ls-btn ls-btn-primary ls-btn-full">🚀 Iniciar Envío Masivo</button>
            </div>
          </div>

          <!-- Wizard: Follow/Unfollow -->
          <div id="ls-wizard-follow" class="ls-wizard" style="display:none;">
            <div class="ls-wizard-header">
              <button class="ls-wizard-back" data-wizard-close>← Volver</button>
              <span class="ls-wizard-title">👥 Seguir / Dejar de seguir</span>
            </div>
            <div class="ls-target-selector">
              <label class="ls-radio-card"><input type="radio" name="ls-action-type" value="follow" checked><div class="ls-radio-card-content"><span class="ls-radio-card-icon">➕</span><span class="ls-radio-card-label">Seguir</span></div></label>
              <label class="ls-radio-card"><input type="radio" name="ls-action-type" value="unfollow"><div class="ls-radio-card-content"><span class="ls-radio-card-icon">➖</span><span class="ls-radio-card-label">Dejar de seguir</span></div></label>
            </div>
            <p class="ls-text-secondary" style="margin-top:6px;font-size:10px;">Se extraerá la lista automáticamente al iniciar la acción.</p>
            <div class="ls-form-group" style="margin-top:var(--ls-space-md);"><label class="ls-label">Máximo de acciones</label><input type="number" id="ls-action-max" class="ls-input" value="30" min="1" max="200" /></div>
            <button id="ls-btn-start-follow-action" class="ls-btn ls-btn-primary ls-btn-full">🚀 Iniciar Acción</button>
          </div>

          <!-- Wizard: Comments -->
          <div id="ls-wizard-comments" class="ls-wizard" style="display:none;" >
            <div class="ls-wizard-header">
              <button class="ls-wizard-back" data-wizard-close>← Volver</button>
              <span class="ls-wizard-title">💬 Comentarios IA</span>
            </div>
            <p class="ls-text-secondary" style="font-size:10px;margin-bottom:8px;">Navega a los perfiles de tus followers/following, lee su última publicación y comenta automáticamente con IA.</p>
            <div class="ls-target-selector">
              <label class="ls-radio-card"><input type="radio" name="ls-comment-target" value="followers" checked><div class="ls-radio-card-content"><span class="ls-radio-card-icon">👥</span><span class="ls-radio-card-label">Followers</span></div></label>
              <label class="ls-radio-card"><input type="radio" name="ls-comment-target" value="following"><div class="ls-radio-card-content"><span class="ls-radio-card-icon">➡️</span><span class="ls-radio-card-label">Following</span></div></label>
            </div>
            <div class="ls-form-row" style="margin-top:var(--ls-space-md);">
              <div class="ls-form-group"><label class="ls-label">Tono</label><select id="ls-comment-tone" class="ls-select"><option value="profesional">Profesional</option><option value="casual">Casual</option><option value="amigable" selected>Amigable</option><option value="directo">Directo</option><option value="entusiasta">Entusiasta</option></select></div>
              <div class="ls-form-group"><label class="ls-label">Máximo usuarios</label><input type="number" id="ls-comment-max" class="ls-input" value="20" min="1" max="200" /></div>
            </div>
            <div class="ls-form-group"><label class="ls-label">Reglas adicionales</label><input type="text" id="ls-comment-rules" class="ls-input" placeholder="Ej: No usar emojis, máximo 10 palabras..." /></div>
            <button id="ls-btn-start-comments" class="ls-btn ls-btn-primary ls-btn-full">💬 Iniciar Comentarios</button>
          </div>

          <!-- Wizard: Likes -->
          <div id="ls-wizard-likes" class="ls-wizard" style="display:none;">
            <div class="ls-wizard-header">
              <button class="ls-wizard-back" data-wizard-close>← Volver</button>
              <span class="ls-wizard-title">❤️ Me gusta automático</span>
            </div>
            <p class="ls-text-secondary" style="font-size:10px;margin-bottom:8px;">Navega a perfiles de tus followers/following y da like a sus publicaciones.</p>
            <div class="ls-target-selector">
              <label class="ls-radio-card"><input type="radio" name="ls-like-target" value="followers" checked><div class="ls-radio-card-content"><span class="ls-radio-card-icon">👥</span><span class="ls-radio-card-label">Followers</span></div></label>
              <label class="ls-radio-card"><input type="radio" name="ls-like-target" value="following"><div class="ls-radio-card-content"><span class="ls-radio-card-icon">➡️</span><span class="ls-radio-card-label">Following</span></div></label>
            </div>
            <div class="ls-form-row" style="margin-top:var(--ls-space-md);">
              <div class="ls-form-group"><label class="ls-label">Posts por perfil</label><input type="number" id="ls-like-posts-per-user" class="ls-input" value="3" min="1" max="10" /></div>
              <div class="ls-form-group"><label class="ls-label">Máximo usuarios</label><input type="number" id="ls-like-max" class="ls-input" value="20" min="1" max="200" /></div>
            </div>
            <button id="ls-btn-start-likes" class="ls-btn ls-btn-primary ls-btn-full">❤️ Iniciar Likes</button>
          </div>

          <!-- Wizard: Stories -->
          <div id="ls-wizard-stories" class="ls-wizard" style="display:none;">
            <div class="ls-wizard-header">
              <button class="ls-wizard-back" data-wizard-close>← Volver</button>
              <span class="ls-wizard-title">📖 Interacción con Historias</span>
            </div>
            <p class="ls-text-secondary" style="font-size:10px;margin-bottom:8px;">Va al inicio de Instagram, abre historias y les da like automáticamente.</p>
            <div class="ls-form-group"><label class="ls-label">Máximo de historias</label><input type="number" id="ls-story-max" class="ls-input" value="10" min="1" max="50" /></div>
            <button id="ls-btn-start-stories" class="ls-btn ls-btn-primary ls-btn-full">📖 Iniciar Historias</button>
          </div>

          <!-- Progress section (always at campaigns root, visible when active) -->
          <div class="ls-campaign-progress">
            <div id="ls-msg-progress-container" class="ls-progress-container" style="display:none;">
              <div class="ls-progress-bar"><div id="ls-msg-progress-fill" class="ls-progress-fill" style="width:0%"></div></div>
              <span id="ls-msg-progress-text" class="ls-text-secondary">0 / 0</span>
            </div>
            <div id="ls-action-progress-container" class="ls-progress-container" style="display:none;">
              <div class="ls-progress-bar"><div id="ls-action-progress-fill" class="ls-progress-fill" style="width:0%"></div></div>
              <span id="ls-action-progress-text" class="ls-text-secondary">0 / 0</span>
            </div>
            <div id="ls-comment-progress-container" class="ls-progress-container" style="display:none;">
              <div class="ls-progress-bar"><div id="ls-comment-progress-fill" class="ls-progress-fill" style="width:0%"></div></div>
              <span id="ls-comment-progress-text" class="ls-text-secondary">0 / 0</span>
            </div>
            <div id="ls-like-progress-container" class="ls-progress-container" style="display:none;">
              <div class="ls-progress-bar"><div id="ls-like-progress-fill" class="ls-progress-fill" style="width:0%"></div></div>
              <span id="ls-like-progress-text" class="ls-text-secondary">0 / 0</span>
            </div>
            <div id="ls-story-progress-container" class="ls-progress-container" style="display:none;">
              <div class="ls-progress-bar"><div id="ls-story-progress-fill" class="ls-progress-fill" style="width:0%"></div></div>
              <span id="ls-story-progress-text" class="ls-text-secondary">0 / 0</span>
            </div>
          </div>
        </div>

        <!-- ═══ Activity (Logs) ═══ -->
        <div id="ls-tab-logs" class="ls-tab-pane">
          <div class="ls-logs-header">
            <div class="ls-logs-filters">
              <button class="ls-log-filter active" data-level="all">Todo</button>
              <button class="ls-log-filter" data-level="info">Info</button>
              <button class="ls-log-filter" data-level="success">OK</button>
              <button class="ls-log-filter" data-level="warn">Warn</button>
              <button class="ls-log-filter" data-level="error">Error</button>
            </div>
            <button id="ls-btn-clear-logs" class="ls-btn ls-btn-ghost ls-btn-sm">Limpiar</button>
          </div>
          <div id="ls-logs-container" class="ls-logs-container"></div>
        </div>

      </div>

      <!-- Settings Overlay -->
      <div id="ls-settings-overlay" class="ls-settings-overlay" style="display:none;">
        <div class="ls-settings-header">
          <button id="ls-btn-settings-close" class="ls-wizard-back" title="Volver">
            ← Volver
          </button>
          <span class="ls-settings-title">⚙️ Configuración</span>
        </div>
        <div class="ls-settings-content">

          <div class="ls-section">
            <div class="ls-section-title">🚦 Límites Diarios <span id="ls-settings-plan-badge" class="ls-badge-pro">🔒 Plan —</span></div>
            <div class="ls-form-group"><label class="ls-label">Acciones por día</label><input type="number" id="ls-set-actions-day" class="ls-input ls-input-locked" disabled /></div>
            <div class="ls-form-group"><label class="ls-label">Acciones por hora</label><input type="number" id="ls-set-actions-hour" class="ls-input ls-input-locked" disabled /></div>
            <div class="ls-form-group"><label class="ls-label">DMs por día</label><input type="number" id="ls-set-dms-day" class="ls-input ls-input-locked" disabled /></div>
          </div>

          <div class="ls-section">
            <div class="ls-section-title">🎨 Apariencia</div>
            <div class="ls-form-group"><label class="ls-label">Tema</label><select id="ls-set-theme" class="ls-input"><option value="dark">Modo Oscuro</option><option value="light">Modo Claro</option></select></div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="ls-panel-footer">
        <span class="ls-text-tertiary">Leadstagram · <span id="ls-plan-label">Plan: —</span> · v${LS_CONSTANTS.META.VERSION}</span>
      </div>

      </div><!-- /ls-main-panel -->
    </div>

    <!-- Minimized FAB -->
    <button id="ls-fab" class="ls-fab" style="display:none;" title="Abrir Leadstagram">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
    </button>
    `;
  }



  // ══════════════════════════════════════
  // Panel Event Handlers
  // ══════════════════════════════════════


  function _attachPanelEvents(root) {

    // ══════════════════════════════════════
    // AUTH — Login / Session Management
    // ══════════════════════════════════════

    // Helper: proxy fetch through background service worker (avoids mixed-content block)
    function _apiFetch(url, options = {}) {
      return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: 'API_PROXY', url, options }, (response) => {
          if (chrome.runtime.lastError) {
            return reject(new Error(chrome.runtime.lastError.message));
          }
          if (!response || response.error) {
            return reject(new Error(response?.error || 'Error de red'));
          }
          resolve(response);
        });
      });
    }

    async function _checkAuth() {
      const data = await new Promise(r => chrome.storage.local.get(['LS_token', 'LS_plan', 'LS_user'], r));
      if (data.LS_token && data.LS_plan) {
        _showMainPanel(data.LS_plan, data.LS_user);
        _verifyLicense(data.LS_token);
      }
    }

    async function _doLogin(email, password) {
      const errorEl = root.querySelector('#ls-login-error');
      const btn = root.querySelector('#ls-btn-login');
      errorEl.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Verificando...';

      try {
        const res = await _apiFetch(`${LS_API_URL}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });

        if (!res.ok) {
          throw new Error(res.body?.error || 'Error de autenticación');
        }

        const data = res.body;

        await new Promise(r => chrome.storage.local.set({
          LS_token: data.token,
          LS_plan: data.plan,
          LS_user: data.user,
          LS_subscription: data.subscription,
        }, r));

        const settings = await LSStorage.getSettings();
        settings.actionsPerDay = data.plan.maxActionsDay;
        settings.actionsPerHour = data.plan.maxActionsHour;
        settings.dmsPerDay = data.plan.maxDmsDay;
        await LSStorage.setSettings(settings);

        _showMainPanel(data.plan, data.user);
        LSLogger.success(`Sesión iniciada — Plan ${data.plan.name}`);
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Iniciar Sesión';
      }
    }

    async function _verifyLicense(token) {
      try {
        const res = await _apiFetch(`${LS_API_URL}/api/license/verify`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (res.ok) {
          if (!res.body?.valid) {
            await _doLogout();
            LSLogger.error('Licencia expirada — inicia sesión de nuevo');
          } else if (res.body.usage) {
            // Sincronizar estadísticas desde el servidor
            const stats = await LSStorage.getDailyStats();
            stats.actionsCount = res.body.usage.actionsCount;
            stats.dmsCount = res.body.usage.dmsCount;
            await chrome.storage.local.set({ LS_daily_stats: stats });
            _refreshDailyStats();
          }
        }
      } catch (e) {
        // API offline — fallback a local
      }
    }

    function _showMainPanel(plan, user) {
      const login = root.querySelector('#ls-login-screen');
      const main = root.querySelector('#ls-main-panel');
      if (login) login.style.display = 'none';
      if (main) main.style.display = '';

      // Update plan label
      const planLabel = root.querySelector('#ls-plan-label');
      if (planLabel && plan) planLabel.textContent = `Plan: ${plan.name}`;

      // Update limit fields (read-only display)
      const actDay = root.querySelector('#ls-set-actions-day');
      const actHour = root.querySelector('#ls-set-actions-hour');
      const dmsDay = root.querySelector('#ls-set-dms-day');
      if (actDay && plan) actDay.value = plan.maxActionsDay;
      if (actHour && plan) actHour.value = plan.maxActionsHour;
      if (dmsDay && plan) dmsDay.value = plan.maxDmsDay;

      // Update settings plan badge
      const settingsBadge = root.querySelector('#ls-settings-plan-badge');
      if (settingsBadge && plan) settingsBadge.textContent = `🔒 Plan ${plan.name}`;

      // Ensure profile card respects current context (only show on profile pages)
      const profileCard = root.querySelector('#ls-profile-card');
      const ctx = LSContextDetector.getContext();
      if (profileCard) {
        profileCard.style.display = (ctx && ctx.type === LSContextDetector.TYPES.PROFILE) ? 'flex' : 'none';
      }

      _refreshDailyStats();
    }

    async function _doLogout() {
      await new Promise(r => chrome.storage.local.remove(['LS_token', 'LS_plan', 'LS_user', 'LS_subscription'], r));
      const login = root.querySelector('#ls-login-screen');
      const main = root.querySelector('#ls-main-panel');
      if (login) login.style.display = '';
      if (main) main.style.display = 'none';
    }

    // ── Login button ──
    root.querySelector('#ls-btn-login')?.addEventListener('click', () => {
      const email = root.querySelector('#ls-login-email')?.value?.trim();
      const password = root.querySelector('#ls-login-password')?.value;
      if (email && password) _doLogin(email, password);
    });

    // ── Enter key on password field ──
    root.querySelector('#ls-login-password')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') root.querySelector('#ls-btn-login')?.click();
    });

    // ── Check stored auth on load ──
    _checkAuth();

    // ── View switching (3 pills + hidden compatibility tabs) ──
    const switchToView = (tabName) => {
      const viewMap = { 'dashboard': 'dashboard', 'campaigns': 'campaigns', 'messaging': 'campaigns', 'actions': 'campaigns', 'logs': 'logs' };
      const targetView = viewMap[tabName] || tabName;

      root.querySelectorAll('.ls-nav-pill').forEach(p => p.classList.remove('active'));
      root.querySelectorAll('.ls-tab-pane').forEach(p => p.classList.remove('active'));

      const pill = root.querySelector(`.ls-nav-pill[data-tab="${targetView}"]`);
      if (pill) pill.classList.add('active');

      const pane = root.querySelector(`#ls-tab-${targetView}`);
      if (pane) pane.classList.add('active');

      // Auto-show wizards with active progress when switching to campaigns
      if (targetView === 'campaigns') {
        root.querySelectorAll('.ls-wizard').forEach(w => {
          const hasProgress = w.querySelector('[id$="-progress-container"]');
          // Show wizard if it was already open (don't auto-close on tab switch)
        });
      }
    };

    root.querySelectorAll('.ls-nav-pill').forEach(pill => {
      pill.addEventListener('click', () => switchToView(pill.dataset.tab));
    });

    // Hidden compatibility tabs (used by resume functions)
    root.querySelectorAll('.ls-tab[data-tab]').forEach(tab => {
      tab.addEventListener('click', () => switchToView(tab.dataset.tab));
    });

    // ── Tool Row Cards (Dashboard) → switch to campaigns + open wizard ──
    root.querySelectorAll('.ls-tool-row[data-campaign]').forEach(card => {
      card.addEventListener('click', () => {
        switchToView('campaigns');
        const campaign = card.dataset.campaign;
        _openWizard(root, campaign);
      });
    });

    // ── Campaign Cards (Campaigns tab) → open wizard ──
    root.querySelectorAll('.ls-campaign-card[data-campaign]').forEach(card => {
      card.addEventListener('click', () => {
        const campaign = card.dataset.campaign;
        _openWizard(root, campaign);
      });
    });

    // ── Wizard back buttons ──
    root.querySelectorAll('[data-wizard-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        _closeAllWizards(root);
      });
    });

    // ── Minimize / Close ──
    root.querySelector('#ls-btn-minimize')?.addEventListener('click', () => {
      root.querySelector('#ls-panel').style.display = 'none';
      root.querySelector('#ls-fab').style.display = 'flex';
    });
    root.querySelector('#ls-btn-close')?.addEventListener('click', () => {
      root.querySelector('#ls-panel').style.display = 'none';
      root.querySelector('#ls-fab').style.display = 'flex';
    });
    root.querySelector('#ls-fab')?.addEventListener('click', () => {
      root.querySelector('#ls-panel').style.display = 'flex';
      root.querySelector('#ls-fab').style.display = 'none';
    });

    // ── Settings Overlay ──
    root.querySelector('#ls-btn-settings-toggle')?.addEventListener('click', () => {
      const overlay = root.querySelector('#ls-settings-overlay');
      if (overlay) overlay.style.display = 'flex';
    });
    root.querySelector('#ls-btn-settings-close')?.addEventListener('click', () => {
      const overlay = root.querySelector('#ls-settings-overlay');
      if (overlay) overlay.style.display = 'none';
    });

    // ── RPA Controls ──
    root.querySelector('#ls-btn-rpa-pause')?.addEventListener('click', () => LSRPAEngine.pause());
    root.querySelector('#ls-btn-rpa-resume')?.addEventListener('click', () => LSRPAEngine.resume());
    root.querySelector('#ls-btn-rpa-stop')?.addEventListener('click', () => LSRPAEngine.stop());

    // ── Messaging Tab — Start Batch Send ──
    root.querySelector('#ls-btn-start-messaging')?.addEventListener('click', async () => {
      await _startMessagingBatch(root);
    });

    // ── Actions Tab — Start Follow/Unfollow ──
    root.querySelector('#ls-btn-start-follow-action')?.addEventListener('click', async () => {
      await _startFollowAction(root);
    });

    // ── Actions Tab — Start Comments ──
    root.querySelector('#ls-btn-start-comments')?.addEventListener('click', async () => {
      await _startCommentBatch(root);
    });

    // ── Actions Tab — Start Auto-Likes ──
    root.querySelector('#ls-btn-start-likes')?.addEventListener('click', async () => {
      await _startAutoLikeBatch(root);
    });

    // ── Actions Tab — Start Story Interaction ──
    root.querySelector('#ls-btn-start-stories')?.addEventListener('click', async () => {
      await _startStoryInteraction(root);
    });

    // ── Theme auto-save ──
    root.querySelector('#ls-set-theme')?.addEventListener('change', async (e) => {
      const theme = e.target.value || 'dark';
      const settings = await LSStorage.getSettings();
      settings.theme = theme;
      await LSStorage.setSettings(settings);
      if (theme === 'light') {
        document.querySelector('#ls-panel-root')?.classList.add('ls-theme-light');
      } else {
        document.querySelector('#ls-panel-root')?.classList.remove('ls-theme-light');
      }
      LSLogger.success('Tema actualizado');
    });

    // ── Logs Tab ──
    root.querySelectorAll('.ls-log-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.ls-log-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        _filterLogs(btn.dataset.level);
      });
    });
    root.querySelector('#ls-btn-clear-logs')?.addEventListener('click', () => { LSLogger.clear(); });

    // ── Initial data load ──
    _loadSettings();
    _refreshDailyStats();
    _updateMessagingAccount();
    _updateSafetyMeter();
  }

  // ── Wizard helpers ──
  function _openWizard(root, campaignType) {
    const wizardMap = {
      'messaging': 'ls-wizard-messaging',
      'follow': 'ls-wizard-follow',
      'comments': 'ls-wizard-comments',
      'likes': 'ls-wizard-likes',
      'stories': 'ls-wizard-stories',
    };
    const wizardId = wizardMap[campaignType];
    if (!wizardId) return;

    // Hide campaign selector, show wizard
    const selector = root.querySelector('#ls-campaign-selector');
    if (selector) selector.style.display = 'none';

    root.querySelectorAll('.ls-wizard').forEach(w => w.style.display = 'none');
    const wizard = root.querySelector(`#${wizardId}`);
    if (wizard) wizard.style.display = 'block';
  }

  function _closeAllWizards(root) {
    root.querySelectorAll('.ls-wizard').forEach(w => w.style.display = 'none');
    const selector = root.querySelector('#ls-campaign-selector');
    if (selector) selector.style.display = '';
  }

  // ── Safety Meter ──
  async function _updateSafetyMeter() {
    const stats = await LSStorage.getDailyStats();
    const settings = await LSStorage.getSettings();
    const usage = stats.actionsCount / settings.actionsPerDay;
    const safety = Math.max(0, Math.round((1 - usage) * 100));

    const fill = document.querySelector('#ls-safety-fill');
    const label = document.querySelector('#ls-safety-label');
    if (fill) fill.style.width = safety + '%';
    if (label) {
      if (safety >= 70) { label.textContent = 'Excelente'; label.style.color = ''; }
      else if (safety >= 40) { label.textContent = 'Moderado'; label.style.color = 'var(--ls-warning)'; }
      else { label.textContent = 'Precaución'; label.style.color = 'var(--ls-error)'; }
    }
    if (fill) {
      if (safety >= 70) fill.style.background = 'linear-gradient(90deg, var(--ls-success), var(--ls-accent))';
      else if (safety >= 40) fill.style.background = 'linear-gradient(90deg, var(--ls-warning), var(--ls-accent))';
      else fill.style.background = 'linear-gradient(90deg, var(--ls-error), var(--ls-warning))';
    }
  }



  // ══════════════════════════════════════
  // Panel Update Functions
  // ══════════════════════════════════════

  function _updatePanelContext(ctx) {
    const el = document.querySelector('#ls-context-text');
    if (el) el.textContent = LSContextDetector.getContextLabel(ctx);

    const profileCard = document.querySelector('#ls-profile-card');
    const isProfile = ctx.type === LSContextDetector.TYPES.PROFILE;

    if (isProfile && profileCard) {
      profileCard.style.display = 'flex';
      // Wait for page transition to complete before scraping
      setTimeout(() => {
        const currentCtx = LSContextDetector.getContext();
        if (currentCtx.type === LSContextDetector.TYPES.PROFILE) {
          const data = LSScraper.scrapeProfile();
          _displayProfileData(data);
        }
      }, 1500);
    } else if (profileCard) {
      profileCard.style.display = 'none';
    }
    _updateMessagingAccount();
  }

  function _updateMessagingAccount() {
    const ctx = LSContextDetector.getContext();
    const nameEl = document.querySelector('#ls-msg-account-name');
    if (nameEl) {
      if (ctx.type === LSContextDetector.TYPES.PROFILE && ctx.username) {
        nameEl.textContent = `@${ctx.username}`;
      } else {
        const navLinks = document.querySelectorAll('nav a[href*="/"]');
        let loggedUser = null;
        navLinks.forEach(a => {
          const href = a.getAttribute('href');
          if (href && href.match(/^\/[a-zA-Z0-9._]+\/$/)) {
            const parts = href.replace(/\//g, '');
            if (!LS_CONSTANTS.CONTEXT.RESERVED_PATHS.includes(parts)) {
              loggedUser = parts;
            }
          }
        });
        nameEl.textContent = loggedUser ? `@${loggedUser}` : 'Navega a tu perfil para detectar';
      }
    }
  }

  function _displayProfileData(data) {
    const el = (id) => document.querySelector(`#${id}`);
    if (data.avatarUrl) { const avatar = el('ls-profile-avatar'); if (avatar) avatar.src = data.avatarUrl; }
    const nameEl = el('ls-profile-name'); if (nameEl) nameEl.textContent = `@${data.username}` || '—';
    const fullnameEl = el('ls-profile-fullname'); if (fullnameEl) fullnameEl.textContent = data.fullName || '';
    const verifiedEl = el('ls-verified-badge'); if (verifiedEl) verifiedEl.style.display = data.isVerified ? 'inline' : 'none';
    const postsEl = el('ls-stat-posts'); if (postsEl) postsEl.textContent = LSUtils.formatNumber(data.postsCount);
    const followersEl = el('ls-stat-followers'); if (followersEl) followersEl.textContent = LSUtils.formatNumber(data.followersCount);
    const followingEl = el('ls-stat-following'); if (followingEl) followingEl.textContent = LSUtils.formatNumber(data.followingCount);
    const bioEl = el('ls-profile-bio'); if (bioEl) bioEl.textContent = data.bio || '';
  }

  function _updatePanelState(payload) {
    const dot = document.querySelector('#ls-status-dot');
    const statusText = document.querySelector('#ls-rpa-status-text');
    const progressFill = document.querySelector('#ls-progress-fill');
    const msgProgressText = document.querySelector('#ls-msg-progress-text');
    const msgProgressFill = document.querySelector('#ls-msg-progress-fill');
    const actionProgressText = document.querySelector('#ls-action-progress-text');
    const actionProgressFill = document.querySelector('#ls-action-progress-fill');

    const stateColors = {
      [LS_CONSTANTS.STATES.IDLE]: '',
      [LS_CONSTANTS.STATES.RUNNING]: 'running',
      [LS_CONSTANTS.STATES.PAUSED]: 'paused',
      [LS_CONSTANTS.STATES.COMPLETED]: 'completed',
      [LS_CONSTANTS.STATES.ERROR]: 'error',
    };

    if (dot) {
      dot.className = 'ls-status-dot';
      if (stateColors[payload.to]) dot.classList.add(stateColors[payload.to]);
    }

    const labels = {
      [LS_CONSTANTS.STATES.IDLE]: 'Inactivo',
      [LS_CONSTANTS.STATES.RUNNING]: 'Ejecutando...',
      [LS_CONSTANTS.STATES.PAUSED]: 'Pausado',
      [LS_CONSTANTS.STATES.COMPLETED]: 'Completado',
      [LS_CONSTANTS.STATES.ERROR]: 'Error',
    };

    // ── Wait countdown tick ──
    if (payload.event === 'wait-tick') {
      const countdownText = `⏳ Esperando ${payload.remaining}s...`;
      if (statusText) statusText.textContent = countdownText;
      return; // Don't update other UI during ticks
    }

    if (statusText) statusText.textContent = labels[payload.to] || payload.to;

    // ── Task progress ──
    if (payload.event === 'task-complete' || payload.event === 'task-start') {
      const pct = payload.total > 0 ? Math.round((payload.index + 1) / payload.total * 100) : 0;
      if (progressFill) progressFill.style.width = pct + '%';

      // Calculate "user number" — messaging tasks come in groups of 4 (openDM, wait, send, wait)
      // follow/unfollow tasks come in groups of 4 (navigate, wait, action, wait)
      const tasksPerUser = 4;
      const userIndex = Math.floor(payload.index / tasksPerUser) + 1;
      const totalUsers = Math.ceil(payload.total / tasksPerUser);

      // Determine progress text based on task type
      let progressLabel = '';
      if (payload.task === 'openDMViaLink') {
        progressLabel = `📨 Enviando DM (${userIndex}/${totalUsers})` + (payload.username ? ` — @${payload.username}` : '');
      } else if (payload.task === 'sendMessage') {
        progressLabel = `✉️ Mensaje enviado (${userIndex}/${totalUsers})`;
      } else if (payload.task === 'navigateToProfile') {
        progressLabel = `🔗 Navegando (${userIndex}/${totalUsers})` + (payload.username ? ` — @${payload.username}` : '');
      } else if (payload.task === 'followUser') {
        progressLabel = `➕ Siguiendo (${userIndex}/${totalUsers})` + (payload.username ? ` — @${payload.username}` : '');
      } else if (payload.task === 'unfollowUser') {
        progressLabel = `➖ Dejando de seguir (${userIndex}/${totalUsers})` + (payload.username ? ` — @${payload.username}` : '');
      } else if (payload.task === 'wait') {
        progressLabel = `⏳ Esperando... (${userIndex}/${totalUsers})`;
      }

      // Update messaging tab progress
      if (msgProgressText && (progressLabel.includes('DM') || progressLabel.includes('Mensaje') || (payload.task === 'wait' && document.querySelector('#ls-tab-campaigns.active')))) {
        msgProgressText.textContent = progressLabel;
        if (msgProgressFill) msgProgressFill.style.width = pct + '%';
      }

      // Update actions tab progress
      if (actionProgressText && (progressLabel.includes('Siguiendo') || progressLabel.includes('Dejando') || progressLabel.includes('Navegando'))) {
        actionProgressText.textContent = progressLabel;
        if (actionProgressFill) actionProgressFill.style.width = pct + '%';
      }

      // Update RPA status text with the progress
      if (statusText && progressLabel) {
        statusText.textContent = progressLabel;
      }
    }

    // ── Completed state ──
    if (payload.to === LS_CONSTANTS.STATES.COMPLETED) {
      if (msgProgressText) msgProgressText.textContent = '✅ Envío completado';
      if (actionProgressText) actionProgressText.textContent = '✅ Acción completada';
      if (statusText) statusText.textContent = '✅ Completado';
    }

    if (payload.to === LS_CONSTANTS.STATES.RUNNING || payload.to === LS_CONSTANTS.STATES.PAUSED) { _showRPAControls(); }

    const pauseBtn = document.querySelector('#ls-btn-rpa-pause');
    const resumeBtn = document.querySelector('#ls-btn-rpa-resume');
    const stopBtn = document.querySelector('#ls-btn-rpa-stop');
    if (pauseBtn) pauseBtn.disabled = payload.to !== LS_CONSTANTS.STATES.RUNNING;
    if (resumeBtn) resumeBtn.disabled = payload.to !== LS_CONSTANTS.STATES.PAUSED;
    if (stopBtn) stopBtn.disabled = payload.to === LS_CONSTANTS.STATES.IDLE || payload.to === LS_CONSTANTS.STATES.COMPLETED;

    _refreshDailyStats();
  }

  function _handleAntiBlockEvent(event, data) {
    if (event === 'circuit-break') {
      const dot = document.querySelector('#ls-status-dot');
      if (dot) { dot.className = 'ls-status-dot error'; }
      LSLogger.error(`⚠️ CIRCUIT BREAKER: Pausa de ${data.minutes} minutos`);
    }
  }

  function _showRPAControls() {
    const controls = document.querySelector('#ls-rpa-controls');
    if (controls) controls.style.display = 'block';
  }

  // ── Log rendering ──
  function _appendPanelLog(entry) {
    const container = document.querySelector('#ls-logs-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `ls-log-entry ls-log-${entry.level}`;
    div.dataset.level = entry.level;
    div.innerHTML = `<span class="ls-log-time">${entry.time}</span><span class="ls-log-msg">${LSUtils.escapeHtml(entry.message)}</span>`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    const activeFilter = document.querySelector('.ls-log-filter.active')?.dataset.level || 'all';
    if (activeFilter !== 'all' && entry.level !== activeFilter) { div.style.display = 'none'; }
  }

  function _clearPanelLogs() { const c = document.querySelector('#ls-logs-container'); if (c) c.innerHTML = ''; }

  function _filterLogs(level) {
    document.querySelectorAll('.ls-log-entry').forEach(entry => {
      entry.style.display = (level === 'all' || entry.dataset.level === level) ? '' : 'none';
    });
  }

  // ── Settings ──
  async function _loadSettings() {
    const settings = await LSStorage.getSettings();
    const el = (id) => document.querySelector(`#${id}`);
    const actEl = el('ls-set-actions-day'); if (actEl) actEl.value = settings.actionsPerDay;
    const hourEl = el('ls-set-actions-hour'); if (hourEl) hourEl.value = settings.actionsPerHour;
    const dmsEl = el('ls-set-dms-day'); if (dmsEl) dmsEl.value = settings.dmsPerDay;
    const bizEl = el('ls-set-business-context'); if (bizEl) bizEl.value = settings.businessContext || '';
    const themeEl = el('ls-set-theme'); if (themeEl) themeEl.value = settings.theme || 'dark';

    // Apply theme on load
    if (settings.theme === 'light') {
      document.querySelector('#ls-panel-root')?.classList.add('ls-theme-light');
    } else {
      document.querySelector('#ls-panel-root')?.classList.remove('ls-theme-light');
    }
  }

  // ══════════════════════════════════════
  // Messaging Center Logic
  // ══════════════════════════════════════

  async function _startMessagingBatch(root) {
    const ctx = LSContextDetector.getContext();
    if (ctx.type !== LSContextDetector.TYPES.PROFILE) {
      LSLogger.warn('Debes estar en un perfil de Instagram para usar el centro de mensajería');
      return;
    }

    const targetType = root.querySelector('input[name="ls-msg-target"]:checked')?.value || 'followers';
    const baseMessage = root.querySelector('#ls-msg-base')?.value?.trim();
    const numVariations = parseInt(root.querySelector('#ls-msg-variations')?.value) || 20;
    const tone = root.querySelector('#ls-msg-tone')?.value || 'amigable';
    const rules = root.querySelector('#ls-msg-rules')?.value?.trim() || '';
    const maxUsers = parseInt(root.querySelector('#ls-msg-max-users')?.value) || 50;

    if (!baseMessage) {
      LSLogger.warn('Escribe un mensaje base primero');
      return;
    }

    // Get business context from settings
    const settings = await LSStorage.getSettings();
    const businessContext = settings.businessContext || '';

    const progressContainer = root.querySelector('#ls-msg-progress-container');
    const progressFill = root.querySelector('#ls-msg-progress-fill');
    const progressText = root.querySelector('#ls-msg-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';

    // Step 1: Generate message variations via API
    if (progressText) progressText.textContent = '🤖 Generando variaciones de mensaje...';
    if (progressFill) progressFill.style.width = '10%';

    let variations;
    try {
      variations = await LSMessaging.generateVariations(baseMessage, numVariations, tone, businessContext, rules);
    } catch (err) {
      LSLogger.error(`Error al generar variaciones: ${err.message}`);
      if (progressText) progressText.textContent = '❌ Error generando variaciones';
      return;
    }

    // Step 2: Extract followers/following list
    if (progressText) progressText.textContent = '📋 Extrayendo lista de usuarios...';
    if (progressFill) progressFill.style.width = '30%';

    const linkSelector = targetType === 'followers'
      ? LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) {
      LSLogger.error(`No se encontró el enlace de ${targetType}`);
      if (progressText) progressText.textContent = `❌ Enlace de ${targetType} no encontrado`;
      return;
    }

    LSUtils.simulateClick(link);
    await LSUtils.sleep(2500);

    const users = await LSScraper.scrapeFollowerList(maxUsers, (current, total) => {
      const pct = 30 + Math.round((current / total) * 40);
      if (progressFill) progressFill.style.width = pct + '%';
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
    });

    if (users.length === 0) {
      LSLogger.warn('No se encontraron usuarios para enviar mensajes');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    // Close modal
    const closeBtn = document.querySelector(LS_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { LSUtils.simulateClick(closeBtn); await LSUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await LSUtils.sleep(500); }

    // Step 3: Start batch send via ig.me/m/
    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);

    if (progressText) progressText.textContent = `🚀 Iniciando envío: ${usernames.length} usuarios, ${variations.length} variaciones`;
    if (progressFill) progressFill.style.width = '80%';

    LSLogger.success(`Lista extraída: ${usernames.length} usuarios. Iniciando envío con ${variations.length} variaciones...`);

    await LSMessaging.batchSendWithVariations(usernames, variations);
    _showRPAControls();
    _refreshDailyStats();
  }

  // ══════════════════════════════════════
  // Follow/Unfollow Logic
  // ══════════════════════════════════════

  async function _startFollowAction(root) {
    const ctx = LSContextDetector.getContext();
    if (ctx.type !== LSContextDetector.TYPES.PROFILE) {
      LSLogger.warn('Debes estar en un perfil de Instagram para usar esta acción');
      return;
    }

    const actionType = root.querySelector('input[name="ls-action-type"]:checked')?.value || 'follow';
    const maxActions = parseInt(root.querySelector('#ls-action-max')?.value) || 30;

    const progressContainer = root.querySelector('#ls-action-progress-container');
    const progressFill = root.querySelector('#ls-action-progress-fill');
    const progressText = root.querySelector('#ls-action-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Abriendo lista...';

    // Open the followers/following modal
    const listType = actionType === 'follow' ? 'followers' : 'following';
    const linkSelector = listType === 'followers'
      ? LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) { LSLogger.error(`No se encontró el enlace de ${listType}`); return; }

    LSUtils.simulateClick(link);
    await LSUtils.sleep(2500);

    // Wait for dialog
    const dialog = await LSUtils.waitForElement('[role="dialog"]', 5000);
    if (!dialog) {
      LSLogger.error('No se encontró el diálogo de la lista');
      if (progressText) progressText.textContent = '❌ Diálogo no encontrado';
      return;
    }

    // Scroll to load more users inside the dialog
    if (progressText) progressText.textContent = 'Cargando usuarios...';
    const findScrollable = (el) => {
      const divs = el.querySelectorAll('div');
      for (const d of divs) {
        const s = window.getComputedStyle(d);
        if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && d.scrollHeight > d.clientHeight) return d;
      }
      return null;
    };

    const scrollable = findScrollable(dialog);
    if (scrollable) {
      let lastH = 0, tries = 0;
      while (tries < 15) {
        scrollable.scrollTop = scrollable.scrollHeight;
        await LSUtils.sleep(1200);
        const btns = _findActionButtons(dialog, actionType);
        if (progressText) progressText.textContent = `Cargando usuarios... (${btns.length} encontrados)`;
        if (btns.length >= maxActions) break;
        if (scrollable.scrollHeight === lastH) break;
        lastH = scrollable.scrollHeight;
        tries++;
      }
    }

    // Find all actionable buttons
    const actionButtons = _findActionButtons(dialog, actionType);
    if (actionButtons.length === 0) {
      const label = actionType === 'follow' ? 'seguir' : 'dejar de seguir';
      LSLogger.warn(`No se encontraron usuarios para ${label}`);
      if (progressText) progressText.textContent = `❌ No hay usuarios para ${label}`;
      return;
    }

    const toProcess = actionButtons.slice(0, maxActions);
    LSLogger.info(`${toProcess.length} usuarios para ${actionType === 'follow' ? 'seguir' : 'dejar de seguir'}`);
    let successCount = 0;

    for (let i = 0; i < toProcess.length; i++) {
      const check = await LSAntiBlock.preActionCheck('general');
      if (!check.proceed) {
        LSLogger.warn(`Acción detenida por seguridad: ${check.reason}`);
        if (progressText) progressText.textContent = `⚠️ Pausado: ${check.reason}`;
        break;
      }

      const { btn, username } = toProcess[i];
      btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await LSUtils.sleep(500);

      const label = actionType === 'follow' ? 'Siguiendo' : 'Dejando de seguir';
      const icon = actionType === 'follow' ? '➕' : '➖';
      if (progressText) progressText.textContent = `${icon} ${label} (${i + 1}/${toProcess.length}) — @${username}`;
      if (progressFill) progressFill.style.width = Math.round((i + 1) / toProcess.length * 100) + '%';

      LSUtils.simulateClick(btn);
      await LSUtils.sleep(800);

      // For unfollow, Instagram shows a confirmation dialog
      if (actionType === 'unfollow') {
        await LSUtils.sleep(1000);
        const allDialogBtns = document.querySelectorAll('[role="dialog"] button');
        for (const cBtn of allDialogBtns) {
          const t = cBtn.textContent.trim().toLowerCase();
          if (t === 'unfollow' || t.includes('dejar de seguir')) {
            LSUtils.simulateClick(cBtn);
            await LSUtils.sleep(800);
            break;
          }
        }
      }

      await LSAntiBlock.recordAction(actionType);
      successCount++;
      LSLogger.success(`${actionType === 'follow' ? 'Seguido' : 'Dejado de seguir'}: @${username} ✓`);

      // Delay with countdown
      if (i < toProcess.length - 1) {
        const delay = Math.floor(Math.random() * 3000) + 2000;
        const endTime = Date.now() + delay;
        while (Date.now() < endTime) {
          const rem = Math.ceil((endTime - Date.now()) / 1000);
          if (progressText) progressText.textContent = `⏳ Esperando ${rem}s... (${i + 1}/${toProcess.length})`;
          await LSUtils.sleep(Math.min(1000, endTime - Date.now()));
        }
      }
    }

    if (progressText) progressText.textContent = `✅ Completado: ${successCount} usuarios ${actionType === 'follow' ? 'seguidos' : 'dejados de seguir'}`;
    LSLogger.success(`Acción completada: ${successCount}/${toProcess.length}`);
    _refreshDailyStats();
  }

  /**
   * Finds Follow/Following buttons inside the modal dialog.
   * Returns array of { btn, username } objects.
   */
  function _findActionButtons(dialog, actionType) {
    const results = [];
    const allButtons = dialog.querySelectorAll('button');

    for (const btn of allButtons) {
      const text = btn.textContent.trim().toLowerCase();
      let isMatch = false;

      if (actionType === 'follow') {
        // Match "Follow" or "Seguir" but NOT "Following"/"Siguiendo"/"Unfollow"
        isMatch = (text === 'follow' || text === 'seguir');
      } else {
        // Match "Following" or "Siguiendo" for unfollow
        isMatch = (text === 'following' || text === 'siguiendo');
      }

      if (isMatch) {
        const row = btn.closest('li') || btn.closest('div[class]')?.parentElement;
        let username = 'desconocido';
        if (row) {
          const links = row.querySelectorAll('a[href*="/"]');
          for (const a of links) {
            const href = a.getAttribute('href') || '';
            const match = href.match(/^\/([a-zA-Z0-9._]+)\/?$/);
            if (match) { username = match[1]; break; }
          }
        }
        results.push({ btn, username });
      }
    }
    return results;
  }

  // ══════════════════════════════════════
  // Comments Logic
  // ══════════════════════════════════════

  async function _startCommentBatch(root) {
    const ctx = LSContextDetector.getContext();
    if (ctx.type !== LSContextDetector.TYPES.PROFILE) {
      LSLogger.warn('Debes estar en un perfil de Instagram para usar los comentarios');
      return;
    }

    const targetType = root.querySelector('input[name="ls-comment-target"]:checked')?.value || 'followers';
    const tone = root.querySelector('#ls-comment-tone')?.value || 'amigable';
    const maxUsers = parseInt(root.querySelector('#ls-comment-max')?.value) || 20;
    const rulesText = root.querySelector('#ls-comment-rules')?.value?.trim() || '';
    const rules = rulesText ? [rulesText] : [];

    const progressContainer = root.querySelector('#ls-comment-progress-container');
    const progressFill = root.querySelector('#ls-comment-progress-fill');
    const progressText = root.querySelector('#ls-comment-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Extrayendo lista de usuarios...';

    // Step 1: Open modal and extract usernames
    const linkSelector = targetType === 'followers'
      ? LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) {
      LSLogger.error(`No se encontró el enlace de ${targetType}`);
      if (progressText) progressText.textContent = `❌ Enlace de ${targetType} no encontrado`;
      return;
    }

    LSUtils.simulateClick(link);
    await LSUtils.sleep(2500);

    const users = await LSScraper.scrapeFollowerList(maxUsers, (current, total) => {
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
      if (progressFill) progressFill.style.width = Math.round((current / Math.max(total, 1)) * 30) + '%';
    });

    if (users.length === 0) {
      LSLogger.warn('No se encontraron usuarios');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    // Close modal
    const closeBtn = document.querySelector(LS_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { LSUtils.simulateClick(closeBtn); await LSUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await LSUtils.sleep(500); }

    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);

    LSLogger.info(`${usernames.length} usuarios extraídos. Iniciando comentarios...`);

    // Save comment job to storage (survives page reloads)
    const commentJob = {
      usernames,
      currentIndex: 0,
      tone,
      rules,
      successCount: 0,
      skipCount: 0,
    };

    await new Promise(r => chrome.storage.local.set({ LS_comment_job: JSON.stringify(commentJob) }, r));

    // Start processing the first user
    await _processNextComment(commentJob);
  }

  /**
   * Process the next user in the comment job.
   * Navigates to the user's profile (causing page reload).
   */
  async function _processNextComment(job) {
    if (job.currentIndex >= job.usernames.length) {
      chrome.storage.local.remove('LS_comment_job');
      LSLogger.success(`✅ Comentarios completados: ${job.successCount} comentados, ${job.skipCount} omitidos`);
      const progressText = document.querySelector('#ls-comment-progress-text');
      if (progressText) progressText.textContent = `✅ Completado: ${job.successCount} comentados, ${job.skipCount} omitidos`;
      return;
    }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    LSLogger.info(`💬 Comentarios (${idx}/${total}) — Navegando a @${username}...`);

    const progressText = document.querySelector('#ls-comment-progress-text');
    const progressFill = document.querySelector('#ls-comment-progress-fill');
    if (progressText) progressText.textContent = `🔗 Navegando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    // Save job state before navigating (page will reload)
    await new Promise(r => chrome.storage.local.set({ LS_comment_job: JSON.stringify(job) }, r));

    // Navigate to profile
    window.location.href = `https://www.instagram.com/${username}/`;
  }

  /**
   * Resume comment job after page reload.
   * Called from initialization if a comment job exists in storage.
   */
  async function _resumeCommentJob() {
    const data = await new Promise(r => chrome.storage.local.get('LS_comment_job', r));
    if (!data.LS_comment_job) return false;

    let job;
    try { job = JSON.parse(data.LS_comment_job); } catch (e) { chrome.storage.local.remove('LS_comment_job'); return false; }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    LSLogger.info(`♻️ Reanudando comentarios (${idx}/${total}) — @${username}`);

    // Switch to Actions tab and show progress bar
    setTimeout(() => {
      const actionsTab = document.querySelector('.ls-tab[data-tab="actions"]');
      if (actionsTab) actionsTab.click();
    }, 500);

    const progressContainer = document.querySelector('#ls-comment-progress-container');
    const progressFill = document.querySelector('#ls-comment-progress-fill');
    const progressText = document.querySelector('#ls-comment-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = `💬 Procesando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    // Wait for profile to load
    await LSUtils.sleep(4000);

    // Step 1: Find the latest post on the profile
    const postLinks = document.querySelectorAll(LS_CONSTANTS.SELECTORS.POST.GRID_ITEMS);
    if (!postLinks || postLinks.length === 0) {
      LSLogger.warn(`@${username}: No tiene publicaciones — omitido`);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    // Click the first (latest) post
    LSLogger.info(`@${username}: Abriendo última publicación...`);
    LSUtils.simulateClick(postLinks[0]);
    await LSUtils.sleep(3000);

    // Step 2: Extract caption text from the post
    const caption = _extractPostCaption();

    if (!caption || caption.length < 5) {
      LSLogger.warn(`@${username}: No tiene texto en su publicación — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await LSUtils.sleep(500);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    LSLogger.info(`@${username}: Caption encontrado (${caption.length} chars). Generando comentario...`);
    if (progressText) progressText.textContent = `🤖 Generando comentario (${idx}/${total}) — @${username}`;

    // Step 3: Call API to generate comment
    let comment;
    try {
      comment = await LSMessaging.generateComment(caption, job.tone, job.rules);
    } catch (err) {
      LSLogger.error(`@${username}: Error API — ${err.message}`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await LSUtils.sleep(500);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    LSLogger.info(`@${username}: Comentario: "${comment}"`);
    if (progressText) progressText.textContent = `✍️ Escribiendo comentario (${idx}/${total}) — @${username}`;

    // Step 4: Find and activate the comment input
    // Instagram's comment area needs to be clicked first to expand
    // Look for the "Add a comment" / "Añade un comentario" placeholder or emoji button area
    let commentInput = null;

    // Try 1: Direct textarea search
    const textareaSelectors = [
      'textarea[aria-label*="comentario"]',
      'textarea[aria-label*="comment"]',
      'textarea[placeholder*="comentario"]',
      'textarea[placeholder*="comment"]',
      'form textarea',
    ];

    for (const sel of textareaSelectors) {
      commentInput = document.querySelector(sel);
      if (commentInput) {
        LSLogger.info(`@${username}: Textarea encontrada con: ${sel}`);
        break;
      }
    }

    // Try 2: If no textarea found, look for the comment placeholder text and click it
    if (!commentInput) {
      const placeholders = document.querySelectorAll('span, div, section');
      for (const el of placeholders) {
        const text = el.textContent?.trim()?.toLowerCase() || '';
        if ((text.includes('add a comment') || text.includes('añade un comentario') || text.includes('agrega un comentario')) && el.offsetParent !== null) {
          LSLogger.info(`@${username}: Clickeando placeholder de comentario para expandir...`);
          LSUtils.simulateClick(el);
          await LSUtils.sleep(1500);
          // Now search for the textarea again
          for (const sel of textareaSelectors) {
            commentInput = document.querySelector(sel);
            if (commentInput) break;
          }
          break;
        }
      }
    }

    // Try 3: Search for contenteditable div in the comment area
    if (!commentInput) {
      const editables = document.querySelectorAll('div[role="dialog"] div[contenteditable="true"], article div[contenteditable="true"]');
      for (const el of editables) {
        // Skip the main post contenteditable (if any), look for comment-related ones
        if (el.offsetParent !== null) {
          commentInput = el;
          LSLogger.info(`@${username}: Contenteditable encontrado como alternativa`);
          break;
        }
      }
    }

    if (!commentInput) {
      LSLogger.warn(`@${username}: Campo de comentarios no encontrado — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await LSUtils.sleep(500);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    // Focus and click the input
    LSUtils.simulateClick(commentInput);
    await LSUtils.sleep(800);
    commentInput.focus();
    await LSUtils.sleep(300);

    // Type the comment character by character (human-like, anti-detection)
    LSLogger.info(`@${username}: Escribiendo comentario en ${commentInput.tagName}...`);
    await LSUtils.simulateType(commentInput, comment);
    await LSUtils.sleep(1500);

    // Step 5: Submit comment
    // Look for "Post" / "Publicar" button that appears after typing
    let submitBtn = null;

    // Search broadly for the post/publicar button
    const allBtns = document.querySelectorAll('div[role="dialog"] button, article button, form button, div[role="button"]');
    for (const btn of allBtns) {
      const text = btn.textContent.trim().toLowerCase();
      if ((text === 'post' || text === 'publicar') && btn.offsetParent !== null) {
        submitBtn = btn;
        LSLogger.info(`@${username}: Botón de publicar encontrado: "${btn.textContent.trim()}"`);
        break;
      }
    }

    if (submitBtn) {
      LSUtils.simulateClick(submitBtn);
      await LSUtils.sleep(2500);
      LSLogger.success(`@${username}: Comentario publicado ✓`);
      await LSAntiBlock.recordAction('comment');
      job.successCount++;
    } else {
      // Fallback: try submitting with Enter
      LSLogger.warn(`@${username}: Botón de publicar no encontrado, intentando con Enter...`);
      commentInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await LSUtils.sleep(2000);
      LSLogger.success(`@${username}: Comentario enviado (via Enter) ✓`);
      await LSAntiBlock.recordAction('comment');
      job.successCount++;
    }

    // Close post modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await LSUtils.sleep(500);

    if (progressText) progressText.textContent = `✅ Comentado (${idx}/${total}) — @${username}`;

    // Move to next user
    job.currentIndex++;
    await _delayWithCountdown(job, idx, total);
    await _processNextComment(job);
    return true;
  }

  /**
   * Extract the caption text from the currently open post.
   */
  function _extractPostCaption() {
    // Try multiple strategies to find the caption

    // Strategy 1: Find the first span with dir="auto" inside an article (the poster's caption)
    const article = document.querySelector('div[role="dialog"] article') || document.querySelector('article[role="presentation"]');
    if (article) {
      // The caption is typically the first h1 or the first span[dir="auto"] inside the article's header area
      const h1 = article.querySelector('h1');
      if (h1 && h1.textContent.trim().length > 5) return h1.textContent.trim();

      // Look for spans with actual text content (not just emoji reactions)
      const spans = article.querySelectorAll('span[dir="auto"]');
      for (const span of spans) {
        const text = span.textContent.trim();
        // Skip short text (usernames, timestamps), take the first substantial one
        if (text.length > 10 && !text.match(/^\d+ (likes?|me gusta|comments?|comentarios)/i)) {
          return text;
        }
      }
    }

    // Strategy 2: Broader search
    const allSpans = document.querySelectorAll('article span[dir="auto"], div[role="dialog"] span[dir="auto"]');
    for (const span of allSpans) {
      const text = span.textContent.trim();
      if (text.length > 15) return text;
    }

    return null;
  }

  /**
   * Delay between comment actions with countdown display.
   */
  async function _delayWithCountdown(job, idx, total) {
    const delay = Math.floor(Math.random() * 5000) + 5000; // 5-10s between profiles
    const endTime = Date.now() + delay;
    const progressText = document.querySelector('#ls-comment-progress-text');
    while (Date.now() < endTime) {
      const rem = Math.ceil((endTime - Date.now()) / 1000);
      if (progressText) progressText.textContent = `⏳ Esperando ${rem}s... (${idx}/${total})`;
      await LSUtils.sleep(Math.min(1000, endTime - Date.now()));
    }
  }
  /**
   * Finds the visible "Like" button on screen and clicks it with real coordinates.
   * 
   * CRITICAL: Sends a message to the service worker which executes the click
   * logic in the page's MAIN world via chrome.scripting.executeScript.
   * Content scripts run in an isolated world where dispatchEvent does NOT
   * trigger React's synthetic event system. The service worker bridges this gap.
   * 
   * Returns a Promise that resolves to 'liked', 'already_liked', or 'not_found'.
   */
  async function _findAndClickVisibleLikeButton() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'EXECUTE_LIKE_CLICK' });
      return response?.result || 'not_found';
    } catch (err) {
      LSLogger.error(`Error ejecutando like en main world: ${err.message}`);
      return 'not_found';
    }
  }

  /**
   * Detection-only: checks if a visible "Like" button exists on screen.
   * Does NOT click anything. Returns true/false.
   * This runs in the content script world (DOM access is shared, detection is fine).
   */
  function _isVisibleLikeButtonOnScreen() {
    const allLikeSvgs = document.querySelectorAll('svg[aria-label="Like"], svg[aria-label="Me gusta"]');
    for (const svg of allLikeSvgs) {
      const btn = svg.closest('[role="button"]') || svg.closest('button');
      if (btn) {
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.top >= 0) {
          return true;
        }
      }
    }
    return false;
  }

  // ══════════════════════════════════════
  // Auto-Like Logic
  // ══════════════════════════════════════

  async function _startAutoLikeBatch(root) {
    const ctx = LSContextDetector.getContext();
    if (ctx.type !== LSContextDetector.TYPES.PROFILE) {
      LSLogger.warn('Debes estar en un perfil de Instagram para usar auto-likes');
      return;
    }

    const targetType = root.querySelector('input[name="ls-like-target"]:checked')?.value || 'followers';
    const postsPerUser = parseInt(root.querySelector('#ls-like-posts-per-user')?.value) || 3;
    const maxUsers = parseInt(root.querySelector('#ls-like-max')?.value) || 20;

    const progressContainer = root.querySelector('#ls-like-progress-container');
    const progressFill = root.querySelector('#ls-like-progress-fill');
    const progressText = root.querySelector('#ls-like-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Extrayendo lista de usuarios...';

    const linkSelector = targetType === 'followers'
      ? LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) {
      LSLogger.error(`No se encontró el enlace de ${targetType}`);
      if (progressText) progressText.textContent = `❌ Enlace de ${targetType} no encontrado`;
      return;
    }

    LSUtils.simulateClick(link);
    await LSUtils.sleep(2500);

    const users = await LSScraper.scrapeFollowerList(maxUsers, (current, total) => {
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
      if (progressFill) progressFill.style.width = Math.round((current / Math.max(total, 1)) * 30) + '%';
    });

    if (users.length === 0) {
      LSLogger.warn('No se encontraron usuarios');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    const closeBtn = document.querySelector(LS_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { LSUtils.simulateClick(closeBtn); await LSUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await LSUtils.sleep(500); }

    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);
    LSLogger.info(`${usernames.length} usuarios extraídos. Iniciando likes...`);

    const likeJob = {
      usernames,
      currentIndex: 0,
      postsPerUser,
      successCount: 0,
      skipCount: 0,
    };

    await new Promise(r => chrome.storage.local.set({ LS_like_job: JSON.stringify(likeJob) }, r));
    await _processNextLike(likeJob);
  }

  async function _processNextLike(job) {
    if (job.currentIndex >= job.usernames.length) {
      chrome.storage.local.remove('LS_like_job');
      LSLogger.success(`✅ Likes completados: ${job.successCount} likes, ${job.skipCount} omitidos`);
      const progressText = document.querySelector('#ls-like-progress-text');
      if (progressText) progressText.textContent = `✅ Completado: ${job.successCount} likes, ${job.skipCount} omitidos`;
      return;
    }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    LSLogger.info(`❤️ Likes (${idx}/${total}) — Navegando a @${username}...`);

    const progressText = document.querySelector('#ls-like-progress-text');
    const progressFill = document.querySelector('#ls-like-progress-fill');
    if (progressText) progressText.textContent = `🔗 Navegando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await new Promise(r => chrome.storage.local.set({ LS_like_job: JSON.stringify(job) }, r));
    window.location.href = `https://www.instagram.com/${username}/`;
  }

  async function _resumeAutoLikeJob() {
    const data = await new Promise(r => chrome.storage.local.get('LS_like_job', r));
    if (!data.LS_like_job) return false;

    let job;
    try { job = JSON.parse(data.LS_like_job); } catch (e) { chrome.storage.local.remove('LS_like_job'); return false; }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    LSLogger.info(`♻️ Reanudando likes (${idx}/${total}) — @${username}`);

    setTimeout(() => {
      const actionsTab = document.querySelector('.ls-tab[data-tab="actions"]');
      if (actionsTab) actionsTab.click();
    }, 500);

    const progressContainer = document.querySelector('#ls-like-progress-container');
    const progressFill = document.querySelector('#ls-like-progress-fill');
    const progressText = document.querySelector('#ls-like-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = `❤️ Procesando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await LSUtils.sleep(4000);

    // Find posts
    const postLinks = document.querySelectorAll(LS_CONSTANTS.SELECTORS.POST.GRID_ITEMS);
    if (!postLinks || postLinks.length === 0) {
      LSLogger.warn(`@${username}: No tiene publicaciones — omitido`);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextLike(job);
      return true;
    }

    // Click first post to open modal
    LSUtils.simulateClick(postLinks[0]);
    await LSUtils.sleep(3000);

    let likesGiven = 0;
    for (let p = 0; p < job.postsPerUser; p++) {
      const likeResult = await _findAndClickVisibleLikeButton();

      if (likeResult === 'already_liked') {
        LSLogger.info(`@${username}: Post ${p + 1} ya tiene like — saltando`);
      } else if (likeResult === 'liked') {
        await LSUtils.sleep(1500);
        LSLogger.success(`@${username}: ❤️ Like #${p + 1}`);
        likesGiven++;
        await LSAntiBlock.recordAction('like');
      } else {
        LSLogger.warn(`@${username}: Botón de like no encontrado en post ${p + 1}`);
      }

      // Navigate to next post if needed
      if (p < job.postsPerUser - 1) {
        LSLogger.info(`@${username}: Flecha Derecha -> Siguiente post`);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));
        await LSUtils.sleep(200);
        document.dispatchEvent(new KeyboardEvent('keyup',   { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));
        
        await LSUtils.sleep(3000); // Darle tiempo al modal de cargar la siguiente imagen
      }
    }

    // Close post modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await LSUtils.sleep(500);

    job.successCount += likesGiven;
    if (likesGiven === 0) job.skipCount++;
    if (progressText) progressText.textContent = `✅ ${likesGiven} likes en @${username} (${idx}/${total})`;

    job.currentIndex++;
    await _delayWithCountdown(job, idx, total);
    await _processNextLike(job);
    return true;
  }

  // ══════════════════════════════════════
  // Story Interaction Logic
  // ══════════════════════════════════════

  async function _startStoryInteraction(root) {
    const maxStories = parseInt(root.querySelector('#ls-story-max')?.value) || 10;

    const progressContainer = root.querySelector('#ls-story-progress-container');
    const progressFill = root.querySelector('#ls-story-progress-fill');
    const progressText = root.querySelector('#ls-story-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Navegando al inicio...';

    // Navigate to home if not already there
    if (!window.location.pathname.match(/^\/$/)) {
      LSLogger.info('📖 Navegando al inicio de Instagram...');
      window.location.href = 'https://www.instagram.com/';
      // Save story job to resume after navigation
      await new Promise(r => chrome.storage.local.set({
        LS_story_job: JSON.stringify({ maxStories, currentIndex: 0, likeCount: 0 })
      }, r));
      return;
    }

    await _executeStoryInteraction(maxStories, progressFill, progressText);
  }

  async function _executeStoryInteraction(maxStories, progressFill, progressText) {
    await LSUtils.sleep(3000);

    // Find story circles at the top of the feed to OPEN stories first
    LSLogger.info(`📖 Buscando historias en el Feed...`);
    const storyButtons = document.querySelectorAll('div[role="button"]:has(canvas), header li button, div[role="list"] button, div[role="listbox"] button');
    
    if (!storyButtons || storyButtons.length === 0) {
      const storyItems = document.querySelectorAll('ul li canvas, div[role="menu"] canvas');
      if (!storyItems || storyItems.length === 0) {
        LSLogger.warn('No se encontraron historias en el feed');
        if (progressText) progressText.textContent = '❌ No se encontraron historias';
        return;
      }
      const firstStory = storyItems[0]?.closest('button') || storyItems[0]?.closest('div[role="button"]') || storyItems[0]?.closest('li');
      if (firstStory) {
        firstStory.click();
        await LSUtils.sleep(3000);
      }
    } else {
      storyButtons[0].click();
      await LSUtils.sleep(3000);
    }

    // Now we're in the story viewer
    // We use a MutationObserver with human timings instead of a strict for-loop
    LSLogger.info(`📖 Iniciando observador de historias (Max: ${maxStories})`);

    // Safety fallback flag
    let stopObserver = false;

    await new Promise((resolve) => {
      let storiesProcessed = 0;
      let isActing = false;

      const observer = new MutationObserver(async () => {
        if (isActing || storiesProcessed >= maxStories || stopObserver) return;

        // Check if a like SVG is visible on screen (detection only, no click)
        if (_isVisibleLikeButtonOnScreen()) {
          isActing = true;

          try {
            // 1. Human delay logic: Watch the story for 3 to 8 seconds randomly
            const delay = Math.floor(Math.random() * 5000) + 3000;
            LSLogger.info(`📖 Viendo historia por ${Math.round(delay / 1000)}s...`);
            await LSUtils.sleep(delay);

            // 2. Simulating Human Decision: Usually like it, sometimes skip it.
            const shouldLike = Math.random() > 0.2; // 80% chance to like
            if (shouldLike) {
              const likeResult = await _findAndClickVisibleLikeButton();
              if (likeResult === 'liked') {
                LSLogger.info(`📖 ❤️ Like enviado a historia`);
                await LSUtils.sleep(1000);
                await LSAntiBlock.recordAction('story_like');
              } else {
                LSLogger.warn(`📖 Like button desapareció antes de hacer click`);
              }
            } else {
              LSLogger.info(`📖 Decisión: No darle like (simulando humano).`);
            }

            storiesProcessed++;
            if (progressText) progressText.textContent = `📖 Historia ${storiesProcessed}/${maxStories}`;
            if (progressFill) progressFill.style.width = Math.round((storiesProcessed / maxStories) * 100) + '%';

            if (storiesProcessed >= maxStories) {
              stopObserver = true;
              observer.disconnect();
              resolve();
              return;
            }

            // 3. Move to the next story natively avoiding dirty clicks
            LSLogger.info(`📖 Pasando a la siguiente historia...`);
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));
            document.dispatchEvent(new KeyboardEvent('keyup',   { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));

          } catch (error) {
            LSLogger.error(`Error procesando historia: ${error}`);
          } finally {
            // Buffer to allow DOM to clean up and avoid firing on same story
            await LSUtils.sleep(1500);
            isActing = false;
          }
        }
      });

      // Observe body for changes
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });

      // Killswitch to avoid infinite waits
      setTimeout(() => {
        if (!stopObserver) {
           LSLogger.warn('⏳ Tiempo límite esperando historias excedido.');
           stopObserver = true;
           observer.disconnect();
           resolve();
        }
      }, 180000); // 3 minutes timeout

    });

    LSLogger.success('✅ Interacción de historias completada.');
    if (progressText) progressText.textContent = '✅ Historias completadas';
    chrome.storage.local.remove('LS_story_job');
  }

  // ══════════════════════════════════════
  // Close Friends Logic — [DISABLED]
  // ══════════════════════════════════════
  /*
  async function _startCloseFriendsBatch(root) {
    const ctx = LSContextDetector.getContext();
    if (ctx.type !== LSContextDetector.TYPES.PROFILE) {
      LSLogger.warn('Debes estar en un perfil de Instagram para usar Close Friends');
      return;
    }

    const maxUsers = parseInt(root.querySelector('#ls-cf-max')?.value) || 30;

    const progressContainer = root.querySelector('#ls-cf-progress-container');
    const progressFill = root.querySelector('#ls-cf-progress-fill');
    const progressText = root.querySelector('#ls-cf-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Extrayendo lista de seguidores...';

    const link = document.querySelector(LS_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK);
    if (!link) {
      LSLogger.error('No se encontró el enlace de followers');
      if (progressText) progressText.textContent = '❌ Enlace de followers no encontrado';
      return;
    }

    LSUtils.simulateClick(link);
    await LSUtils.sleep(2500);

    const users = await LSScraper.scrapeFollowerList(maxUsers, (current, total) => {
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
      if (progressFill) progressFill.style.width = Math.round((current / Math.max(total, 1)) * 30) + '%';
    });

    if (users.length === 0) {
      LSLogger.warn('No se encontraron usuarios');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    const closeBtn = document.querySelector(LS_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { LSUtils.simulateClick(closeBtn); await LSUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await LSUtils.sleep(500); }

    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);
    LSLogger.info(`${usernames.length} followers extraídos. Iniciando Close Friends...`);

    const cfJob = {
      usernames,
      currentIndex: 0,
      addedCount: 0,
      alreadyCount: 0,
      skipCount: 0,
    };

    await new Promise(r => chrome.storage.local.set({ LS_cf_job: JSON.stringify(cfJob) }, r));
    await _processNextCloseFriend(cfJob);
  }

  async function _processNextCloseFriend(job) {
    if (job.currentIndex >= job.usernames.length) {
      chrome.storage.local.remove('LS_cf_job');
      LSLogger.success(`✅ Close Friends completado: ${job.addedCount} agregados, ${job.alreadyCount} ya estaban, ${job.skipCount} omitidos`);
      const progressText = document.querySelector('#ls-cf-progress-text');
      if (progressText) progressText.textContent = `✅ Completado: ${job.addedCount} agregados, ${job.alreadyCount} ya estaban`;
      return;
    }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    LSLogger.info(`⭐ Close Friends (${idx}/${total}) — Navegando a @${username}...`);

    const progressText = document.querySelector('#ls-cf-progress-text');
    const progressFill = document.querySelector('#ls-cf-progress-fill');
    if (progressText) progressText.textContent = `🔗 Navegando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await new Promise(r => chrome.storage.local.set({ LS_cf_job: JSON.stringify(job) }, r));
    window.location.href = `https://www.instagram.com/${username}/`;
  }

  async function _resumeCloseFriendsJob() {
    const data = await new Promise(r => chrome.storage.local.get('LS_cf_job', r));
    if (!data.LS_cf_job) return false;

    let job;
    try { job = JSON.parse(data.LS_cf_job); } catch (e) { chrome.storage.local.remove('LS_cf_job'); return false; }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    LSLogger.info(`♻️ Reanudando Close Friends (${idx}/${total}) — @${username}`);

    setTimeout(() => {
      const actionsTab = document.querySelector('.ls-tab[data-tab="actions"]');
      if (actionsTab) actionsTab.click();
    }, 500);

    const progressContainer = document.querySelector('#ls-cf-progress-container');
    const progressFill = document.querySelector('#ls-cf-progress-fill');
    const progressText = document.querySelector('#ls-cf-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = `⭐ Procesando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await LSUtils.sleep(4000);

    let optionsBtn = null;
    const optSelectors = [
      'header section button:has(svg[aria-label*="Opciones"])',
      'header section button:has(svg[aria-label*="Options"])',
      'header section button:has(svg[aria-label*="Más"])',
      'header section button:has(svg[aria-label*="More"])',
    ];

    for (const sel of optSelectors) {
      optionsBtn = document.querySelector(sel);
      if (optionsBtn) break;
    }

    if (!optionsBtn) {
      const headerBtns = document.querySelectorAll('header section button, header button');
      for (const btn of headerBtns) {
        const svg = btn.querySelector('svg');
        if (svg) {
          const label = svg.getAttribute('aria-label')?.toLowerCase() || '';
          if (label.includes('opcion') || label.includes('option') || label.includes('más') || label.includes('more')) {
            optionsBtn = btn;
            break;
          }
        }
      }
    }

    if (!optionsBtn) {
      LSLogger.warn(`@${username}: Botón de opciones no encontrado — omitido`);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextCloseFriend(job);
      return true;
    }

    LSUtils.simulateClick(optionsBtn);
    await LSUtils.sleep(2000);

    const menuItems = document.querySelectorAll('div[role="dialog"] button, div[role="menu"] button, div[role="dialog"] div[role="button"]');
    let addBtn = null;
    let alreadyAdded = false;

    for (const item of menuItems) {
      const text = item.textContent.trim().toLowerCase();
      if (text.includes('agregar a mejores amigos') || text.includes('add to close friends') || text.includes('agregar a lista de mejores amigos')) {
        addBtn = item;
        break;
      }
      if (text.includes('eliminar de mejores amigos') || text.includes('remove from close friends')) {
        alreadyAdded = true;
        break;
      }
    }

    if (alreadyAdded) {
      LSLogger.info(`@${username}: Ya es close friend ✓ — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await LSUtils.sleep(500);
      job.alreadyCount++;
    } else if (addBtn) {
      LSUtils.simulateClick(addBtn);
      await LSUtils.sleep(2000);
      LSLogger.success(`@${username}: Agregado a Close Friends ⭐`);
      await LSAntiBlock.recordAction('close_friend');
      job.addedCount++;
    } else {
      LSLogger.warn(`@${username}: Opción de Close Friends no encontrada en menú — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await LSUtils.sleep(500);
      job.skipCount++;
    }

    if (progressText) progressText.textContent = `✅ Procesado @${username} (${idx}/${total})`;

    job.currentIndex++;
    await _delayWithCountdown(job, idx, total);
    await _processNextCloseFriend(job);
    return true;
  }
  */

  // ── Daily Stats ──
  async function _refreshDailyStats() {
    const stats = await LSStorage.getDailyStats();
    const settings = await LSStorage.getSettings();
    const el = (id) => document.querySelector(`#${id}`);
    const actionsEl = el('ls-stat-daily-actions'); if (actionsEl) actionsEl.textContent = `${stats.actionsCount}/${settings.actionsPerDay}`;
    const dmsEl = el('ls-stat-daily-dms'); if (dmsEl) dmsEl.textContent = `${stats.dmsCount}/${settings.dmsPerDay}`;
    const profilesEl = el('ls-stat-daily-profiles'); if (profilesEl) profilesEl.textContent = stats.profilesScraped;
    try { chrome.runtime.sendMessage({ type: 'UPDATE_BADGE', count: stats.actionsCount }); } catch (e) { /* ignore */ }
    _updateSafetyMeter();
  }

  // ── Message Handler ──
  function _handleMessage(message, sendResponse) {
    switch (message.type) {
      case 'GET_STATUS':
        sendResponse({ context: LSContextDetector.getContext(), rpa: LSRPAEngine.getStatus() });
        break;
      case 'TOGGLE_PANEL':
        const panel = document.querySelector('#ls-panel');
        const fab = document.querySelector('#ls-fab');
        if (panel && fab) {
          const isVisible = panel.style.display !== 'none';
          panel.style.display = isVisible ? 'none' : 'flex';
          fab.style.display = isVisible ? 'flex' : 'none';
        }
        sendResponse({ ok: true });
        break;
      default:
        sendResponse({ error: 'Unknown message type' });
    }
  }

  // ── Drag Logic ──
  function _makeDraggable(panel) {
    if (!panel) return;
    const header = panel.querySelector('#ls-panel-header');
    if (!header) return;
    let isDragging = false;
    let startX, startY, startLeft, startTop;
    header.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      isDragging = true;
      const rect = panel.getBoundingClientRect();
      startX = e.clientX; startY = e.clientY; startLeft = rect.left; startTop = rect.top;
      panel.style.transition = 'none';
      e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      panel.style.left = (startLeft + e.clientX - startX) + 'px';
      panel.style.top = (startTop + e.clientY - startY) + 'px';
      panel.style.right = 'auto'; panel.style.bottom = 'auto';
    });
    document.addEventListener('mouseup', () => { if (isDragging) { isDragging = false; panel.style.transition = ''; } });
  }

})();




