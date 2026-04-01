/**
 * InstaLeads Pro — Main Content Script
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
    return true; // async response
  });

  // ── Context Change Handler ──
  ILContextDetector.onChange((newCtx, oldCtx) => {
    _updatePanelContext(newCtx);
  });

  // Initial panel context update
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

  ILLogger.success('InstaLeads Pro inicializado correctamente 🚀');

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

  function _getPanelHTML() {
    return `
    <div id="il-panel" class="il-panel">
      <!-- Header -->
      <div id="il-panel-header" class="il-panel-header">
        <div class="il-panel-header-left">
          <div class="il-status-dot" id="il-status-dot"></div>
          <span class="il-panel-title">InstaLeads Pro</span>
          <span class="il-panel-version">v${IL_CONSTANTS.META.VERSION}</span>
        </div>
        <div class="il-panel-header-right">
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
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        <span id="il-context-text">Detectando contexto...</span>
      </div>

      <!-- Tabs -->
      <div class="il-tabs">
        <button class="il-tab active" data-tab="dashboard">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          Panel
        </button>
        <button class="il-tab" data-tab="scraper">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
          Scraper
        </button>
        <button class="il-tab" data-tab="messages">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          Mensajes
        </button>
        <button class="il-tab" data-tab="settings">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
          Config
        </button>
        <button class="il-tab" data-tab="logs">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22,12 18,12 15,21 9,3 6,12 2,12"/></svg>
          Logs
        </button>
      </div>

      <!-- Tab Content -->
      <div class="il-tab-content">

        <!-- ═══ Dashboard Tab ═══ -->
        <div id="il-tab-dashboard" class="il-tab-pane active">
          <!-- Profile Card (shown when on profile) -->
          <div id="il-profile-card" class="il-profile-card" style="display:none;">
            <div class="il-profile-card-header">
              <img id="il-profile-avatar" class="il-avatar" src="" alt="Avatar"/>
              <div class="il-profile-info">
                <div class="il-profile-username">
                  <span id="il-profile-name">—</span>
                  <span id="il-verified-badge" class="il-badge-verified" style="display:none">✓</span>
                </div>
                <span id="il-profile-fullname" class="il-text-secondary">—</span>
              </div>
            </div>
            <div class="il-profile-stats">
              <div class="il-stat">
                <span id="il-stat-posts" class="il-stat-value">—</span>
                <span class="il-stat-label">Publicaciones</span>
              </div>
              <div class="il-stat">
                <span id="il-stat-followers" class="il-stat-value">—</span>
                <span class="il-stat-label">Seguidores</span>
              </div>
              <div class="il-stat">
                <span id="il-stat-following" class="il-stat-value">—</span>
                <span class="il-stat-label">Seguidos</span>
              </div>
            </div>
            <div id="il-profile-bio" class="il-profile-bio"></div>
          </div>

          <!-- Quick Actions -->
          <div class="il-section">
            <div class="il-section-title">Acciones Rápidas</div>
            <div class="il-actions-grid">
              <button id="il-btn-scrape-profile" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                Analizar Perfil
              </button>
              <button id="il-btn-scrape-followers" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                Extraer Seguidores
              </button>
              <button id="il-btn-open-dm" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Abrir DM
              </button>
              <button id="il-btn-export" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                Exportar CSV
              </button>
            </div>
          </div>

          <!-- Stats -->
          <div class="il-section">
            <div class="il-section-title">Estadísticas del Día</div>
            <div class="il-daily-stats">
              <div class="il-daily-stat">
                <span class="il-daily-stat-icon">⚡</span>
                <div class="il-daily-stat-info">
                  <span id="il-stat-daily-actions" class="il-daily-stat-value">0/150</span>
                  <span class="il-daily-stat-label">Acciones</span>
                </div>
              </div>
              <div class="il-daily-stat">
                <span class="il-daily-stat-icon">✉️</span>
                <div class="il-daily-stat-info">
                  <span id="il-stat-daily-dms" class="il-daily-stat-value">0/30</span>
                  <span class="il-daily-stat-label">DMs</span>
                </div>
              </div>
              <div class="il-daily-stat">
                <span class="il-daily-stat-icon">📊</span>
                <div class="il-daily-stat-info">
                  <span id="il-stat-daily-profiles" class="il-daily-stat-value">0</span>
                  <span class="il-daily-stat-label">Perfiles</span>
                </div>
              </div>
            </div>
          </div>

          <!-- RPA Controls -->
          <div id="il-rpa-controls" class="il-section" style="display:none;">
            <div class="il-section-title">Motor RPA</div>
            <div class="il-rpa-status">
              <div class="il-progress-bar">
                <div id="il-progress-fill" class="il-progress-fill" style="width:0%"></div>
              </div>
              <span id="il-rpa-status-text" class="il-text-secondary">Inactivo</span>
            </div>
            <div class="il-rpa-buttons">
              <button id="il-btn-rpa-pause" class="il-btn il-btn-warning" disabled>⏸ Pausar</button>
              <button id="il-btn-rpa-resume" class="il-btn il-btn-success" disabled>▶ Reanudar</button>
              <button id="il-btn-rpa-stop" class="il-btn il-btn-danger" disabled>⏹ Detener</button>
            </div>
          </div>
        </div>

        <!-- ═══ Scraper Tab ═══ -->
        <div id="il-tab-scraper" class="il-tab-pane">
          <!-- Scraper Quick Actions -->
          <div class="il-section">
            <div class="il-section-title">⚡ Acciones Rápidas — Scraper</div>
            <div class="il-actions-grid">
              <button id="il-btn-scrape-profile-2" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                Analizar Perfil
              </button>
              <button id="il-btn-scrape-followers-2" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                Extraer Seguidores
              </button>
              <button id="il-btn-scrape-following-2" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="22" y1="8" x2="22" y2="14"/><line x1="19" y1="11" x2="25" y2="11"/></svg>
                Extraer Seguidos
              </button>
              <button id="il-btn-send-all-dm" class="il-action-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Enviar DM a Lista
              </button>
            </div>
          </div>

          <!-- Profile Data -->
          <div class="il-section">
            <div class="il-section-title">📋 Datos del Perfil Actual</div>
            <div id="il-scraper-result" class="il-scraper-result">
              <p class="il-text-secondary">Haz clic en "Analizar Perfil" para extraer datos.</p>
            </div>
          </div>

          <!-- Extraction Config -->
          <div class="il-section">
            <div class="il-section-title">🔍 Extracción de Lista</div>
            <div class="il-form-row">
              <div class="il-form-group">
                <label class="il-label">Máximo de usuarios</label>
                <input type="number" id="il-input-max-followers" class="il-input" value="500" min="10" max="5000" />
              </div>
              <div class="il-form-group">
                <label class="il-label">Tipo</label>
                <select id="il-scrape-type" class="il-select">
                  <option value="followers">Seguidores</option>
                  <option value="following">Seguidos</option>
                </select>
              </div>
            </div>
            <button id="il-btn-start-list-scrape" class="il-btn il-btn-primary il-btn-full">
              🚀 Iniciar Extracción
            </button>
            <div id="il-list-scrape-progress" class="il-progress-container" style="display:none;">
              <div class="il-progress-bar">
                <div id="il-list-progress-fill" class="il-progress-fill" style="width:0%"></div>
              </div>
              <span id="il-list-progress-text" class="il-text-secondary">0 / 500</span>
            </div>
          </div>

          <!-- Extracted Users List -->
          <div id="il-extracted-section" class="il-section" style="display:none;">
            <div class="il-section-title">👥 Usuarios Extraídos
              <span id="il-extracted-count" class="il-badge">0</span>
            </div>
            <div class="il-extracted-toolbar">
              <input type="text" id="il-extracted-search" class="il-input il-input-sm" placeholder="🔍 Buscar usuario..." />
              <div class="il-btn-group">
                <button id="il-btn-export-extracted" class="il-btn il-btn-primary il-btn-sm">📥 CSV</button>
                <button id="il-btn-clear-extracted" class="il-btn il-btn-ghost il-btn-sm">🗑</button>
              </div>
            </div>
            <div id="il-extracted-list" class="il-extracted-list"></div>
          </div>

          <!-- Saved/Analyzed Profiles -->
          <div class="il-section">
            <div class="il-section-title">📊 Perfiles Analizados
              <span id="il-saved-count" class="il-badge">0</span>
            </div>
            <div id="il-saved-profiles-list" class="il-saved-list"></div>
            <div class="il-btn-group">
              <button id="il-btn-export-csv" class="il-btn il-btn-primary il-btn-sm">📥 Exportar CSV</button>
              <button id="il-btn-clear-saved" class="il-btn il-btn-ghost il-btn-sm">🗑 Limpiar</button>
            </div>
          </div>
        </div>

        <!-- ═══ Messages Tab ═══ -->
        <div id="il-tab-messages" class="il-tab-pane">
          <div class="il-section">
            <div class="il-section-title">Modo de Mensajería</div>
            <div class="il-radio-group">
              <label class="il-radio">
                <input type="radio" name="il-msg-mode" value="manual"> Manual
              </label>
              <label class="il-radio">
                <input type="radio" name="il-msg-mode" value="template" checked> Plantilla
              </label>
              <label class="il-radio il-radio-disabled">
                <input type="radio" name="il-msg-mode" value="ai" disabled> IA (próximamente)
              </label>
            </div>
          </div>

          <div class="il-section">
            <div class="il-section-title">Plantillas de Mensaje</div>
            <div id="il-templates-list" class="il-templates-list"></div>
            <button id="il-btn-new-template" class="il-btn il-btn-ghost il-btn-full">
              + Nueva Plantilla
            </button>
          </div>

          <div id="il-template-editor" class="il-section" style="display:none;">
            <div class="il-section-title">Editor de Plantilla</div>
            <div class="il-form-group">
              <label class="il-label">Nombre</label>
              <input type="text" id="il-template-name" class="il-input" placeholder="Nombre de la plantilla" />
            </div>
            <div class="il-form-group">
              <label class="il-label">Mensaje</label>
              <textarea id="il-template-text" class="il-textarea" rows="4" placeholder="Escribe tu mensaje. Usa {username} para el nombre de usuario..."></textarea>
            </div>
            <div class="il-form-group">
              <div class="il-variables-help">
                <span class="il-label">Variables disponibles:</span>
                <div class="il-variables-tags" id="il-variables-tags"></div>
              </div>
            </div>
            <div id="il-template-preview" class="il-preview-box" style="display:none;">
              <div class="il-label">Vista previa:</div>
              <p id="il-template-preview-text"></p>
            </div>
            <div class="il-btn-group">
              <button id="il-btn-save-template" class="il-btn il-btn-primary">Guardar</button>
              <button id="il-btn-preview-template" class="il-btn il-btn-ghost">Vista previa</button>
              <button id="il-btn-cancel-template" class="il-btn il-btn-ghost">Cancelar</button>
            </div>
          </div>

          <div class="il-section">
            <div class="il-section-title">Envío de Mensaje</div>
            <div class="il-form-group">
              <label class="il-label">Destinatario (@usuario)</label>
              <input type="text" id="il-dm-recipient" class="il-input" placeholder="username" />
            </div>
            <select id="il-dm-template-select" class="il-select">
              <option value="">Selecciona una plantilla...</option>
            </select>
            <button id="il-btn-send-dm" class="il-btn il-btn-primary il-btn-full" style="margin-top: var(--il-space-sm);">
              Enviar Mensaje
            </button>
          </div>
        </div>

        <!-- ═══ Settings Tab ═══ -->
        <div id="il-tab-settings" class="il-tab-pane">
          <div class="il-section">
            <div class="il-section-title">⏱ Delays (Segundos)</div>
            <div class="il-form-row">
              <div class="il-form-group">
                <label class="il-label">Mínimo</label>
                <input type="number" id="il-set-delay-min" class="il-input" min="1" max="60" />
              </div>
              <div class="il-form-group">
                <label class="il-label">Máximo</label>
                <input type="number" id="il-set-delay-max" class="il-input" min="5" max="120" />
              </div>
            </div>
          </div>

          <div class="il-section">
            <div class="il-section-title">🚦 Límites Diarios</div>
            <div class="il-form-group">
              <label class="il-label">Acciones por día</label>
              <input type="number" id="il-set-actions-day" class="il-input" min="10" max="500" />
            </div>
            <div class="il-form-group">
              <label class="il-label">Acciones por hora</label>
              <input type="number" id="il-set-actions-hour" class="il-input" min="5" max="60" />
            </div>
            <div class="il-form-group">
              <label class="il-label">DMs por día</label>
              <input type="number" id="il-set-dms-day" class="il-input" min="5" max="100" />
            </div>
          </div>

          <div class="il-section">
            <div class="il-section-title">👤 Tu Información</div>
            <div class="il-form-group">
              <label class="il-label">Tu nombre (para plantillas)</label>
              <input type="text" id="il-set-my-name" class="il-input" placeholder="Tu nombre" />
            </div>
          </div>

          <div class="il-section">
            <div class="il-section-title">🔧 Nivel de Simulación</div>
            <div class="il-radio-group">
              <label class="il-radio">
                <input type="radio" name="il-sim-level" value="low"> Baja (más rápido, más riesgo)
              </label>
              <label class="il-radio">
                <input type="radio" name="il-sim-level" value="medium"> Media (recomendado)
              </label>
              <label class="il-radio">
                <input type="radio" name="il-sim-level" value="high"> Alta (más lento, más seguro)
              </label>
            </div>
          </div>

          <button id="il-btn-save-settings" class="il-btn il-btn-primary il-btn-full">
            💾 Guardar Configuración
          </button>

          <div class="il-section" style="margin-top: var(--il-space-lg);">
            <button id="il-btn-reset-settings" class="il-btn il-btn-ghost il-btn-full">
              Restablecer valores predeterminados
            </button>
          </div>
        </div>

        <!-- ═══ Logs Tab ═══ -->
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

      <!-- Footer -->
      <div class="il-panel-footer">
        <span class="il-text-tertiary">InstaLeads Pro — Modo Desarrollador</span>
      </div>
    </div>

    <!-- Minimized FAB -->
    <button id="il-fab" class="il-fab" style="display:none;" title="Abrir InstaLeads Pro">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
    </button>
    `;
  }

  // ══════════════════════════════════════
  // Panel Event Handlers
  // ══════════════════════════════════════

  function _attachPanelEvents(root) {

    // ── Tab switching ──
    root.querySelectorAll('.il-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        root.querySelectorAll('.il-tab').forEach(t => t.classList.remove('active'));
        root.querySelectorAll('.il-tab-pane').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        const pane = root.querySelector(`#il-tab-${tab.dataset.tab}`);
        if (pane) pane.classList.add('active');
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

    // ── Dashboard Actions ──
    root.querySelector('#il-btn-scrape-profile')?.addEventListener('click', async () => {
      const ctx = ILContextDetector.getContext();
      if (ctx.type !== ILContextDetector.TYPES.PROFILE) {
        ILLogger.warn('Debes estar en un perfil para analizar');
        return;
      }
      const data = ILScraper.scrapeProfile();
      await ILStorage.addScrapedProfile(data);
      await ILAntiBlock.recordAction('scrape');
      _displayProfileData(data);
      _refreshSavedProfiles();
      _refreshDailyStats();
    });

    root.querySelector('#il-btn-scrape-followers')?.addEventListener('click', async () => {
      root.querySelector('.il-tab[data-tab="scraper"]')?.click();
      root.querySelector('#il-btn-start-list-scrape')?.click();
    });

    root.querySelector('#il-btn-open-dm')?.addEventListener('click', () => {
      const ctx = ILContextDetector.getContext();
      if (ctx.type === ILContextDetector.TYPES.PROFILE && ctx.username) {
        const msgBtn = document.querySelector(IL_CONSTANTS.SELECTORS.DM.MESSAGE_BUTTON);
        if (msgBtn) {
          ILUtils.simulateClick(msgBtn);
          ILLogger.info(`Abriendo DM con @${ctx.username}`);
        } else {
          ILLogger.warn('Botón de mensaje no encontrado en este perfil');
        }
      } else {
        ILLogger.warn('Debes estar en un perfil para abrir DM');
      }
    });

    root.querySelector('#il-btn-export')?.addEventListener('click', async () => {
      const profiles = await ILStorage.getScrapedProfiles();
      if (profiles.length === 0) {
        ILLogger.warn('No hay perfiles guardados para exportar');
        return;
      }
      ILScraper.exportAsCSV(profiles);
    });

    // ── RPA Controls ──
    root.querySelector('#il-btn-rpa-pause')?.addEventListener('click', () => ILRPAEngine.pause());
    root.querySelector('#il-btn-rpa-resume')?.addEventListener('click', () => ILRPAEngine.resume());
    root.querySelector('#il-btn-rpa-stop')?.addEventListener('click', () => ILRPAEngine.stop());

    // ── Scraper Tab ── Quick actions
    root.querySelector('#il-btn-scrape-profile-2')?.addEventListener('click', async () => {
      root.querySelector('#il-btn-scrape-profile')?.click();
    });

    root.querySelector('#il-btn-scrape-followers-2')?.addEventListener('click', () => {
      const sel = root.querySelector('#il-scrape-type');
      if (sel) sel.value = 'followers';
      root.querySelector('#il-btn-start-list-scrape')?.click();
    });

    root.querySelector('#il-btn-scrape-following-2')?.addEventListener('click', () => {
      const sel = root.querySelector('#il-scrape-type');
      if (sel) sel.value = 'following';
      root.querySelector('#il-btn-start-list-scrape')?.click();
    });

    root.querySelector('#il-btn-send-all-dm')?.addEventListener('click', () => {
      if (_extractedUsers.length === 0) {
        ILLogger.warn('Primero extrae una lista de usuarios');
        return;
      }
      // Switch to messages tab
      root.querySelector('.il-tab[data-tab="messages"]')?.click();
      ILLogger.info(`${_extractedUsers.length} usuarios disponibles para DM en la pestaña Mensajes`);
    });

    // List extraction
    root.querySelector('#il-btn-start-list-scrape')?.addEventListener('click', async () => {
      const ctx = ILContextDetector.getContext();
      const scrapeType = root.querySelector('#il-scrape-type')?.value || 'followers';

      // Open the modal if needed
      if (ctx.type !== 'followers' && ctx.type !== 'following') {
        if (ctx.type === 'profile') {
          const linkSelector = scrapeType === 'followers'
            ? IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWERS_LINK
            : IL_CONSTANTS.SELECTORS.PROFILE.FOLLOWING_LINK;
          const link = document.querySelector(linkSelector);
          if (link) {
            ILLogger.info(`Abriendo ${scrapeType === 'followers' ? 'seguidores' : 'seguidos'}...`);
            ILUtils.simulateClick(link);
            await ILUtils.sleep(2500);
          } else {
            ILLogger.error('No se encontró el enlace de seguidores/seguidos');
            return;
          }
        } else {
          ILLogger.warn('Debes estar en un perfil para extraer una lista');
          return;
        }
      }

      const maxCount = parseInt(root.querySelector('#il-input-max-followers')?.value) || 500;
      const progressContainer = root.querySelector('#il-list-scrape-progress');
      const progressFill = root.querySelector('#il-list-progress-fill');
      const progressText = root.querySelector('#il-list-progress-text');

      if (progressContainer) progressContainer.style.display = 'block';

      const users = await ILScraper.scrapeFollowerList(maxCount, (current, total) => {
        const pct = Math.round((current / total) * 100);
        if (progressFill) progressFill.style.width = pct + '%';
        if (progressText) progressText.textContent = `${current} / ${total}`;
      });

      ILLogger.success(`Lista extraída: ${users.length} usuarios`);
      if (progressText) progressText.textContent = `✅ ${users.length} usuarios extraídos`;

      // Store extracted users and render them
      _extractedUsers = users;
      _renderExtractedUsers();
      _refreshDailyStats();
    });

    // Export extracted list
    root.querySelector('#il-btn-export-extracted')?.addEventListener('click', () => {
      if (_extractedUsers.length === 0) {
        ILLogger.warn('No hay usuarios extraídos');
        return;
      }
      ILScraper.exportFollowerListCSV(_extractedUsers);
    });

    // Clear extracted list
    root.querySelector('#il-btn-clear-extracted')?.addEventListener('click', () => {
      _extractedUsers = [];
      _renderExtractedUsers();
      ILLogger.info('Lista de usuarios extraídos limpiada');
    });

    // Search extracted users
    root.querySelector('#il-extracted-search')?.addEventListener('input', (e) => {
      const query = e.target.value.trim().toLowerCase();
      _renderExtractedUsers(query);
    });

    // Export analyzed profiles
    root.querySelector('#il-btn-export-csv')?.addEventListener('click', async () => {
      const profiles = await ILStorage.getScrapedProfiles();
      if (profiles.length === 0) {
        ILLogger.warn('No hay perfiles guardados');
        return;
      }
      ILScraper.exportAsCSV(profiles);
    });

    root.querySelector('#il-btn-clear-saved')?.addEventListener('click', async () => {
      await ILStorage.clearScrapedProfiles();
      _refreshSavedProfiles();
      ILLogger.info('Perfiles guardados eliminados');
    });

    // ── Messages Tab ──
    root.querySelectorAll('input[name="il-msg-mode"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        ILMessaging.setMode(e.target.value);
      });
    });

    root.querySelector('#il-btn-new-template')?.addEventListener('click', () => {
      _showTemplateEditor();
    });

    root.querySelector('#il-btn-save-template')?.addEventListener('click', async () => {
      const nameInput = root.querySelector('#il-template-name');
      const textInput = root.querySelector('#il-template-text');
      const name = nameInput?.value.trim();
      const text = textInput?.value.trim();

      if (!name || !text) {
        ILLogger.warn('Completa el nombre y texto de la plantilla');
        return;
      }

      const editingId = root.querySelector('#il-template-editor')?.dataset.editingId;
      if (editingId) {
        await ILMessaging.updateTemplate(editingId, { name, text });
      } else {
        await ILMessaging.createTemplate(name, text);
      }

      _hideTemplateEditor();
      _refreshTemplates();
    });

    root.querySelector('#il-btn-preview-template')?.addEventListener('click', async () => {
      const text = root.querySelector('#il-template-text')?.value || '';
      const preview = await ILMessaging.previewTemplate(text);
      const previewEl = root.querySelector('#il-template-preview');
      const previewText = root.querySelector('#il-template-preview-text');
      if (previewEl && previewText) {
        previewText.textContent = preview;
        previewEl.style.display = 'block';
      }
    });

    root.querySelector('#il-btn-cancel-template')?.addEventListener('click', () => {
      _hideTemplateEditor();
    });

    root.querySelector('#il-btn-send-dm')?.addEventListener('click', async () => {
      const recipient = root.querySelector('#il-dm-recipient')?.value.trim().replace('@', '');
      const templateId = root.querySelector('#il-dm-template-select')?.value;

      if (!recipient) {
        ILLogger.warn('Ingresa un nombre de usuario');
        return;
      }

      const mode = ILMessaging.getMode();

      if (mode === 'manual') {
        // Navigate to profile and open DM
        ILRPAEngine.addTasks([
          { type: 'navigateToProfile', username: recipient },
          { type: 'wait', ms: 2000 },
          { type: 'openDM', username: recipient },
        ]);
        ILRPAEngine.start();
      } else if (mode === 'template') {
        if (!templateId) {
          ILLogger.warn('Selecciona una plantilla');
          return;
        }
        const templates = await ILMessaging.getTemplates();
        const template = templates.find(t => t.id === templateId);
        if (!template) return;

        const message = await ILMessaging.processTemplate(template.text, { username: recipient });
        await ILMessaging.sendDirectMessage(recipient, message);
      }

      _showRPAControls();
      _refreshDailyStats();
    });

    // ── Settings Tab ──
    root.querySelector('#il-btn-save-settings')?.addEventListener('click', async () => {
      const settings = {
        delayMin: (parseInt(root.querySelector('#il-set-delay-min')?.value) || 5) * 1000,
        delayMax: (parseInt(root.querySelector('#il-set-delay-max')?.value) || 30) * 1000,
        actionsPerDay: parseInt(root.querySelector('#il-set-actions-day')?.value) || 150,
        actionsPerHour: parseInt(root.querySelector('#il-set-actions-hour')?.value) || 20,
        dmsPerDay: parseInt(root.querySelector('#il-set-dms-day')?.value) || 30,
        myName: root.querySelector('#il-set-my-name')?.value || '',
        humanSimLevel: root.querySelector('input[name="il-sim-level"]:checked')?.value || 'medium',
      };

      await ILStorage.setSettings(settings);
      ILLogger.success('Configuración guardada');
    });

    root.querySelector('#il-btn-reset-settings')?.addEventListener('click', async () => {
      await ILStorage.set(IL_CONSTANTS.STORAGE.SETTINGS, {});
      _loadSettings();
      ILLogger.info('Configuración restablecida a valores predeterminados');
    });

    // ── Logs Tab ──
    root.querySelectorAll('.il-log-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.il-log-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        _filterLogs(btn.dataset.level);
      });
    });

    root.querySelector('#il-btn-clear-logs')?.addEventListener('click', () => {
      ILLogger.clear();
    });

    // ── Initial data load ──
    _loadSettings();
    _refreshTemplates();
    _refreshSavedProfiles();
    _refreshDailyStats();
    _populateVariableTags(root);
  }

  // ══════════════════════════════════════
  // Panel Update Functions
  // ══════════════════════════════════════

  function _updatePanelContext(ctx) {
    const el = document.querySelector('#il-context-text');
    if (el) el.textContent = ILContextDetector.getContextLabel(ctx);

    const profileCard = document.querySelector('#il-profile-card');
    if (ctx.type === ILContextDetector.TYPES.PROFILE && profileCard) {
      profileCard.style.display = 'block';
      // Auto-scrape minimal info
      setTimeout(() => {
        const data = ILScraper.scrapeProfile();
        _displayProfileData(data);
      }, 1500);
    } else if (profileCard) {
      profileCard.style.display = 'none';
    }
  }

  function _displayProfileData(data) {
    const el = (id) => document.querySelector(`#${id}`);

    if (data.avatarUrl) {
      const avatar = el('il-profile-avatar');
      if (avatar) avatar.src = data.avatarUrl;
    }
    const nameEl = el('il-profile-name');
    if (nameEl) nameEl.textContent = `@${data.username}` || '—';

    const fullnameEl = el('il-profile-fullname');
    if (fullnameEl) fullnameEl.textContent = data.fullName || '';

    const verifiedEl = el('il-verified-badge');
    if (verifiedEl) verifiedEl.style.display = data.isVerified ? 'inline' : 'none';

    const postsEl = el('il-stat-posts');
    if (postsEl) postsEl.textContent = ILUtils.formatNumber(data.postsCount);

    const followersEl = el('il-stat-followers');
    if (followersEl) followersEl.textContent = ILUtils.formatNumber(data.followersCount);

    const followingEl = el('il-stat-following');
    if (followingEl) followingEl.textContent = ILUtils.formatNumber(data.followingCount);

    const bioEl = el('il-profile-bio');
    if (bioEl) bioEl.textContent = data.bio || '';

    // Also update scraper tab
    const scraperResult = document.querySelector('#il-scraper-result');
    if (scraperResult) {
      scraperResult.innerHTML = `
        <div class="il-data-grid">
          <div class="il-data-row"><span class="il-data-label">Usuario</span><span class="il-data-value">@${ILUtils.escapeHtml(data.username || '')}</span></div>
          <div class="il-data-row"><span class="il-data-label">Nombre</span><span class="il-data-value">${ILUtils.escapeHtml(data.fullName || '—')}</span></div>
          <div class="il-data-row"><span class="il-data-label">Bio</span><span class="il-data-value">${ILUtils.escapeHtml(data.bio || '—')}</span></div>
          <div class="il-data-row"><span class="il-data-label">Publicaciones</span><span class="il-data-value">${ILUtils.formatNumber(data.postsCount)}</span></div>
          <div class="il-data-row"><span class="il-data-label">Seguidores</span><span class="il-data-value">${ILUtils.formatNumber(data.followersCount)}</span></div>
          <div class="il-data-row"><span class="il-data-label">Seguidos</span><span class="il-data-value">${ILUtils.formatNumber(data.followingCount)}</span></div>
          <div class="il-data-row"><span class="il-data-label">Web</span><span class="il-data-value">${data.websiteUrl ? `<a href="${data.websiteUrl}" target="_blank">${ILUtils.escapeHtml(data.websiteUrl)}</a>` : '—'}</span></div>
          <div class="il-data-row"><span class="il-data-label">Verificado</span><span class="il-data-value">${data.isVerified ? '✅ Sí' : '❌ No'}</span></div>
          <div class="il-data-row"><span class="il-data-label">Privado</span><span class="il-data-value">${data.isPrivate ? '🔒 Sí' : '🔓 No'}</span></div>
        </div>
      `;
    }
  }

  function _updatePanelState(payload) {
    const dot = document.querySelector('#il-status-dot');
    const statusText = document.querySelector('#il-rpa-status-text');
    const progressFill = document.querySelector('#il-progress-fill');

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

    if (statusText) statusText.textContent = labels[payload.to] || payload.to;

    // Update progress
    if (payload.event === 'task-complete' || payload.event === 'task-start') {
      const pct = payload.total > 0 ? Math.round((payload.index + 1) / payload.total * 100) : 0;
      if (progressFill) progressFill.style.width = pct + '%';
    }

    // Show/hide RPA controls
    if (payload.to === IL_CONSTANTS.STATES.RUNNING || payload.to === IL_CONSTANTS.STATES.PAUSED) {
      _showRPAControls();
    }

    // Update button states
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

    // Auto-scroll to bottom
    container.scrollTop = container.scrollHeight;

    // Apply current filter
    const activeFilter = document.querySelector('.il-log-filter.active')?.dataset.level || 'all';
    if (activeFilter !== 'all' && entry.level !== activeFilter) {
      div.style.display = 'none';
    }
  }

  function _clearPanelLogs() {
    const container = document.querySelector('#il-logs-container');
    if (container) container.innerHTML = '';
  }

  function _filterLogs(level) {
    const entries = document.querySelectorAll('.il-log-entry');
    entries.forEach(entry => {
      entry.style.display = (level === 'all' || entry.dataset.level === level) ? '' : 'none';
    });
  }

  // ── Settings ──
  async function _loadSettings() {
    const settings = await ILStorage.getSettings();
    const el = (id) => document.querySelector(`#${id}`);

    const delayMinEl = el('il-set-delay-min');
    if (delayMinEl) delayMinEl.value = Math.round(settings.delayMin / 1000);

    const delayMaxEl = el('il-set-delay-max');
    if (delayMaxEl) delayMaxEl.value = Math.round(settings.delayMax / 1000);

    const actionsEl = el('il-set-actions-day');
    if (actionsEl) actionsEl.value = settings.actionsPerDay;

    const hourEl = el('il-set-actions-hour');
    if (hourEl) hourEl.value = settings.actionsPerHour;

    const dmsEl = el('il-set-dms-day');
    if (dmsEl) dmsEl.value = settings.dmsPerDay;

    const nameEl = el('il-set-my-name');
    if (nameEl) nameEl.value = settings.myName || '';

    const simRadio = document.querySelector(`input[name="il-sim-level"][value="${settings.humanSimLevel}"]`);
    if (simRadio) simRadio.checked = true;
  }

  // ── Templates ──
  async function _refreshTemplates() {
    const templates = await ILMessaging.getTemplates();
    const list = document.querySelector('#il-templates-list');
    const select = document.querySelector('#il-dm-template-select');

    if (list) {
      list.innerHTML = templates.map(t => `
        <div class="il-template-item" data-id="${t.id}">
          <div class="il-template-item-info">
            <span class="il-template-item-name">${ILUtils.escapeHtml(t.name)}</span>
            <span class="il-template-item-preview">${ILUtils.escapeHtml(t.text.substring(0, 60))}${t.text.length > 60 ? '...' : ''}</span>
          </div>
          <div class="il-template-item-actions">
            <button class="il-btn-icon il-btn-edit-template" data-id="${t.id}" title="Editar">✏️</button>
            ${!t.isDefault ? `<button class="il-btn-icon il-btn-delete-template" data-id="${t.id}" title="Eliminar">🗑</button>` : ''}
          </div>
        </div>
      `).join('');

      // Attach edit/delete handlers
      list.querySelectorAll('.il-btn-edit-template').forEach(btn => {
        btn.addEventListener('click', () => {
          const tmpl = templates.find(t => t.id === btn.dataset.id);
          if (tmpl) _showTemplateEditor(tmpl);
        });
      });

      list.querySelectorAll('.il-btn-delete-template').forEach(btn => {
        btn.addEventListener('click', async () => {
          await ILMessaging.deleteTemplate(btn.dataset.id);
          _refreshTemplates();
        });
      });
    }

    if (select) {
      const currentVal = select.value;
      select.innerHTML = '<option value="">Selecciona una plantilla...</option>' +
        templates.map(t => `<option value="${t.id}">${ILUtils.escapeHtml(t.name)}</option>`).join('');
      select.value = currentVal;
    }
  }

  function _showTemplateEditor(template = null) {
    const editor = document.querySelector('#il-template-editor');
    if (!editor) return;

    editor.style.display = 'block';
    editor.dataset.editingId = template?.id || '';

    const nameInput = document.querySelector('#il-template-name');
    const textInput = document.querySelector('#il-template-text');
    if (nameInput) nameInput.value = template?.name || '';
    if (textInput) textInput.value = template?.text || '';

    const preview = document.querySelector('#il-template-preview');
    if (preview) preview.style.display = 'none';
  }

  function _hideTemplateEditor() {
    const editor = document.querySelector('#il-template-editor');
    if (editor) {
      editor.style.display = 'none';
      editor.dataset.editingId = '';
    }
  }

  function _populateVariableTags(root) {
    const container = root.querySelector('#il-variables-tags');
    if (!container) return;

    const docs = ILMessaging.getVariablesDocs();
    container.innerHTML = docs.map(v =>
      `<span class="il-variable-tag" title="${v.label}">${v.variable}</span>`
    ).join('');

    // Click to insert
    container.querySelectorAll('.il-variable-tag').forEach(tag => {
      tag.addEventListener('click', () => {
        const textArea = root.querySelector('#il-template-text');
        if (textArea) {
          const pos = textArea.selectionStart;
          const text = textArea.value;
          textArea.value = text.substring(0, pos) + tag.textContent + text.substring(pos);
          textArea.focus();
          textArea.setSelectionRange(pos + tag.textContent.length, pos + tag.textContent.length);
        }
      });
    });
  }

  // ── Extracted Users State ──
  let _extractedUsers = [];

  // ── Render Extracted Users ──
  function _renderExtractedUsers(searchQuery = '') {
    const section = document.querySelector('#il-extracted-section');
    const list = document.querySelector('#il-extracted-list');
    const countEl = document.querySelector('#il-extracted-count');

    if (_extractedUsers.length === 0) {
      if (section) section.style.display = 'none';
      return;
    }

    if (section) section.style.display = 'block';
    if (countEl) countEl.textContent = _extractedUsers.length;

    // Filter by search query
    let filtered = _extractedUsers;
    if (searchQuery) {
      filtered = _extractedUsers.filter(u =>
        u.username.toLowerCase().includes(searchQuery)
      );
    }

    if (!list) return;

    // Render a limited set (first 100 for performance)
    const toRender = filtered.slice(0, 100);
    const remaining = filtered.length - toRender.length;

    list.innerHTML = toRender.map((user, idx) => `
      <div class="il-extracted-item" data-username="${ILUtils.escapeHtml(user.username)}">
        <div class="il-extracted-info">
          <span class="il-extracted-username">@${ILUtils.escapeHtml(user.username)}</span>
          <a href="${user.profileUrl}" target="_blank" class="il-extracted-link" title="Abrir perfil">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15,3 21,3 21,9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          </a>
        </div>
        <div class="il-extracted-actions">
          <button class="il-btn-icon il-btn-visit-profile" data-username="${ILUtils.escapeHtml(user.username)}" title="Ir al perfil">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          </button>
          <button class="il-btn-icon il-btn-send-dm-user" data-username="${ILUtils.escapeHtml(user.username)}" title="Enviar DM">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </button>
          <button class="il-btn-icon il-btn-analyze-user" data-username="${ILUtils.escapeHtml(user.username)}" title="Analizar perfil">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
        </div>
      </div>
    `).join('') + (remaining > 0 ? `<p class="il-text-secondary" style="text-align:center;padding:8px;">...y ${remaining} usuarios más</p>` : '');

    // Attach per-user action handlers
    list.querySelectorAll('.il-btn-visit-profile').forEach(btn => {
      btn.addEventListener('click', () => {
        const username = btn.dataset.username;
        window.open(`https://www.instagram.com/${username}/`, '_blank');
      });
    });

    list.querySelectorAll('.il-btn-send-dm-user').forEach(btn => {
      btn.addEventListener('click', async () => {
        const username = btn.dataset.username;
        const check = await ILAntiBlock.preActionCheck('dm');
        if (!check.proceed) {
          ILLogger.warn(`Anti-block: ${check.reason}`);
          return;
        }
        ILRPAEngine.addTasks([
          { type: 'navigateToProfile', username },
          { type: 'wait', ms: 2000 },
          { type: 'openDM', username },
        ]);
        if (ILRPAEngine.getStatus().state === 'idle' || ILRPAEngine.getStatus().state === 'completed') {
          ILRPAEngine.start();
        }
        _showRPAControls();
        ILLogger.info(`Navegando a DM de @${username}...`);
      });
    });

    list.querySelectorAll('.il-btn-analyze-user').forEach(btn => {
      btn.addEventListener('click', () => {
        const username = btn.dataset.username;
        ILRPAEngine.addTasks([
          { type: 'navigateToProfile', username },
          { type: 'wait', ms: 2000 },
          { type: 'scrapeCurrentProfile' },
        ]);
        if (ILRPAEngine.getStatus().state === 'idle' || ILRPAEngine.getStatus().state === 'completed') {
          ILRPAEngine.start();
        }
        _showRPAControls();
        ILLogger.info(`Analizando perfil de @${username}...`);
      });
    });
  }

  // ── Saved Profiles ──
  async function _refreshSavedProfiles() {
    const profiles = await ILStorage.getScrapedProfiles();
    const list = document.querySelector('#il-saved-profiles-list');
    const count = document.querySelector('#il-saved-count');

    if (count) count.textContent = profiles.length;

    if (list) {
      if (profiles.length === 0) {
        list.innerHTML = '<p class="il-text-secondary">No hay perfiles analizados.</p>';
      } else {
        list.innerHTML = profiles.slice(-20).reverse().map(p => `
          <div class="il-saved-profile-item">
            <div class="il-saved-info">
              <a href="https://www.instagram.com/${ILUtils.escapeHtml(p.username)}/" target="_blank" class="il-saved-username">@${ILUtils.escapeHtml(p.username)}</a>
              <span class="il-saved-stats">${ILUtils.formatNumber(p.followersCount || 0)} seg. · ${ILUtils.formatNumber(p.postsCount || 0)} pub.</span>
            </div>
            <div class="il-saved-actions">
              <button class="il-btn-icon il-btn-dm-saved" data-username="${ILUtils.escapeHtml(p.username)}" title="Enviar DM">✉️</button>
            </div>
          </div>
        `).join('');

        // DM buttons on saved profiles
        list.querySelectorAll('.il-btn-dm-saved').forEach(btn => {
          btn.addEventListener('click', async () => {
            const username = btn.dataset.username;
            const check = await ILAntiBlock.preActionCheck('dm');
            if (!check.proceed) return;
            ILRPAEngine.addTasks([
              { type: 'navigateToProfile', username },
              { type: 'wait', ms: 2000 },
              { type: 'openDM', username },
            ]);
            if (ILRPAEngine.getStatus().state === 'idle' || ILRPAEngine.getStatus().state === 'completed') {
              ILRPAEngine.start();
            }
            _showRPAControls();
          });
        });
      }
    }
  }

  // ── Daily Stats ──
  async function _refreshDailyStats() {
    const stats = await ILStorage.getDailyStats();
    const settings = await ILStorage.getSettings();

    const el = (id) => document.querySelector(`#${id}`);
    const actionsEl = el('il-stat-daily-actions');
    if (actionsEl) actionsEl.textContent = `${stats.actionsCount}/${settings.actionsPerDay}`;

    const dmsEl = el('il-stat-daily-dms');
    if (dmsEl) dmsEl.textContent = `${stats.dmsCount}/${settings.dmsPerDay}`;

    const profilesEl = el('il-stat-daily-profiles');
    if (profilesEl) profilesEl.textContent = stats.profilesScraped;

    // Notify background to update badge
    try {
      chrome.runtime.sendMessage({
        type: 'UPDATE_BADGE',
        count: stats.actionsCount,
      });
    } catch (e) { /* ignore */ }
  }

  // ── Message Handler ──
  function _handleMessage(message, sendResponse) {
    switch (message.type) {
      case 'GET_STATUS':
        sendResponse({
          context: ILContextDetector.getContext(),
          rpa: ILRPAEngine.getStatus(),
        });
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
      // Don't drag if clicking a button
      if (e.target.closest('button')) return;

      isDragging = true;
      const rect = panel.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;

      panel.style.transition = 'none';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      panel.style.left = (startLeft + dx) + 'px';
      panel.style.top = (startTop + dy) + 'px';
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        panel.style.transition = '';
      }
    });
  }

})();
