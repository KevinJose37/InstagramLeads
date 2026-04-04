/**
 * LeadsGram — Main Content Script
 * 
 * Entry point injected into Instagram pages.
 * Initializes all modules and injects the floating panel UI.
 */

(async () => {
  'use strict';

  // Prevent double initialization
  if (window.__INSTALEADS_INITIALIZED) return;
  window.__INSTALEADS_INITIALIZED = true;

  ILLogger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  ILLogger.info(`${IL_CONSTANTS.META.NAME} v${IL_CONSTANTS.META.VERSION}`);
  ILLogger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // ── Inject Google Fonts ──
  const fontLink = document.createElement('link');
  fontLink.rel = 'stylesheet';
  fontLink.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
  document.head.appendChild(fontLink);

  // ── Start Context Monitoring ──
  ILContextDetector.startMonitoring();

  // ── Initialize Anti-Block ──
  ILAntiBlock.startSession();

  // ── Build & Inject Panel UI ──
  const panel = _buildPanel();
  document.body.appendChild(panel);

  ILLogger.success('Panel flotante inyectado correctamente');

  // ── Setup Message Listeners ──
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    _handleMessage(message, sendResponse);
    return true;
  });

  // ── Context Change Handler ──
  ILContextDetector.onChange((newCtx, oldCtx) => {
    _updatePanelContext(newCtx);
  });

  _updatePanelContext(ILContextDetector.getContext());

  // ── RPA State Change Handler ──
  ILRPAEngine.onStateChange((payload) => {
    _updatePanelState(payload);
  });

  // ── Anti-Block Event Handler ──
  ILAntiBlock.onEvent((event, data) => {
    _handleAntiBlockEvent(event, data);
  });

  // ── Logger listener for panel logs ──
  ILLogger.onLog((entry) => {
    if (entry.type === 'clear') {
      _clearPanelLogs();
    } else {
      _appendPanelLog(entry);
    }
  });

  // ── Check for pending tasks from previous page navigation ──
  const pendingTasks = await ILRPAEngine.loadPendingTasks();
  if (pendingTasks.length > 0) {
    ILLogger.info(`♻️ Reanudando ${pendingTasks.length} tareas pendientes...`);
    _showRPAControls();
    // Wait for page to fully load before resuming
    await new Promise(resolve => setTimeout(resolve, 5000));
    ILRPAEngine.addTasks(pendingTasks);
    ILRPAEngine.start();
  }

  // ── Check for pending jobs (separate from RPA tasks) ──
  const hasCommentJob = await _resumeCommentJob();
  if (hasCommentJob) ILLogger.info('♻️ Trabajo de comentarios reanudado tras navegación');

  const hasLikeJob = await _resumeAutoLikeJob();
  if (hasLikeJob) ILLogger.info('♻️ Trabajo de likes reanudado tras navegación');

  // [DISABLED] Close Friends feature temporarily disabled
  // const hasCFJob = await _resumeCloseFriendsJob();
  // if (hasCFJob) ILLogger.info('♻️ Trabajo de close friends reanudado tras navegación');

  // Story jobs resume differently — they execute on the home page
  const storyData = await new Promise(r => chrome.storage.local.get('il_story_job', r));
  if (storyData.il_story_job) {
    try {
      const storyJob = JSON.parse(storyData.il_story_job);
      if (window.location.pathname === '/') {
        ILLogger.info('♻️ Reanudando interacción con historias...');
        const pf = document.querySelector('#il-story-progress-fill');
        const pt = document.querySelector('#il-story-progress-text');
        const pc = document.querySelector('#il-story-progress-container');
        if (pc) pc.style.display = 'block';
        setTimeout(() => { const t = document.querySelector('.il-tab[data-tab="actions"]'); if (t) t.click(); }, 500);
        await _executeStoryInteraction(storyJob.maxStories, pf, pt);
      }
    } catch (e) { chrome.storage.local.remove('il_story_job'); }
  }

  ILLogger.success('LeadsGram inicializado correctamente 🚀');

  // ══════════════════════════════════════
  // Panel Builder
  // ══════════════════════════════════════

  function _buildPanel() {
    const container = document.createElement('div');
    container.id = 'il-panel-root';
    container.innerHTML = _getPanelHTML();
    _attachPanelEvents(container);
    _makeDraggable(container.querySelector('#il-panel'));
    return container;
  }

  const IL_API_URL = 'http://217.216.85.110:4000';

  function _getPanelHTML() {
    return `
    <div id="il-panel" class="il-panel">

      <!-- ═══ LOGIN SCREEN ═══ -->
      <div id="il-login-screen" class="il-login-screen">
        <div class="il-login-logo">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="url(#lg-grad)" stroke-width="1.5"><defs><linearGradient id="lg-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#6366F1"/><stop offset="100%" stop-color="#06B6D4"/></linearGradient></defs><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          <span class="il-login-brand">LeadsGram</span>
        </div>
        <p class="il-login-subtitle">Inicia sesión para usar la extensión</p>
        <div class="il-login-form">
          <div class="il-form-group">
            <label class="il-label">Email</label>
            <input type="email" id="il-login-email" class="il-input" placeholder="tu@email.com" autocomplete="email" />
          </div>
          <div class="il-form-group">
            <label class="il-label">Contraseña</label>
            <input type="password" id="il-login-password" class="il-input" placeholder="••••••••" autocomplete="current-password" />
          </div>
          <div id="il-login-error" class="il-login-error" style="display:none;"></div>
          <button id="il-btn-login" class="il-btn il-btn-primary il-btn-full">Iniciar Sesión</button>
        </div>
        <div class="il-login-footer">
          <span class="il-text-tertiary">¿No tienes cuenta? <a href="https://leadsgram.com" target="_blank" class="il-login-link">Adquirir plan</a></span>
        </div>
      </div>

      <!-- ═══ MAIN PANEL (hidden until auth) ═══ -->
      <div id="il-main-panel" style="display:none;">
      <!-- Header -->
      <div id="il-panel-header" class="il-panel-header">
        <div class="il-panel-header-left">
          <div class="il-status-dot" id="il-status-dot"></div>
          <span class="il-panel-title">LeadsGram</span>
        </div>
        <div class="il-panel-header-right">
          <button id="il-btn-settings-toggle" class="il-header-btn il-header-btn-settings" title="Configuración">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button id="il-btn-minimize" class="il-header-btn" title="Minimizar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/></svg>
          </button>
          <button id="il-btn-close" class="il-header-btn" title="Cerrar panel">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </div>

      <!-- Context Bar -->
      <div id="il-context-bar" class="il-context-bar">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        <span id="il-context-text">Detectando contexto...</span>
      </div>

      <!-- Navigation Pills -->
      <div class="il-nav">
        <button class="il-nav-pill active" data-tab="dashboard">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          Panel
        </button>
        <button class="il-nav-pill" data-tab="campaigns">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          Campañas
        </button>
        <button class="il-nav-pill" data-tab="logs">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22,12 18,12 15,21 9,3 6,12 2,12"/></svg>
          Actividad
        </button>
        <!-- Hidden compatibility tabs for resume functions -->
        <button class="il-tab" data-tab="actions" style="display:none !important;"></button>
        <button class="il-tab" data-tab="messaging" style="display:none !important;"></button>
      </div>

      <!-- Tab Content -->
      <div class="il-tab-content">

        <!-- ═══ Dashboard ═══ -->
        <div id="il-tab-dashboard" class="il-tab-pane active">
          <!-- Profile Card — Inline single row -->
          <div id="il-profile-card" class="il-profile-inline" style="display:none;">
            <img id="il-profile-avatar" class="il-avatar-sm" src="" alt="Avatar"/>
            <div class="il-profile-inline-info">
              <span id="il-profile-name" class="il-profile-inline-name">—</span>
              <span id="il-verified-badge" class="il-badge-verified" style="display:none">✓</span>
            </div>
            <div class="il-profile-inline-stats">
              <span><strong id="il-stat-followers">—</strong> Followers</span>
              <span class="il-profile-inline-sep">|</span>
              <span><strong id="il-stat-following">—</strong> Following</span>
            </div>
            <!-- Hidden elements for backward compat -->
            <span id="il-profile-fullname" style="display:none;"></span>
            <span id="il-stat-posts" style="display:none;"></span>
            <div id="il-profile-bio" style="display:none;"></div>
          </div>

          <!-- Tools — Horizontal full-width cards (Option B) -->
          <div class="il-section">
            <div class="il-tools-list">
              <button class="il-tool-row" data-campaign="messaging">
                <span class="il-tool-row-icon il-icon-indigo">📨</span>
                <div class="il-tool-row-info">
                  <span class="il-tool-row-name">Centro de Mensajería</span>
                  <span class="il-tool-row-desc">DMs a Followers/Following</span>
                </div>
                <span class="il-tool-row-arrow">→</span>
              </button>
              <button class="il-tool-row" data-campaign="follow">
                <span class="il-tool-row-icon il-icon-cyan">👥</span>
                <div class="il-tool-row-info">
                  <span class="il-tool-row-name">Seguir / Dejar de seguir</span>
                  <span class="il-tool-row-desc">Gestionar seguimientos</span>
                </div>
                <span class="il-tool-row-arrow">→</span>
              </button>
              <button class="il-tool-row" data-campaign="comments">
                <span class="il-tool-row-icon il-icon-teal">💬</span>
                <div class="il-tool-row-info">
                  <span class="il-tool-row-name">Comentarios IA</span>
                  <span class="il-tool-row-desc">Comentar posts automáticamente</span>
                </div>
                <span class="il-tool-row-arrow">→</span>
              </button>
              <button class="il-tool-row" data-campaign="likes">
                <span class="il-tool-row-icon il-icon-pink">❤️</span>
                <div class="il-tool-row-info">
                  <span class="il-tool-row-name">Me gusta automático</span>
                  <span class="il-tool-row-desc">Likear posts de perfiles</span>
                </div>
                <span class="il-tool-row-arrow">→</span>
              </button>
              <button class="il-tool-row" data-campaign="stories">
                <span class="il-tool-row-icon il-icon-purple">📖</span>
                <div class="il-tool-row-info">
                  <span class="il-tool-row-name">Interacción Historias</span>
                  <span class="il-tool-row-desc">Like a stories del feed</span>
                </div>
                <span class="il-tool-row-arrow">→</span>
              </button>
            </div>
          </div>

          <!-- RPA Controls (shown when campaign running) -->
          <div id="il-rpa-controls" class="il-section" style="display:none;">
            <div class="il-section-title">⚙️ Motor RPA</div>
            <div class="il-rpa-status">
              <div class="il-progress-bar"><div id="il-progress-fill" class="il-progress-fill" style="width:0%"></div></div>
              <span id="il-rpa-status-text" class="il-text-secondary">Inactivo</span>
            </div>
            <div class="il-rpa-buttons">
              <button id="il-btn-rpa-pause" class="il-btn il-btn-warning" disabled>⏸ Pausar</button>
              <button id="il-btn-rpa-resume" class="il-btn il-btn-success" disabled>▶ Reanudar</button>
              <button id="il-btn-rpa-stop" class="il-btn il-btn-danger" disabled>⏹ Detener</button>
            </div>
          </div>

          <!-- Stats — Compact bottom row -->
          <div class="il-section">
            <div class="il-section-title">ESTADÍSTICAS DEL DÍA</div>
            <div class="il-stats-row">
              <div class="il-stat-mini">
                <span class="il-stat-mini-badge il-badge-primary">⚡</span>
                <div class="il-stat-mini-data"><span id="il-stat-daily-actions" class="il-stat-mini-value">0/150</span><span class="il-stat-mini-label">Acciones</span></div>
              </div>
              <div class="il-stat-mini">
                <span class="il-stat-mini-badge il-badge-accent">✉️</span>
                <div class="il-stat-mini-data"><span id="il-stat-daily-dms" class="il-stat-mini-value">0/30</span><span class="il-stat-mini-label">DMs</span></div>
              </div>
              <div class="il-stat-mini">
                <span class="il-stat-mini-badge il-badge-info">📊</span>
                <div class="il-stat-mini-data"><span id="il-stat-daily-profiles" class="il-stat-mini-value">0</span><span class="il-stat-mini-label">Perfiles</span></div>
              </div>
            </div>
          </div>

          <!-- Hidden safety elements for backward compat -->
          <div id="il-safety-label" style="display:none;">Excelente</div>
          <div id="il-safety-fill" style="display:none;"></div>
        </div>

        <!-- ═══ Campaigns ═══ -->
        <div id="il-tab-campaigns" class="il-tab-pane">
          <!-- Campaign Selector -->
          <div id="il-campaign-selector" class="il-campaign-selector">
            <button class="il-campaign-card" data-campaign="messaging">
              <span class="il-campaign-card-icon">📨</span>
              <div class="il-campaign-card-info"><span class="il-campaign-card-name">Envío de DMs</span><span class="il-campaign-card-desc">Mensajes masivos personalizados con IA</span></div>
              <span class="il-campaign-card-arrow">→</span>
            </button>
            <button class="il-campaign-card" data-campaign="follow">
              <span class="il-campaign-card-icon">👥</span>
              <div class="il-campaign-card-info"><span class="il-campaign-card-name">Seguir / Dejar de seguir</span><span class="il-campaign-card-desc">Gestionar seguimientos masivos</span></div>
              <span class="il-campaign-card-arrow">→</span>
            </button>
            <button class="il-campaign-card" data-campaign="comments">
              <span class="il-campaign-card-icon">💬</span>
              <div class="il-campaign-card-info"><span class="il-campaign-card-name">Comentarios IA</span><span class="il-campaign-card-desc">Comentar posts automáticamente</span></div>
              <span class="il-campaign-card-arrow">→</span>
            </button>
            <button class="il-campaign-card" data-campaign="likes">
              <span class="il-campaign-card-icon">❤️</span>
              <div class="il-campaign-card-info"><span class="il-campaign-card-name">Me gusta automático</span><span class="il-campaign-card-desc">Likear posts de perfiles</span></div>
              <span class="il-campaign-card-arrow">→</span>
            </button>
            <button class="il-campaign-card" data-campaign="stories">
              <span class="il-campaign-card-icon">📖</span>
              <div class="il-campaign-card-info"><span class="il-campaign-card-name">Interacción con Historias</span><span class="il-campaign-card-desc">Like automático a stories</span></div>
              <span class="il-campaign-card-arrow">→</span>
            </button>
          </div>

          <!-- Wizard: Messaging -->
          <div id="il-wizard-messaging" class="il-wizard" style="display:none;">
            <div class="il-wizard-header">
              <button class="il-wizard-back" data-wizard-close>← Volver</button>
              <span class="il-wizard-title">📨 Envío de DMs</span>
            </div>
            <div class="il-section">
              <div class="il-section-title">📍 Cuenta Actual</div>
              <div class="il-current-account-card">
                <div class="il-current-account-dot"></div>
                <span id="il-msg-account-name">Detectando cuenta...</span>
              </div>
            </div>
            <div class="il-section">
              <div class="il-section-title">🎯 Destinatarios</div>
              <div class="il-target-selector">
                <label class="il-radio-card"><input type="radio" name="il-msg-target" value="followers" checked><div class="il-radio-card-content"><span class="il-radio-card-icon">👥</span><span class="il-radio-card-label">Followers</span></div></label>
                <label class="il-radio-card"><input type="radio" name="il-msg-target" value="following"><div class="il-radio-card-content"><span class="il-radio-card-icon">➡️</span><span class="il-radio-card-label">Following</span></div></label>
              </div>
              <p class="il-text-secondary" style="margin-top:6px;font-size:10px;">La lista se extraerá automáticamente al iniciar el envío.</p>
            </div>
            <div class="il-section">
              <div class="il-section-title">✉️ Configuración del Mensaje</div>
              <div class="il-form-group">
                <label class="il-label">Mensaje base</label>
                <textarea id="il-msg-base" class="il-textarea" rows="4" placeholder="Escribe el mensaje base. Ej: Hola, vi tu perfil y me interesa tu contenido..."></textarea>
              </div>
              <div class="il-form-row">
                <div class="il-form-group"><label class="il-label">Variaciones</label><input type="number" id="il-msg-variations" class="il-input" value="20" min="1" max="100" /></div>
                <div class="il-form-group"><label class="il-label">Tono</label><select id="il-msg-tone" class="il-select"><option value="profesional">Profesional</option><option value="casual">Casual</option><option value="amigable" selected>Amigable</option><option value="directo">Directo</option><option value="entusiasta">Entusiasta</option></select></div>
              </div>
              <div class="il-form-group"><label class="il-label">Reglas adicionales</label><input type="text" id="il-msg-rules" class="il-input" placeholder="Ej: No usar emojis, máximo 2 líneas..." /></div>
            </div>
            <div class="il-section">
              <div class="il-section-title">💼 Contexto de Negocio</div>
              <div class="il-form-group"><label class="il-label">Descripción de tu negocio</label><textarea id="il-set-business-context" class="il-textarea" rows="3" placeholder="Ej: Agencia de marketing digital especializada en redes sociales para pymes..."></textarea></div>
            </div>
            <div class="il-section">
              <div class="il-form-group"><label class="il-label">Máximo de usuarios a contactar</label><input type="number" id="il-msg-max-users" class="il-input" value="50" min="1" max="500" /></div>
              <button id="il-btn-start-messaging" class="il-btn il-btn-primary il-btn-full">🚀 Iniciar Envío Masivo</button>
            </div>
          </div>

          <!-- Wizard: Follow/Unfollow -->
          <div id="il-wizard-follow" class="il-wizard" style="display:none;">
            <div class="il-wizard-header">
              <button class="il-wizard-back" data-wizard-close>← Volver</button>
              <span class="il-wizard-title">👥 Seguir / Dejar de seguir</span>
            </div>
            <div class="il-target-selector">
              <label class="il-radio-card"><input type="radio" name="il-action-type" value="follow" checked><div class="il-radio-card-content"><span class="il-radio-card-icon">➕</span><span class="il-radio-card-label">Seguir</span></div></label>
              <label class="il-radio-card"><input type="radio" name="il-action-type" value="unfollow"><div class="il-radio-card-content"><span class="il-radio-card-icon">➖</span><span class="il-radio-card-label">Dejar de seguir</span></div></label>
            </div>
            <p class="il-text-secondary" style="margin-top:6px;font-size:10px;">Se extraerá la lista automáticamente al iniciar la acción.</p>
            <div class="il-form-group" style="margin-top:var(--il-space-md);"><label class="il-label">Máximo de acciones</label><input type="number" id="il-action-max" class="il-input" value="30" min="1" max="200" /></div>
            <button id="il-btn-start-follow-action" class="il-btn il-btn-primary il-btn-full">🚀 Iniciar Acción</button>
          </div>

          <!-- Wizard: Comments -->
          <div id="il-wizard-comments" class="il-wizard" style="display:none;" >
            <div class="il-wizard-header">
              <button class="il-wizard-back" data-wizard-close>← Volver</button>
              <span class="il-wizard-title">💬 Comentarios IA</span>
            </div>
            <p class="il-text-secondary" style="font-size:10px;margin-bottom:8px;">Navega a los perfiles de tus followers/following, lee su última publicación y comenta automáticamente con IA.</p>
            <div class="il-target-selector">
              <label class="il-radio-card"><input type="radio" name="il-comment-target" value="followers" checked><div class="il-radio-card-content"><span class="il-radio-card-icon">👥</span><span class="il-radio-card-label">Followers</span></div></label>
              <label class="il-radio-card"><input type="radio" name="il-comment-target" value="following"><div class="il-radio-card-content"><span class="il-radio-card-icon">➡️</span><span class="il-radio-card-label">Following</span></div></label>
            </div>
            <div class="il-form-row" style="margin-top:var(--il-space-md);">
              <div class="il-form-group"><label class="il-label">Tono</label><select id="il-comment-tone" class="il-select"><option value="profesional">Profesional</option><option value="casual">Casual</option><option value="amigable" selected>Amigable</option><option value="directo">Directo</option><option value="entusiasta">Entusiasta</option></select></div>
              <div class="il-form-group"><label class="il-label">Máximo usuarios</label><input type="number" id="il-comment-max" class="il-input" value="20" min="1" max="200" /></div>
            </div>
            <div class="il-form-group"><label class="il-label">Reglas adicionales</label><input type="text" id="il-comment-rules" class="il-input" placeholder="Ej: No usar emojis, máximo 10 palabras..." /></div>
            <button id="il-btn-start-comments" class="il-btn il-btn-primary il-btn-full">💬 Iniciar Comentarios</button>
          </div>

          <!-- Wizard: Likes -->
          <div id="il-wizard-likes" class="il-wizard" style="display:none;">
            <div class="il-wizard-header">
              <button class="il-wizard-back" data-wizard-close>← Volver</button>
              <span class="il-wizard-title">❤️ Me gusta automático</span>
            </div>
            <p class="il-text-secondary" style="font-size:10px;margin-bottom:8px;">Navega a perfiles de tus followers/following y da like a sus publicaciones.</p>
            <div class="il-target-selector">
              <label class="il-radio-card"><input type="radio" name="il-like-target" value="followers" checked><div class="il-radio-card-content"><span class="il-radio-card-icon">👥</span><span class="il-radio-card-label">Followers</span></div></label>
              <label class="il-radio-card"><input type="radio" name="il-like-target" value="following"><div class="il-radio-card-content"><span class="il-radio-card-icon">➡️</span><span class="il-radio-card-label">Following</span></div></label>
            </div>
            <div class="il-form-row" style="margin-top:var(--il-space-md);">
              <div class="il-form-group"><label class="il-label">Posts por perfil</label><input type="number" id="il-like-posts-per-user" class="il-input" value="3" min="1" max="10" /></div>
              <div class="il-form-group"><label class="il-label">Máximo usuarios</label><input type="number" id="il-like-max" class="il-input" value="20" min="1" max="200" /></div>
            </div>
            <button id="il-btn-start-likes" class="il-btn il-btn-primary il-btn-full">❤️ Iniciar Likes</button>
          </div>

          <!-- Wizard: Stories -->
          <div id="il-wizard-stories" class="il-wizard" style="display:none;">
            <div class="il-wizard-header">
              <button class="il-wizard-back" data-wizard-close>← Volver</button>
              <span class="il-wizard-title">📖 Interacción con Historias</span>
            </div>
            <p class="il-text-secondary" style="font-size:10px;margin-bottom:8px;">Va al inicio de Instagram, abre historias y les da like automáticamente.</p>
            <div class="il-form-group"><label class="il-label">Máximo de historias</label><input type="number" id="il-story-max" class="il-input" value="10" min="1" max="50" /></div>
            <button id="il-btn-start-stories" class="il-btn il-btn-primary il-btn-full">📖 Iniciar Historias</button>
          </div>

          <!-- Progress section (always at campaigns root, visible when active) -->
          <div class="il-campaign-progress">
            <div id="il-msg-progress-container" class="il-progress-container" style="display:none;">
              <div class="il-progress-bar"><div id="il-msg-progress-fill" class="il-progress-fill" style="width:0%"></div></div>
              <span id="il-msg-progress-text" class="il-text-secondary">0 / 0</span>
            </div>
            <div id="il-action-progress-container" class="il-progress-container" style="display:none;">
              <div class="il-progress-bar"><div id="il-action-progress-fill" class="il-progress-fill" style="width:0%"></div></div>
              <span id="il-action-progress-text" class="il-text-secondary">0 / 0</span>
            </div>
            <div id="il-comment-progress-container" class="il-progress-container" style="display:none;">
              <div class="il-progress-bar"><div id="il-comment-progress-fill" class="il-progress-fill" style="width:0%"></div></div>
              <span id="il-comment-progress-text" class="il-text-secondary">0 / 0</span>
            </div>
            <div id="il-like-progress-container" class="il-progress-container" style="display:none;">
              <div class="il-progress-bar"><div id="il-like-progress-fill" class="il-progress-fill" style="width:0%"></div></div>
              <span id="il-like-progress-text" class="il-text-secondary">0 / 0</span>
            </div>
            <div id="il-story-progress-container" class="il-progress-container" style="display:none;">
              <div class="il-progress-bar"><div id="il-story-progress-fill" class="il-progress-fill" style="width:0%"></div></div>
              <span id="il-story-progress-text" class="il-text-secondary">0 / 0</span>
            </div>
          </div>
        </div>

        <!-- ═══ Activity (Logs) ═══ -->
        <div id="il-tab-logs" class="il-tab-pane">
          <div class="il-logs-header">
            <div class="il-logs-filters">
              <button class="il-log-filter active" data-level="all">Todo</button>
              <button class="il-log-filter" data-level="info">Info</button>
              <button class="il-log-filter" data-level="success">OK</button>
              <button class="il-log-filter" data-level="warn">Warn</button>
              <button class="il-log-filter" data-level="error">Error</button>
            </div>
            <button id="il-btn-clear-logs" class="il-btn il-btn-ghost il-btn-sm">Limpiar</button>
          </div>
          <div id="il-logs-container" class="il-logs-container"></div>
        </div>

      </div>

      <!-- Settings Overlay -->
      <div id="il-settings-overlay" class="il-settings-overlay" style="display:none;">
        <div class="il-settings-header">
          <button id="il-btn-settings-close" class="il-wizard-back" title="Volver">
            ← Volver
          </button>
          <span class="il-settings-title">⚙️ Configuración</span>
        </div>
        <div class="il-settings-content">

          <div class="il-section">
            <div class="il-section-title">🚦 Límites Diarios <span class="il-badge-pro">🔒 Plan Pro</span></div>
            <div class="il-form-group"><label class="il-label">Acciones por día</label><input type="number" id="il-set-actions-day" class="il-input il-input-locked" disabled /></div>
            <div class="il-form-group"><label class="il-label">Acciones por hora</label><input type="number" id="il-set-actions-hour" class="il-input il-input-locked" disabled /></div>
            <div class="il-form-group"><label class="il-label">DMs por día</label><input type="number" id="il-set-dms-day" class="il-input il-input-locked" disabled /></div>
          </div>

          <div class="il-section">
            <div class="il-section-title">🎨 Apariencia</div>
            <div class="il-form-group"><label class="il-label">Tema</label><select id="il-set-theme" class="il-input"><option value="dark">Modo Oscuro</option><option value="light">Modo Claro</option></select></div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="il-panel-footer">
        <span class="il-text-tertiary">LeadsGram · <span id="il-plan-label">Plan: —</span> · v${IL_CONSTANTS.META.VERSION}</span>
      </div>

      </div><!-- /il-main-panel -->
    </div>

    <!-- Minimized FAB -->
    <button id="il-fab" class="il-fab" style="display:none;" title="Abrir LeadsGram">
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
      const data = await new Promise(r => chrome.storage.local.get(['il_token', 'il_plan', 'il_user'], r));
      if (data.il_token && data.il_plan) {
        _showMainPanel(data.il_plan, data.il_user);
        _verifyLicense(data.il_token);
      }
    }

    async function _doLogin(email, password) {
      const errorEl = root.querySelector('#il-login-error');
      const btn = root.querySelector('#il-btn-login');
      errorEl.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Verificando...';

      try {
        const res = await _apiFetch(`${IL_API_URL}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });

        if (!res.ok) {
          throw new Error(res.body?.error || 'Error de autenticación');
        }

        const data = res.body;

        await new Promise(r => chrome.storage.local.set({
          il_token: data.token,
          il_plan: data.plan,
          il_user: data.user,
          il_subscription: data.subscription,
        }, r));

        const settings = await ILStorage.getSettings();
        settings.actionsPerDay = data.plan.maxActionsDay;
        settings.actionsPerHour = data.plan.maxActionsHour;
        settings.dmsPerDay = data.plan.maxDmsDay;
        await ILStorage.setSettings(settings);

        _showMainPanel(data.plan, data.user);
        ILLogger.success(`Sesión iniciada — Plan ${data.plan.name}`);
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
        const res = await _apiFetch(`${IL_API_URL}/api/license/verify`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (res.ok) {
          if (!res.body?.valid) {
            await _doLogout();
            ILLogger.error('Licencia expirada — inicia sesión de nuevo');
          } else if (res.body.usage) {
            // Sincronizar estadísticas desde el servidor
            const stats = await ILStorage.getDailyStats();
            stats.actionsCount = res.body.usage.actionsCount;
            stats.dmsCount = res.body.usage.dmsCount;
            await chrome.storage.local.set({ il_daily_stats: stats });
            _refreshDailyStats();
          }
        }
      } catch (e) {
        // API offline — fallback a local
      }
    }

    function _showMainPanel(plan, user) {
      const login = root.querySelector('#il-login-screen');
      const main = root.querySelector('#il-main-panel');
      if (login) login.style.display = 'none';
      if (main) main.style.display = '';

      // Update plan label
      const planLabel = root.querySelector('#il-plan-label');
      if (planLabel && plan) planLabel.textContent = `Plan: ${plan.name}`;

      // Update limit fields (read-only display)
      const actDay = root.querySelector('#il-set-actions-day');
      const actHour = root.querySelector('#il-set-actions-hour');
      const dmsDay = root.querySelector('#il-set-dms-day');
      if (actDay && plan) actDay.value = plan.maxActionsDay;
      if (actHour && plan) actHour.value = plan.maxActionsHour;
      if (dmsDay && plan) dmsDay.value = plan.maxDmsDay;

      // Ensure profile card respects current context (only show on profile pages)
      const profileCard = root.querySelector('#il-profile-card');
      const ctx = ILContextDetector.getContext();
      if (profileCard) {
        profileCard.style.display = (ctx && ctx.type === ILContextDetector.TYPES.PROFILE) ? 'flex' : 'none';
      }

      _refreshDailyStats();
    }

    async function _doLogout() {
      await new Promise(r => chrome.storage.local.remove(['il_token', 'il_plan', 'il_user', 'il_subscription'], r));
      const login = root.querySelector('#il-login-screen');
      const main = root.querySelector('#il-main-panel');
      if (login) login.style.display = '';
      if (main) main.style.display = 'none';
    }

    // ── Login button ──
    root.querySelector('#il-btn-login')?.addEventListener('click', () => {
      const email = root.querySelector('#il-login-email')?.value?.trim();
      const password = root.querySelector('#il-login-password')?.value;
      if (email && password) _doLogin(email, password);
    });

    // ── Enter key on password field ──
    root.querySelector('#il-login-password')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') root.querySelector('#il-btn-login')?.click();
    });

    // ── Check stored auth on load ──
    _checkAuth();

    // ── View switching (3 pills + hidden compatibility tabs) ──
    const switchToView = (tabName) => {
      const viewMap = { 'dashboard': 'dashboard', 'campaigns': 'campaigns', 'messaging': 'campaigns', 'actions': 'campaigns', 'logs': 'logs' };
      const targetView = viewMap[tabName] || tabName;

      root.querySelectorAll('.il-nav-pill').forEach(p => p.classList.remove('active'));
      root.querySelectorAll('.il-tab-pane').forEach(p => p.classList.remove('active'));

      const pill = root.querySelector(`.il-nav-pill[data-tab="${targetView}"]`);
      if (pill) pill.classList.add('active');

      const pane = root.querySelector(`#il-tab-${targetView}`);
      if (pane) pane.classList.add('active');

      // Auto-show wizards with active progress when switching to campaigns
      if (targetView === 'campaigns') {
        root.querySelectorAll('.il-wizard').forEach(w => {
          const hasProgress = w.querySelector('[id$="-progress-container"]');
          // Show wizard if it was already open (don't auto-close on tab switch)
        });
      }
    };

    root.querySelectorAll('.il-nav-pill').forEach(pill => {
      pill.addEventListener('click', () => switchToView(pill.dataset.tab));
    });

    // Hidden compatibility tabs (used by resume functions)
    root.querySelectorAll('.il-tab[data-tab]').forEach(tab => {
      tab.addEventListener('click', () => switchToView(tab.dataset.tab));
    });

    // ── Tool Row Cards (Dashboard) → switch to campaigns + open wizard ──
    root.querySelectorAll('.il-tool-row[data-campaign]').forEach(card => {
      card.addEventListener('click', () => {
        switchToView('campaigns');
        const campaign = card.dataset.campaign;
        _openWizard(root, campaign);
      });
    });

    // ── Campaign Cards (Campaigns tab) → open wizard ──
    root.querySelectorAll('.il-campaign-card[data-campaign]').forEach(card => {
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
    root.querySelector('#il-btn-minimize')?.addEventListener('click', () => {
      root.querySelector('#il-panel').style.display = 'none';
      root.querySelector('#il-fab').style.display = 'flex';
    });
    root.querySelector('#il-btn-close')?.addEventListener('click', () => {
      root.querySelector('#il-panel').style.display = 'none';
      root.querySelector('#il-fab').style.display = 'flex';
    });
    root.querySelector('#il-fab')?.addEventListener('click', () => {
      root.querySelector('#il-panel').style.display = 'flex';
      root.querySelector('#il-fab').style.display = 'none';
    });

    // ── Settings Overlay ──
    root.querySelector('#il-btn-settings-toggle')?.addEventListener('click', () => {
      const overlay = root.querySelector('#il-settings-overlay');
      if (overlay) overlay.style.display = 'flex';
    });
    root.querySelector('#il-btn-settings-close')?.addEventListener('click', () => {
      const overlay = root.querySelector('#il-settings-overlay');
      if (overlay) overlay.style.display = 'none';
    });

    // ── RPA Controls ──
    root.querySelector('#il-btn-rpa-pause')?.addEventListener('click', () => ILRPAEngine.pause());
    root.querySelector('#il-btn-rpa-resume')?.addEventListener('click', () => ILRPAEngine.resume());
    root.querySelector('#il-btn-rpa-stop')?.addEventListener('click', () => ILRPAEngine.stop());

    // ── Messaging Tab — Start Batch Send ──
    root.querySelector('#il-btn-start-messaging')?.addEventListener('click', async () => {
      await _startMessagingBatch(root);
    });

    // ── Actions Tab — Start Follow/Unfollow ──
    root.querySelector('#il-btn-start-follow-action')?.addEventListener('click', async () => {
      await _startFollowAction(root);
    });

    // ── Actions Tab — Start Comments ──
    root.querySelector('#il-btn-start-comments')?.addEventListener('click', async () => {
      await _startCommentBatch(root);
    });

    // ── Actions Tab — Start Auto-Likes ──
    root.querySelector('#il-btn-start-likes')?.addEventListener('click', async () => {
      await _startAutoLikeBatch(root);
    });

    // ── Actions Tab — Start Story Interaction ──
    root.querySelector('#il-btn-start-stories')?.addEventListener('click', async () => {
      await _startStoryInteraction(root);
    });

    // ── Theme auto-save ──
    root.querySelector('#il-set-theme')?.addEventListener('change', async (e) => {
      const theme = e.target.value || 'dark';
      const settings = await ILStorage.getSettings();
      settings.theme = theme;
      await ILStorage.setSettings(settings);
      if (theme === 'light') {
        document.querySelector('#il-panel-root')?.classList.add('il-theme-light');
      } else {
        document.querySelector('#il-panel-root')?.classList.remove('il-theme-light');
      }
      ILLogger.success('Tema actualizado');
    });

    // ── Logs Tab ──
    root.querySelectorAll('.il-log-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.il-log-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        _filterLogs(btn.dataset.level);
      });
    });
    root.querySelector('#il-btn-clear-logs')?.addEventListener('click', () => { ILLogger.clear(); });

    // ── Initial data load ──
    _loadSettings();
    _refreshDailyStats();
    _updateMessagingAccount();
    _updateSafetyMeter();
  }

  // ── Wizard helpers ──
  function _openWizard(root, campaignType) {
    const wizardMap = {
      'messaging': 'il-wizard-messaging',
      'follow': 'il-wizard-follow',
      'comments': 'il-wizard-comments',
      'likes': 'il-wizard-likes',
      'stories': 'il-wizard-stories',
    };
    const wizardId = wizardMap[campaignType];
    if (!wizardId) return;

    // Hide campaign selector, show wizard
    const selector = root.querySelector('#il-campaign-selector');
    if (selector) selector.style.display = 'none';

    root.querySelectorAll('.il-wizard').forEach(w => w.style.display = 'none');
    const wizard = root.querySelector(`#${wizardId}`);
    if (wizard) wizard.style.display = 'block';
  }

  function _closeAllWizards(root) {
    root.querySelectorAll('.il-wizard').forEach(w => w.style.display = 'none');
    const selector = root.querySelector('#il-campaign-selector');
    if (selector) selector.style.display = '';
  }

  // ── Safety Meter ──
  async function _updateSafetyMeter() {
    const stats = await ILStorage.getDailyStats();
    const settings = await ILStorage.getSettings();
    const usage = stats.actionsCount / settings.actionsPerDay;
    const safety = Math.max(0, Math.round((1 - usage) * 100));

    const fill = document.querySelector('#il-safety-fill');
    const label = document.querySelector('#il-safety-label');
    if (fill) fill.style.width = safety + '%';
    if (label) {
      if (safety >= 70) { label.textContent = 'Excelente'; label.style.color = ''; }
      else if (safety >= 40) { label.textContent = 'Moderado'; label.style.color = 'var(--il-warning)'; }
      else { label.textContent = 'Precaución'; label.style.color = 'var(--il-error)'; }
    }
    if (fill) {
      if (safety >= 70) fill.style.background = 'linear-gradient(90deg, var(--il-success), var(--il-accent))';
      else if (safety >= 40) fill.style.background = 'linear-gradient(90deg, var(--il-warning), var(--il-accent))';
      else fill.style.background = 'linear-gradient(90deg, var(--il-error), var(--il-warning))';
    }
  }



  // ══════════════════════════════════════
  // Panel Update Functions
  // ══════════════════════════════════════

  function _updatePanelContext(ctx) {
    const el = document.querySelector('#il-context-text');
    if (el) el.textContent = ILContextDetector.getContextLabel(ctx);

    const profileCard = document.querySelector('#il-profile-card');
    const isProfile = ctx.type === ILContextDetector.TYPES.PROFILE;

    if (isProfile && profileCard) {
      profileCard.style.display = 'flex';
      // Wait for page transition to complete before scraping
      setTimeout(() => {
        const currentCtx = ILContextDetector.getContext();
        if (currentCtx.type === ILContextDetector.TYPES.PROFILE) {
          const data = ILScraper.scrapeProfile();
          _displayProfileData(data);
        }
      }, 1500);
    } else if (profileCard) {
      profileCard.style.display = 'none';
    }
    _updateMessagingAccount();
  }

  function _updateMessagingAccount() {
    const ctx = ILContextDetector.getContext();
    const nameEl = document.querySelector('#il-msg-account-name');
    if (nameEl) {
      if (ctx.type === ILContextDetector.TYPES.PROFILE && ctx.username) {
        nameEl.textContent = `@${ctx.username}`;
      } else {
        const navLinks = document.querySelectorAll('nav a[href*="/"]');
        let loggedUser = null;
        navLinks.forEach(a => {
          const href = a.getAttribute('href');
          if (href && href.match(/^\/[a-zA-Z0-9._]+\/$/)) {
            const parts = href.replace(/\//g, '');
            if (!IL_CONSTANTS.CONTEXT.RESERVED_PATHS.includes(parts)) {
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
    if (data.avatarUrl) { const avatar = el('il-profile-avatar'); if (avatar) avatar.src = data.avatarUrl; }
    const nameEl = el('il-profile-name'); if (nameEl) nameEl.textContent = `@${data.username}` || '—';
    const fullnameEl = el('il-profile-fullname'); if (fullnameEl) fullnameEl.textContent = data.fullName || '';
    const verifiedEl = el('il-verified-badge'); if (verifiedEl) verifiedEl.style.display = data.isVerified ? 'inline' : 'none';
    const postsEl = el('il-stat-posts'); if (postsEl) postsEl.textContent = ILUtils.formatNumber(data.postsCount);
    const followersEl = el('il-stat-followers'); if (followersEl) followersEl.textContent = ILUtils.formatNumber(data.followersCount);
    const followingEl = el('il-stat-following'); if (followingEl) followingEl.textContent = ILUtils.formatNumber(data.followingCount);
    const bioEl = el('il-profile-bio'); if (bioEl) bioEl.textContent = data.bio || '';
  }

  function _updatePanelState(payload) {
    const dot = document.querySelector('#il-status-dot');
    const statusText = document.querySelector('#il-rpa-status-text');
    const progressFill = document.querySelector('#il-progress-fill');
    const msgProgressText = document.querySelector('#il-msg-progress-text');
    const msgProgressFill = document.querySelector('#il-msg-progress-fill');
    const actionProgressText = document.querySelector('#il-action-progress-text');
    const actionProgressFill = document.querySelector('#il-action-progress-fill');

    const stateColors = {
      [IL_CONSTANTS.STATES.IDLE]: '',
      [IL_CONSTANTS.STATES.RUNNING]: 'running',
      [IL_CONSTANTS.STATES.PAUSED]: 'paused',
      [IL_CONSTANTS.STATES.COMPLETED]: 'completed',
      [IL_CONSTANTS.STATES.ERROR]: 'error',
    };

    if (dot) {
      dot.className = 'il-status-dot';
      if (stateColors[payload.to]) dot.classList.add(stateColors[payload.to]);
    }

    const labels = {
      [IL_CONSTANTS.STATES.IDLE]: 'Inactivo',
      [IL_CONSTANTS.STATES.RUNNING]: 'Ejecutando...',
      [IL_CONSTANTS.STATES.PAUSED]: 'Pausado',
      [IL_CONSTANTS.STATES.COMPLETED]: 'Completado',
      [IL_CONSTANTS.STATES.ERROR]: 'Error',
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
      if (msgProgressText && (progressLabel.includes('DM') || progressLabel.includes('Mensaje') || (payload.task === 'wait' && document.querySelector('#il-tab-campaigns.active')))) {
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
    if (payload.to === IL_CONSTANTS.STATES.COMPLETED) {
      if (msgProgressText) msgProgressText.textContent = '✅ Envío completado';
      if (actionProgressText) actionProgressText.textContent = '✅ Acción completada';
      if (statusText) statusText.textContent = '✅ Completado';
    }

    if (payload.to === IL_CONSTANTS.STATES.RUNNING || payload.to === IL_CONSTANTS.STATES.PAUSED) { _showRPAControls(); }

    const pauseBtn = document.querySelector('#il-btn-rpa-pause');
    const resumeBtn = document.querySelector('#il-btn-rpa-resume');
    const stopBtn = document.querySelector('#il-btn-rpa-stop');
    if (pauseBtn) pauseBtn.disabled = payload.to !== IL_CONSTANTS.STATES.RUNNING;
    if (resumeBtn) resumeBtn.disabled = payload.to !== IL_CONSTANTS.STATES.PAUSED;
    if (stopBtn) stopBtn.disabled = payload.to === IL_CONSTANTS.STATES.IDLE || payload.to === IL_CONSTANTS.STATES.COMPLETED;

    _refreshDailyStats();
  }

  function _handleAntiBlockEvent(event, data) {
    if (event === 'circuit-break') {
      const dot = document.querySelector('#il-status-dot');
      if (dot) { dot.className = 'il-status-dot error'; }
      ILLogger.error(`⚠️ CIRCUIT BREAKER: Pausa de ${data.minutes} minutos`);
    }
  }

  function _showRPAControls() {
    const controls = document.querySelector('#il-rpa-controls');
    if (controls) controls.style.display = 'block';
  }

  // ── Log rendering ──
  function _appendPanelLog(entry) {
    const container = document.querySelector('#il-logs-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `il-log-entry il-log-${entry.level}`;
    div.dataset.level = entry.level;
    div.innerHTML = `<span class="il-log-time">${entry.time}</span><span class="il-log-msg">${ILUtils.escapeHtml(entry.message)}</span>`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    const activeFilter = document.querySelector('.il-log-filter.active')?.dataset.level || 'all';
    if (activeFilter !== 'all' && entry.level !== activeFilter) { div.style.display = 'none'; }
  }

  function _clearPanelLogs() { const c = document.querySelector('#il-logs-container'); if (c) c.innerHTML = ''; }

  function _filterLogs(level) {
    document.querySelectorAll('.il-log-entry').forEach(entry => {
      entry.style.display = (level === 'all' || entry.dataset.level === level) ? '' : 'none';
    });
  }

  // ── Settings ──
  async function _loadSettings() {
    const settings = await ILStorage.getSettings();
    const el = (id) => document.querySelector(`#${id}`);
    const actEl = el('il-set-actions-day'); if (actEl) actEl.value = settings.actionsPerDay;
    const hourEl = el('il-set-actions-hour'); if (hourEl) hourEl.value = settings.actionsPerHour;
    const dmsEl = el('il-set-dms-day'); if (dmsEl) dmsEl.value = settings.dmsPerDay;
    const bizEl = el('il-set-business-context'); if (bizEl) bizEl.value = settings.businessContext || '';
    const themeEl = el('il-set-theme'); if (themeEl) themeEl.value = settings.theme || 'dark';

    // Apply theme on load
    if (settings.theme === 'light') {
      document.querySelector('#il-panel-root')?.classList.add('il-theme-light');
    } else {
      document.querySelector('#il-panel-root')?.classList.remove('il-theme-light');
    }
  }

  // ══════════════════════════════════════
  // Messaging Center Logic
  // ══════════════════════════════════════

  async function _startMessagingBatch(root) {
    const ctx = ILContextDetector.getContext();
    if (ctx.type !== ILContextDetector.TYPES.PROFILE) {
      ILLogger.warn('Debes estar en un perfil de Instagram para usar el centro de mensajería');
      return;
    }

    const targetType = root.querySelector('input[name="il-msg-target"]:checked')?.value || 'followers';
    const baseMessage = root.querySelector('#il-msg-base')?.value?.trim();
    const numVariations = parseInt(root.querySelector('#il-msg-variations')?.value) || 20;
    const tone = root.querySelector('#il-msg-tone')?.value || 'amigable';
    const rules = root.querySelector('#il-msg-rules')?.value?.trim() || '';
    const maxUsers = parseInt(root.querySelector('#il-msg-max-users')?.value) || 50;

    if (!baseMessage) {
      ILLogger.warn('Escribe un mensaje base primero');
      return;
    }

    // Get business context from settings
    const settings = await ILStorage.getSettings();
    const businessContext = settings.businessContext || '';

    const progressContainer = root.querySelector('#il-msg-progress-container');
    const progressFill = root.querySelector('#il-msg-progress-fill');
    const progressText = root.querySelector('#il-msg-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';

    // Step 1: Generate message variations via API
    if (progressText) progressText.textContent = '🤖 Generando variaciones de mensaje...';
    if (progressFill) progressFill.style.width = '10%';

    let variations;
    try {
      variations = await ILMessaging.generateVariations(baseMessage, numVariations, tone, businessContext, rules);
    } catch (err) {
      ILLogger.error(`Error al generar variaciones: ${err.message}`);
      if (progressText) progressText.textContent = '❌ Error generando variaciones';
      return;
    }

    // Step 2: Extract followers/following list
    if (progressText) progressText.textContent = '📋 Extrayendo lista de usuarios...';
    if (progressFill) progressFill.style.width = '30%';

    const linkSelector = targetType === 'followers'
      ? IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) {
      ILLogger.error(`No se encontró el enlace de ${targetType}`);
      if (progressText) progressText.textContent = `❌ Enlace de ${targetType} no encontrado`;
      return;
    }

    ILUtils.simulateClick(link);
    await ILUtils.sleep(2500);

    const users = await ILScraper.scrapeFollowerList(maxUsers, (current, total) => {
      const pct = 30 + Math.round((current / total) * 40);
      if (progressFill) progressFill.style.width = pct + '%';
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
    });

    if (users.length === 0) {
      ILLogger.warn('No se encontraron usuarios para enviar mensajes');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    // Close modal
    const closeBtn = document.querySelector(IL_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { ILUtils.simulateClick(closeBtn); await ILUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await ILUtils.sleep(500); }

    // Step 3: Start batch send via ig.me/m/
    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);

    if (progressText) progressText.textContent = `🚀 Iniciando envío: ${usernames.length} usuarios, ${variations.length} variaciones`;
    if (progressFill) progressFill.style.width = '80%';

    ILLogger.success(`Lista extraída: ${usernames.length} usuarios. Iniciando envío con ${variations.length} variaciones...`);

    await ILMessaging.batchSendWithVariations(usernames, variations);
    _showRPAControls();
    _refreshDailyStats();
  }

  // ══════════════════════════════════════
  // Follow/Unfollow Logic
  // ══════════════════════════════════════

  async function _startFollowAction(root) {
    const ctx = ILContextDetector.getContext();
    if (ctx.type !== ILContextDetector.TYPES.PROFILE) {
      ILLogger.warn('Debes estar en un perfil de Instagram para usar esta acción');
      return;
    }

    const actionType = root.querySelector('input[name="il-action-type"]:checked')?.value || 'follow';
    const maxActions = parseInt(root.querySelector('#il-action-max')?.value) || 30;

    const progressContainer = root.querySelector('#il-action-progress-container');
    const progressFill = root.querySelector('#il-action-progress-fill');
    const progressText = root.querySelector('#il-action-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Abriendo lista...';

    // Open the followers/following modal
    const listType = actionType === 'follow' ? 'followers' : 'following';
    const linkSelector = listType === 'followers'
      ? IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) { ILLogger.error(`No se encontró el enlace de ${listType}`); return; }

    ILUtils.simulateClick(link);
    await ILUtils.sleep(2500);

    // Wait for dialog
    const dialog = await ILUtils.waitForElement('[role="dialog"]', 5000);
    if (!dialog) {
      ILLogger.error('No se encontró el diálogo de la lista');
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
        await ILUtils.sleep(1200);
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
      ILLogger.warn(`No se encontraron usuarios para ${label}`);
      if (progressText) progressText.textContent = `❌ No hay usuarios para ${label}`;
      return;
    }

    const toProcess = actionButtons.slice(0, maxActions);
    ILLogger.info(`${toProcess.length} usuarios para ${actionType === 'follow' ? 'seguir' : 'dejar de seguir'}`);
    let successCount = 0;

    for (let i = 0; i < toProcess.length; i++) {
      const check = await ILAntiBlock.preActionCheck('general');
      if (!check.proceed) {
        ILLogger.warn(`Acción detenida por seguridad: ${check.reason}`);
        if (progressText) progressText.textContent = `⚠️ Pausado: ${check.reason}`;
        break;
      }

      const { btn, username } = toProcess[i];
      btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await ILUtils.sleep(500);

      const label = actionType === 'follow' ? 'Siguiendo' : 'Dejando de seguir';
      const icon = actionType === 'follow' ? '➕' : '➖';
      if (progressText) progressText.textContent = `${icon} ${label} (${i + 1}/${toProcess.length}) — @${username}`;
      if (progressFill) progressFill.style.width = Math.round((i + 1) / toProcess.length * 100) + '%';

      ILUtils.simulateClick(btn);
      await ILUtils.sleep(800);

      // For unfollow, Instagram shows a confirmation dialog
      if (actionType === 'unfollow') {
        await ILUtils.sleep(1000);
        const allDialogBtns = document.querySelectorAll('[role="dialog"] button');
        for (const cBtn of allDialogBtns) {
          const t = cBtn.textContent.trim().toLowerCase();
          if (t === 'unfollow' || t.includes('dejar de seguir')) {
            ILUtils.simulateClick(cBtn);
            await ILUtils.sleep(800);
            break;
          }
        }
      }

      await ILAntiBlock.recordAction(actionType);
      successCount++;
      ILLogger.success(`${actionType === 'follow' ? 'Seguido' : 'Dejado de seguir'}: @${username} ✓`);

      // Delay with countdown
      if (i < toProcess.length - 1) {
        const delay = Math.floor(Math.random() * 3000) + 2000;
        const endTime = Date.now() + delay;
        while (Date.now() < endTime) {
          const rem = Math.ceil((endTime - Date.now()) / 1000);
          if (progressText) progressText.textContent = `⏳ Esperando ${rem}s... (${i + 1}/${toProcess.length})`;
          await ILUtils.sleep(Math.min(1000, endTime - Date.now()));
        }
      }
    }

    if (progressText) progressText.textContent = `✅ Completado: ${successCount} usuarios ${actionType === 'follow' ? 'seguidos' : 'dejados de seguir'}`;
    ILLogger.success(`Acción completada: ${successCount}/${toProcess.length}`);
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
    const ctx = ILContextDetector.getContext();
    if (ctx.type !== ILContextDetector.TYPES.PROFILE) {
      ILLogger.warn('Debes estar en un perfil de Instagram para usar los comentarios');
      return;
    }

    const targetType = root.querySelector('input[name="il-comment-target"]:checked')?.value || 'followers';
    const tone = root.querySelector('#il-comment-tone')?.value || 'amigable';
    const maxUsers = parseInt(root.querySelector('#il-comment-max')?.value) || 20;
    const rulesText = root.querySelector('#il-comment-rules')?.value?.trim() || '';
    const rules = rulesText ? [rulesText] : [];

    const progressContainer = root.querySelector('#il-comment-progress-container');
    const progressFill = root.querySelector('#il-comment-progress-fill');
    const progressText = root.querySelector('#il-comment-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Extrayendo lista de usuarios...';

    // Step 1: Open modal and extract usernames
    const linkSelector = targetType === 'followers'
      ? IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) {
      ILLogger.error(`No se encontró el enlace de ${targetType}`);
      if (progressText) progressText.textContent = `❌ Enlace de ${targetType} no encontrado`;
      return;
    }

    ILUtils.simulateClick(link);
    await ILUtils.sleep(2500);

    const users = await ILScraper.scrapeFollowerList(maxUsers, (current, total) => {
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
      if (progressFill) progressFill.style.width = Math.round((current / Math.max(total, 1)) * 30) + '%';
    });

    if (users.length === 0) {
      ILLogger.warn('No se encontraron usuarios');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    // Close modal
    const closeBtn = document.querySelector(IL_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { ILUtils.simulateClick(closeBtn); await ILUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await ILUtils.sleep(500); }

    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);

    ILLogger.info(`${usernames.length} usuarios extraídos. Iniciando comentarios...`);

    // Save comment job to storage (survives page reloads)
    const commentJob = {
      usernames,
      currentIndex: 0,
      tone,
      rules,
      successCount: 0,
      skipCount: 0,
    };

    await new Promise(r => chrome.storage.local.set({ il_comment_job: JSON.stringify(commentJob) }, r));

    // Start processing the first user
    await _processNextComment(commentJob);
  }

  /**
   * Process the next user in the comment job.
   * Navigates to the user's profile (causing page reload).
   */
  async function _processNextComment(job) {
    if (job.currentIndex >= job.usernames.length) {
      chrome.storage.local.remove('il_comment_job');
      ILLogger.success(`✅ Comentarios completados: ${job.successCount} comentados, ${job.skipCount} omitidos`);
      const progressText = document.querySelector('#il-comment-progress-text');
      if (progressText) progressText.textContent = `✅ Completado: ${job.successCount} comentados, ${job.skipCount} omitidos`;
      return;
    }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    ILLogger.info(`💬 Comentarios (${idx}/${total}) — Navegando a @${username}...`);

    const progressText = document.querySelector('#il-comment-progress-text');
    const progressFill = document.querySelector('#il-comment-progress-fill');
    if (progressText) progressText.textContent = `🔗 Navegando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    // Save job state before navigating (page will reload)
    await new Promise(r => chrome.storage.local.set({ il_comment_job: JSON.stringify(job) }, r));

    // Navigate to profile
    window.location.href = `https://www.instagram.com/${username}/`;
  }

  /**
   * Resume comment job after page reload.
   * Called from initialization if a comment job exists in storage.
   */
  async function _resumeCommentJob() {
    const data = await new Promise(r => chrome.storage.local.get('il_comment_job', r));
    if (!data.il_comment_job) return false;

    let job;
    try { job = JSON.parse(data.il_comment_job); } catch (e) { chrome.storage.local.remove('il_comment_job'); return false; }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    ILLogger.info(`♻️ Reanudando comentarios (${idx}/${total}) — @${username}`);

    // Switch to Actions tab and show progress bar
    setTimeout(() => {
      const actionsTab = document.querySelector('.il-tab[data-tab="actions"]');
      if (actionsTab) actionsTab.click();
    }, 500);

    const progressContainer = document.querySelector('#il-comment-progress-container');
    const progressFill = document.querySelector('#il-comment-progress-fill');
    const progressText = document.querySelector('#il-comment-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = `💬 Procesando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    // Wait for profile to load
    await ILUtils.sleep(4000);

    // Step 1: Find the latest post on the profile
    const postLinks = document.querySelectorAll(IL_CONSTANTS.SELECTORS.POST.GRID_ITEMS);
    if (!postLinks || postLinks.length === 0) {
      ILLogger.warn(`@${username}: No tiene publicaciones — omitido`);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    // Click the first (latest) post
    ILLogger.info(`@${username}: Abriendo última publicación...`);
    ILUtils.simulateClick(postLinks[0]);
    await ILUtils.sleep(3000);

    // Step 2: Extract caption text from the post
    const caption = _extractPostCaption();

    if (!caption || caption.length < 5) {
      ILLogger.warn(`@${username}: No tiene texto en su publicación — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await ILUtils.sleep(500);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    ILLogger.info(`@${username}: Caption encontrado (${caption.length} chars). Generando comentario...`);
    if (progressText) progressText.textContent = `🤖 Generando comentario (${idx}/${total}) — @${username}`;

    // Step 3: Call API to generate comment
    let comment;
    try {
      comment = await ILMessaging.generateComment(caption, job.tone, job.rules);
    } catch (err) {
      ILLogger.error(`@${username}: Error API — ${err.message}`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await ILUtils.sleep(500);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    ILLogger.info(`@${username}: Comentario: "${comment}"`);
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
        ILLogger.info(`@${username}: Textarea encontrada con: ${sel}`);
        break;
      }
    }

    // Try 2: If no textarea found, look for the comment placeholder text and click it
    if (!commentInput) {
      const placeholders = document.querySelectorAll('span, div, section');
      for (const el of placeholders) {
        const text = el.textContent?.trim()?.toLowerCase() || '';
        if ((text.includes('add a comment') || text.includes('añade un comentario') || text.includes('agrega un comentario')) && el.offsetParent !== null) {
          ILLogger.info(`@${username}: Clickeando placeholder de comentario para expandir...`);
          ILUtils.simulateClick(el);
          await ILUtils.sleep(1500);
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
          ILLogger.info(`@${username}: Contenteditable encontrado como alternativa`);
          break;
        }
      }
    }

    if (!commentInput) {
      ILLogger.warn(`@${username}: Campo de comentarios no encontrado — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await ILUtils.sleep(500);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextComment(job);
      return true;
    }

    // Focus and click the input
    ILUtils.simulateClick(commentInput);
    await ILUtils.sleep(800);
    commentInput.focus();
    await ILUtils.sleep(300);

    // Type the comment character by character (human-like, anti-detection)
    ILLogger.info(`@${username}: Escribiendo comentario en ${commentInput.tagName}...`);
    await ILUtils.simulateType(commentInput, comment);
    await ILUtils.sleep(1500);

    // Step 5: Submit comment
    // Look for "Post" / "Publicar" button that appears after typing
    let submitBtn = null;

    // Search broadly for the post/publicar button
    const allBtns = document.querySelectorAll('div[role="dialog"] button, article button, form button, div[role="button"]');
    for (const btn of allBtns) {
      const text = btn.textContent.trim().toLowerCase();
      if ((text === 'post' || text === 'publicar') && btn.offsetParent !== null) {
        submitBtn = btn;
        ILLogger.info(`@${username}: Botón de publicar encontrado: "${btn.textContent.trim()}"`);
        break;
      }
    }

    if (submitBtn) {
      ILUtils.simulateClick(submitBtn);
      await ILUtils.sleep(2500);
      ILLogger.success(`@${username}: Comentario publicado ✓`);
      await ILAntiBlock.recordAction('comment');
      job.successCount++;
    } else {
      // Fallback: try submitting with Enter
      ILLogger.warn(`@${username}: Botón de publicar no encontrado, intentando con Enter...`);
      commentInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await ILUtils.sleep(2000);
      ILLogger.success(`@${username}: Comentario enviado (via Enter) ✓`);
      await ILAntiBlock.recordAction('comment');
      job.successCount++;
    }

    // Close post modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await ILUtils.sleep(500);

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
    const progressText = document.querySelector('#il-comment-progress-text');
    while (Date.now() < endTime) {
      const rem = Math.ceil((endTime - Date.now()) / 1000);
      if (progressText) progressText.textContent = `⏳ Esperando ${rem}s... (${idx}/${total})`;
      await ILUtils.sleep(Math.min(1000, endTime - Date.now()));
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
      ILLogger.error(`Error ejecutando like en main world: ${err.message}`);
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
    const ctx = ILContextDetector.getContext();
    if (ctx.type !== ILContextDetector.TYPES.PROFILE) {
      ILLogger.warn('Debes estar en un perfil de Instagram para usar auto-likes');
      return;
    }

    const targetType = root.querySelector('input[name="il-like-target"]:checked')?.value || 'followers';
    const postsPerUser = parseInt(root.querySelector('#il-like-posts-per-user')?.value) || 3;
    const maxUsers = parseInt(root.querySelector('#il-like-max')?.value) || 20;

    const progressContainer = root.querySelector('#il-like-progress-container');
    const progressFill = root.querySelector('#il-like-progress-fill');
    const progressText = root.querySelector('#il-like-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Extrayendo lista de usuarios...';

    const linkSelector = targetType === 'followers'
      ? IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
      : IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
    const link = document.querySelector(linkSelector);
    if (!link) {
      ILLogger.error(`No se encontró el enlace de ${targetType}`);
      if (progressText) progressText.textContent = `❌ Enlace de ${targetType} no encontrado`;
      return;
    }

    ILUtils.simulateClick(link);
    await ILUtils.sleep(2500);

    const users = await ILScraper.scrapeFollowerList(maxUsers, (current, total) => {
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
      if (progressFill) progressFill.style.width = Math.round((current / Math.max(total, 1)) * 30) + '%';
    });

    if (users.length === 0) {
      ILLogger.warn('No se encontraron usuarios');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    const closeBtn = document.querySelector(IL_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { ILUtils.simulateClick(closeBtn); await ILUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await ILUtils.sleep(500); }

    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);
    ILLogger.info(`${usernames.length} usuarios extraídos. Iniciando likes...`);

    const likeJob = {
      usernames,
      currentIndex: 0,
      postsPerUser,
      successCount: 0,
      skipCount: 0,
    };

    await new Promise(r => chrome.storage.local.set({ il_like_job: JSON.stringify(likeJob) }, r));
    await _processNextLike(likeJob);
  }

  async function _processNextLike(job) {
    if (job.currentIndex >= job.usernames.length) {
      chrome.storage.local.remove('il_like_job');
      ILLogger.success(`✅ Likes completados: ${job.successCount} likes, ${job.skipCount} omitidos`);
      const progressText = document.querySelector('#il-like-progress-text');
      if (progressText) progressText.textContent = `✅ Completado: ${job.successCount} likes, ${job.skipCount} omitidos`;
      return;
    }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    ILLogger.info(`❤️ Likes (${idx}/${total}) — Navegando a @${username}...`);

    const progressText = document.querySelector('#il-like-progress-text');
    const progressFill = document.querySelector('#il-like-progress-fill');
    if (progressText) progressText.textContent = `🔗 Navegando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await new Promise(r => chrome.storage.local.set({ il_like_job: JSON.stringify(job) }, r));
    window.location.href = `https://www.instagram.com/${username}/`;
  }

  async function _resumeAutoLikeJob() {
    const data = await new Promise(r => chrome.storage.local.get('il_like_job', r));
    if (!data.il_like_job) return false;

    let job;
    try { job = JSON.parse(data.il_like_job); } catch (e) { chrome.storage.local.remove('il_like_job'); return false; }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    ILLogger.info(`♻️ Reanudando likes (${idx}/${total}) — @${username}`);

    setTimeout(() => {
      const actionsTab = document.querySelector('.il-tab[data-tab="actions"]');
      if (actionsTab) actionsTab.click();
    }, 500);

    const progressContainer = document.querySelector('#il-like-progress-container');
    const progressFill = document.querySelector('#il-like-progress-fill');
    const progressText = document.querySelector('#il-like-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = `❤️ Procesando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await ILUtils.sleep(4000);

    // Find posts
    const postLinks = document.querySelectorAll(IL_CONSTANTS.SELECTORS.POST.GRID_ITEMS);
    if (!postLinks || postLinks.length === 0) {
      ILLogger.warn(`@${username}: No tiene publicaciones — omitido`);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextLike(job);
      return true;
    }

    // Click first post to open modal
    ILUtils.simulateClick(postLinks[0]);
    await ILUtils.sleep(3000);

    let likesGiven = 0;
    for (let p = 0; p < job.postsPerUser; p++) {
      const likeResult = await _findAndClickVisibleLikeButton();

      if (likeResult === 'already_liked') {
        ILLogger.info(`@${username}: Post ${p + 1} ya tiene like — saltando`);
      } else if (likeResult === 'liked') {
        await ILUtils.sleep(1500);
        ILLogger.success(`@${username}: ❤️ Like #${p + 1}`);
        likesGiven++;
        await ILAntiBlock.recordAction('like');
      } else {
        ILLogger.warn(`@${username}: Botón de like no encontrado en post ${p + 1}`);
      }

      // Navigate to next post if needed
      if (p < job.postsPerUser - 1) {
        ILLogger.info(`@${username}: Flecha Derecha -> Siguiente post`);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));
        await ILUtils.sleep(200);
        document.dispatchEvent(new KeyboardEvent('keyup',   { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));
        
        await ILUtils.sleep(3000); // Darle tiempo al modal de cargar la siguiente imagen
      }
    }

    // Close post modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await ILUtils.sleep(500);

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
    const maxStories = parseInt(root.querySelector('#il-story-max')?.value) || 10;

    const progressContainer = root.querySelector('#il-story-progress-container');
    const progressFill = root.querySelector('#il-story-progress-fill');
    const progressText = root.querySelector('#il-story-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Navegando al inicio...';

    // Navigate to home if not already there
    if (!window.location.pathname.match(/^\/$/)) {
      ILLogger.info('📖 Navegando al inicio de Instagram...');
      window.location.href = 'https://www.instagram.com/';
      // Save story job to resume after navigation
      await new Promise(r => chrome.storage.local.set({
        il_story_job: JSON.stringify({ maxStories, currentIndex: 0, likeCount: 0 })
      }, r));
      return;
    }

    await _executeStoryInteraction(maxStories, progressFill, progressText);
  }

  async function _executeStoryInteraction(maxStories, progressFill, progressText) {
    await ILUtils.sleep(3000);

    // Find story circles at the top of the feed to OPEN stories first
    ILLogger.info(`📖 Buscando historias en el Feed...`);
    const storyButtons = document.querySelectorAll('div[role="button"]:has(canvas), header li button, div[role="list"] button, div[role="listbox"] button');
    
    if (!storyButtons || storyButtons.length === 0) {
      const storyItems = document.querySelectorAll('ul li canvas, div[role="menu"] canvas');
      if (!storyItems || storyItems.length === 0) {
        ILLogger.warn('No se encontraron historias en el feed');
        if (progressText) progressText.textContent = '❌ No se encontraron historias';
        return;
      }
      const firstStory = storyItems[0]?.closest('button') || storyItems[0]?.closest('div[role="button"]') || storyItems[0]?.closest('li');
      if (firstStory) {
        firstStory.click();
        await ILUtils.sleep(3000);
      }
    } else {
      storyButtons[0].click();
      await ILUtils.sleep(3000);
    }

    // Now we're in the story viewer
    // We use a MutationObserver with human timings instead of a strict for-loop
    ILLogger.info(`📖 Iniciando observador de historias (Max: ${maxStories})`);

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
            ILLogger.info(`📖 Viendo historia por ${Math.round(delay / 1000)}s...`);
            await ILUtils.sleep(delay);

            // 2. Simulating Human Decision: Usually like it, sometimes skip it.
            const shouldLike = Math.random() > 0.2; // 80% chance to like
            if (shouldLike) {
              const likeResult = await _findAndClickVisibleLikeButton();
              if (likeResult === 'liked') {
                ILLogger.info(`📖 ❤️ Like enviado a historia`);
                await ILUtils.sleep(1000);
                await ILAntiBlock.recordAction('story_like');
              } else {
                ILLogger.warn(`📖 Like button desapareció antes de hacer click`);
              }
            } else {
              ILLogger.info(`📖 Decisión: No darle like (simulando humano).`);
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
            ILLogger.info(`📖 Pasando a la siguiente historia...`);
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));
            document.dispatchEvent(new KeyboardEvent('keyup',   { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true }));

          } catch (error) {
            ILLogger.error(`Error procesando historia: ${error}`);
          } finally {
            // Buffer to allow DOM to clean up and avoid firing on same story
            await ILUtils.sleep(1500);
            isActing = false;
          }
        }
      });

      // Observe body for changes
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });

      // Killswitch to avoid infinite waits
      setTimeout(() => {
        if (!stopObserver) {
           ILLogger.warn('⏳ Tiempo límite esperando historias excedido.');
           stopObserver = true;
           observer.disconnect();
           resolve();
        }
      }, 180000); // 3 minutes timeout

    });

    ILLogger.success('✅ Interacción de historias completada.');
    if (progressText) progressText.textContent = '✅ Historias completadas';
    chrome.storage.local.remove('il_story_job');
  }

  // ══════════════════════════════════════
  // Close Friends Logic — [DISABLED]
  // ══════════════════════════════════════
  /*
  async function _startCloseFriendsBatch(root) {
    const ctx = ILContextDetector.getContext();
    if (ctx.type !== ILContextDetector.TYPES.PROFILE) {
      ILLogger.warn('Debes estar en un perfil de Instagram para usar Close Friends');
      return;
    }

    const maxUsers = parseInt(root.querySelector('#il-cf-max')?.value) || 30;

    const progressContainer = root.querySelector('#il-cf-progress-container');
    const progressFill = root.querySelector('#il-cf-progress-fill');
    const progressText = root.querySelector('#il-cf-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = 'Extrayendo lista de seguidores...';

    const link = document.querySelector(IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK);
    if (!link) {
      ILLogger.error('No se encontró el enlace de followers');
      if (progressText) progressText.textContent = '❌ Enlace de followers no encontrado';
      return;
    }

    ILUtils.simulateClick(link);
    await ILUtils.sleep(2500);

    const users = await ILScraper.scrapeFollowerList(maxUsers, (current, total) => {
      if (progressText) progressText.textContent = `Extrayendo: ${current} / ${total}`;
      if (progressFill) progressFill.style.width = Math.round((current / Math.max(total, 1)) * 30) + '%';
    });

    if (users.length === 0) {
      ILLogger.warn('No se encontraron usuarios');
      if (progressText) progressText.textContent = '❌ No se encontraron usuarios';
      return;
    }

    const closeBtn = document.querySelector(IL_CONSTANTS.SELECTORS.MODAL.CLOSE_BUTTON);
    if (closeBtn) { ILUtils.simulateClick(closeBtn); await ILUtils.sleep(800); }
    else { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await ILUtils.sleep(500); }

    const usernames = users.slice(0, maxUsers).map(u => typeof u === 'string' ? u : u.username);
    ILLogger.info(`${usernames.length} followers extraídos. Iniciando Close Friends...`);

    const cfJob = {
      usernames,
      currentIndex: 0,
      addedCount: 0,
      alreadyCount: 0,
      skipCount: 0,
    };

    await new Promise(r => chrome.storage.local.set({ il_cf_job: JSON.stringify(cfJob) }, r));
    await _processNextCloseFriend(cfJob);
  }

  async function _processNextCloseFriend(job) {
    if (job.currentIndex >= job.usernames.length) {
      chrome.storage.local.remove('il_cf_job');
      ILLogger.success(`✅ Close Friends completado: ${job.addedCount} agregados, ${job.alreadyCount} ya estaban, ${job.skipCount} omitidos`);
      const progressText = document.querySelector('#il-cf-progress-text');
      if (progressText) progressText.textContent = `✅ Completado: ${job.addedCount} agregados, ${job.alreadyCount} ya estaban`;
      return;
    }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    ILLogger.info(`⭐ Close Friends (${idx}/${total}) — Navegando a @${username}...`);

    const progressText = document.querySelector('#il-cf-progress-text');
    const progressFill = document.querySelector('#il-cf-progress-fill');
    if (progressText) progressText.textContent = `🔗 Navegando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await new Promise(r => chrome.storage.local.set({ il_cf_job: JSON.stringify(job) }, r));
    window.location.href = `https://www.instagram.com/${username}/`;
  }

  async function _resumeCloseFriendsJob() {
    const data = await new Promise(r => chrome.storage.local.get('il_cf_job', r));
    if (!data.il_cf_job) return false;

    let job;
    try { job = JSON.parse(data.il_cf_job); } catch (e) { chrome.storage.local.remove('il_cf_job'); return false; }

    const username = job.usernames[job.currentIndex];
    const total = job.usernames.length;
    const idx = job.currentIndex + 1;

    ILLogger.info(`♻️ Reanudando Close Friends (${idx}/${total}) — @${username}`);

    setTimeout(() => {
      const actionsTab = document.querySelector('.il-tab[data-tab="actions"]');
      if (actionsTab) actionsTab.click();
    }, 500);

    const progressContainer = document.querySelector('#il-cf-progress-container');
    const progressFill = document.querySelector('#il-cf-progress-fill');
    const progressText = document.querySelector('#il-cf-progress-text');
    if (progressContainer) progressContainer.style.display = 'block';
    if (progressText) progressText.textContent = `⭐ Procesando (${idx}/${total}) — @${username}`;
    if (progressFill) progressFill.style.width = Math.round((idx / total) * 100) + '%';

    await ILUtils.sleep(4000);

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
      ILLogger.warn(`@${username}: Botón de opciones no encontrado — omitido`);
      job.skipCount++;
      job.currentIndex++;
      await _delayWithCountdown(job, idx, total);
      await _processNextCloseFriend(job);
      return true;
    }

    ILUtils.simulateClick(optionsBtn);
    await ILUtils.sleep(2000);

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
      ILLogger.info(`@${username}: Ya es close friend ✓ — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await ILUtils.sleep(500);
      job.alreadyCount++;
    } else if (addBtn) {
      ILUtils.simulateClick(addBtn);
      await ILUtils.sleep(2000);
      ILLogger.success(`@${username}: Agregado a Close Friends ⭐`);
      await ILAntiBlock.recordAction('close_friend');
      job.addedCount++;
    } else {
      ILLogger.warn(`@${username}: Opción de Close Friends no encontrada en menú — omitido`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await ILUtils.sleep(500);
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
    const stats = await ILStorage.getDailyStats();
    const settings = await ILStorage.getSettings();
    const el = (id) => document.querySelector(`#${id}`);
    const actionsEl = el('il-stat-daily-actions'); if (actionsEl) actionsEl.textContent = `${stats.actionsCount}/${settings.actionsPerDay}`;
    const dmsEl = el('il-stat-daily-dms'); if (dmsEl) dmsEl.textContent = `${stats.dmsCount}/${settings.dmsPerDay}`;
    const profilesEl = el('il-stat-daily-profiles'); if (profilesEl) profilesEl.textContent = stats.profilesScraped;
    try { chrome.runtime.sendMessage({ type: 'UPDATE_BADGE', count: stats.actionsCount }); } catch (e) { /* ignore */ }
    _updateSafetyMeter();
  }

  // ── Message Handler ──
  function _handleMessage(message, sendResponse) {
    switch (message.type) {
      case 'GET_STATUS':
        sendResponse({ context: ILContextDetector.getContext(), rpa: ILRPAEngine.getStatus() });
        break;
      case 'TOGGLE_PANEL':
        const panel = document.querySelector('#il-panel');
        const fab = document.querySelector('#il-fab');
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
    const header = panel.querySelector('#il-panel-header');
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
