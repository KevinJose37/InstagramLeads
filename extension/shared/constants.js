/**
 * Leadstagram — Constants & Configuration
 * 
 * All Instagram DOM selectors and configuration values are centralized here.
 * Selectors prioritize aria-labels and structural patterns over CSS class names
 * since Instagram frequently changes generated class names.
 */

const LS_CONSTANTS = {
  // ── Extension Metadata ──
  META: {
    NAME: 'Leadstagram',
    VERSION: '1.2.2',
    PREFIX: 'ls-',
    URL: 'https://leadstagram.net',
  },

  // ── Page Context Patterns ──
  CONTEXT: {
    PROFILE: /^\/([a-zA-Z0-9._]{1,30})\/?$/,
    POST: /^\/p\/([a-zA-Z0-9_-]+)\/?/,
    REEL: /^\/reels?\/([a-zA-Z0-9_-]+)\/?/,
    DM: /^\/direct\//,
    EXPLORE: /^\/explore\/?/,
    STORIES: /^\/stories\//,
    // Usernames to exclude (built-in pages)
    RESERVED_PATHS: [
      'explore', 'direct', 'stories', 'reels', 'accounts',
      'p', 'tv', 'reel', 'live', 'tags', 'locations',
      'about', 'legal', 'privacy', 'terms', 'session',
      'emails', 'nametag', 'directory', 'lite'
    ],
  },

  // ── DOM Selectors ──
  // Priority: aria-label > role > data-* > structure > class (last resort)
  SELECTORS: {
    // Profile page — Selectors prioritize href patterns and aria-labels
    // since Instagram frequently changes class names
    PROFILE: {
      HEADER: 'header section, header',
      USERNAME: 'header h2, header h1',
      FULL_NAME: 'header span[dir="auto"]',
      BIO: 'header span[dir="auto"]',
      AVATAR: 'header img',
      AVATAR_EN: 'header img',
      STATS_LIST: 'header ul',
      STAT_ITEMS: 'header ul li',
      // Followers/Following: use href patterns (much more stable)
      FOLLOWERS_LINK: 'a[href$="/followers/"], a[href*="/followers"]',
      FOLLOWERS_COUNT: 'a[href$="/followers/"] span, a[href*="/followers"] span',
      FOLLOWING_LINK: 'a[href$="/following/"], a[href*="/following"]',
      FOLLOWING_COUNT: 'a[href$="/following/"] span, a[href*="/following"] span',
      WEBSITE_LINK: 'header a[rel*="nofollow"], header a[rel*="noopener"]',
      VERIFIED_BADGE: 'header [aria-label*="erificad"], header [aria-label*="erified"], header [title*="erificad"], header [title*="erified"]',
      PRIVATE_INDICATOR: 'article h2',
      POSTS_GRID: 'article a[href*="/p/"], main a[href*="/p/"]',
      // Action buttons on other users' profiles
      FOLLOW_BUTTON: 'header button:not([aria-label])',
      MESSAGE_BUTTON: 'header a[href*="/direct/"], header [role="button"]:has(> div)',
    },

    // Follower/Following modal
    MODAL: {
      DIALOG: 'div[role="dialog"]',
      SCROLL_CONTAINER: 'div[role="dialog"] div[style*="overflow"]',
      USERNAME_LINKS: 'div[role="dialog"] a[role="link"][href*="/"]',
      LIST_ITEMS: 'div[role="dialog"] div[role="list"] > div, div[role="dialog"] ul li',
      CLOSE_BUTTON: 'div[role="dialog"] button[type="button"] svg[aria-label="Cerrar"], div[role="dialog"] button[type="button"] svg[aria-label="Close"]',
      LOADING_SPINNER: 'div[role="dialog"] svg[aria-label="Cargando..."], div[role="dialog"] svg[aria-label="Loading"]',
    },

    // DM / Messaging
    DM: {
      MESSAGE_BUTTON: '[aria-label="Enviar mensaje"], [aria-label="Message"]',
      TEXT_INPUT: 'div[role="textbox"][contenteditable="true"]',
      SEND_BUTTON: 'button[type="submit"]',
      CONVERSATION_LIST: 'div[role="list"]',
    },

    // Error detection
    ERRORS: {
      TRY_AGAIN: 'div[role="dialog"] :is(h3, span):is(:has(~ button))',
      ACTION_BLOCKED: 'div[role="dialog"]',
      CHALLENGE_PAGE: '#challenge_action_form, form[action*="challenge"]',
    },

    // Posts / Comments
    POST: {
      GRID_ITEMS: 'article a[href*="/p/"], main a[href*="/p/"], article a[href*="/reel/"]',
      CAPTION: 'article span[dir="auto"], article div[role="button"] span',
      COMMENT_INPUT: 'textarea[aria-label*="comentario"], textarea[aria-label*="comment"], textarea[placeholder*="comentario"], textarea[placeholder*="comment"]',
      COMMENT_POST_BTN: 'form button[type="submit"], div[role="dialog"] button:not([aria-label])',
      POST_ARTICLE: 'article[role="presentation"], div[role="dialog"] article',
    },

    // Likes
    LIKE: {
      HEART_BTN: 'span button svg[aria-label*="Me gusta"], span button svg[aria-label*="Like"]',
      UNLIKE_BTN: 'span button svg[aria-label*="Ya no me gusta"], span button svg[aria-label*="Unlike"]',
      POST_NEXT: 'button[aria-label*="Siguiente"], button[aria-label*="Next"]',
    },

    // Stories
    STORY: {
      CIRCLES: 'header canvas, div[role="banner"] canvas',
      LIKE_BTN: 'svg[aria-label*="Me gusta"], svg[aria-label*="Like"]',
      NEXT_BTN: 'button[aria-label*="Siguiente"], button[aria-label*="Next"]',
      CLOSE_BTN: 'button[aria-label*="Cerrar"], button[aria-label*="Close"]',
      VIEWER: 'div[role="dialog"] section, section[style*="position"]',
    },

    // Close Friends
    CLOSE_FRIENDS: {
      OPTIONS_BTN: 'header button[aria-label*="Opciones"], header svg[aria-label*="Opciones"], header button[aria-label*="Options"], header svg[aria-label*="Options"]',
      THREE_DOTS: 'header section button:has(svg[aria-label*="opciones"]), header section button:has(svg[aria-label*="Options"]), header section button:has(svg[aria-label*="Más"])',
    },

    // General
    NAV_BAR: 'nav[role="navigation"]',
    MAIN_CONTENT: 'main[role="main"]',
    SEARCH_INPUT: 'input[aria-label="Buscar"], input[aria-label="Search"]',
  },

  // ── Delay Configuration (milliseconds) ──
  DELAYS: {
    // Between major actions (navigate, scrape, etc.)
    ACTION_MIN: 5000,    // 5 seconds
    ACTION_MAX: 30000,   // 30 seconds
    ACTION_MEAN: 12000,  // Mean for gaussian distribution
    ACTION_STDDEV: 5000, // StdDev for gaussian distribution

    // Typing simulation
    CHAR_MIN: 30,
    CHAR_MAX: 120,
    CHAR_MEAN: 65,
    CHAR_STDDEV: 20,
    WORD_PAUSE_MIN: 200,
    WORD_PAUSE_MAX: 600,

    // Scroll simulation
    SCROLL_STEP_MIN: 100,
    SCROLL_STEP_MAX: 350,
    SCROLL_PAUSE_MIN: 800,
    SCROLL_PAUSE_MAX: 2500,

    // Session warmup (first 5 minutes)
    WARMUP_DURATION: 5 * 60 * 1000, // 5 minutes
    WARMUP_MULTIPLIER: 2.0,         // 2x slower during warmup

    // Error backoff
    BACKOFF_BASE: 60000,    // 1 minute base
    BACKOFF_MAX: 30 * 60000, // 30 minutes max
  },

  // ── Action Limits ──
  LIMITS: {
    ACTIONS_PER_HOUR: 20,
    ACTIONS_PER_DAY: 150,
    DMS_PER_DAY: 30,
    FOLLOWERS_SCRAPE_MAX: 500,
    PROFILES_PER_SESSION: 50,
    ERRORS_BEFORE_CIRCUIT_BREAK: 3,
    CIRCUIT_BREAK_WINDOW: 10 * 60 * 1000, // 10 minutes
    CIRCUIT_BREAK_PAUSE: 60 * 60 * 1000,  // 1 hour
  },

  // ── Storage Keys ──
  STORAGE: {
    SETTINGS: 'ls_settings',
    SESSION: 'ls_session',
    DAILY_STATS: 'ls_daily_stats',
    TEMPLATES: 'ls_templates',
    SCRAPED_DATA: 'ls_scraped_data',
    LOGS: 'ls_logs',
    AUTH_TOKEN: 'ls_auth_token',
    USER_PLAN: 'ls_user_plan',
  },

  // ── Default Settings ──
  DEFAULTS: {
    settings: {
      delayMin: 5000,
      delayMax: 30000,
      actionsPerHour: 20,
      actionsPerDay: 150,
      dmsPerDay: 30,
      followersLimit: 500,
      humanSimLevel: 'medium', // low, medium, high
      businessContext: '',
      autoExport: false,
      exportFormat: 'csv',
      panelPosition: { x: null, y: null },
      panelCollapsed: false,
      panelVisible: true,
    },
    templates: [
      {
        id: 'default_1',
        name: 'Presentación básica',
        text: 'Hola {username}, vi tu perfil y me pareció muy interesante tu contenido. ¿Podríamos conversar?',
        isDefault: true,
      },
      {
        id: 'default_2',
        name: 'Propuesta de colaboración',
        text: 'Hola {username}, soy {myName}. Me encantaría explorar una posible colaboración contigo. ¿Tienes un momento para hablar?',
        isDefault: true,
      }
    ],
    dailyStats: {
      date: null,
      actionsCount: 0,
      dmsCount: 0,
      profilesScraped: 0,
      errorsCount: 0,
      errorTimestamps: [],
    }
  },

  // ── RPA States ──
  STATES: {
    IDLE: 'idle',
    RUNNING: 'running',
    PAUSED: 'paused',
    COMPLETED: 'completed',
    ERROR: 'error',
    WARMING_UP: 'warming_up',
  },

  // ── Log Levels ──
  LOG_LEVELS: {
    DEBUG: 'debug',
    INFO: 'info',
    SUCCESS: 'success',
    WARN: 'warn',
    ERROR: 'error',
  },

  // ── Message Modes ──
  MSG_MODES: {
    MANUAL: 'manual',
    TEMPLATE: 'template',
    AI: 'ai',
  },
};

// Freeze to prevent accidental modification
Object.freeze(LS_CONSTANTS);




