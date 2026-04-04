/**
 * Leadstagram Pro — Context Detector
 * 
 * Detects the current Instagram page context by analyzing
 * the URL path and DOM elements.
 */

const LSContextDetector = (() => {

  let _currentContext = null;
  let _lastPathname = null;
  let _observer = null;
  let _listeners = [];

  /**
   * Context types enum
   */
  const TYPES = {
    PROFILE: 'profile',
    FOLLOWERS: 'followers',
    FOLLOWING: 'following',
    POST: 'post',
    REEL: 'reel',
    DM: 'dm',
    FEED: 'feed',
    EXPLORE: 'explore',
    STORIES: 'stories',
    UNKNOWN: 'unknown',
  };

  /**
   * Analyzes the current page and returns context object
   */
  function detect() {
    const pathname = window.location.pathname;

    // Check for DM page
    if (LS_CONSTANTS.CONTEXT.DM.test(pathname)) {
      return { type: TYPES.DM, pathname };
    }

    // Check for Post page
    const postMatch = pathname.match(LS_CONSTANTS.CONTEXT.POST);
    if (postMatch) {
      return { type: TYPES.POST, postId: postMatch[1], pathname };
    }

    // Check for Reel
    const reelMatch = pathname.match(LS_CONSTANTS.CONTEXT.REEL);
    if (reelMatch) {
      return { type: TYPES.REEL, reelId: reelMatch[1], pathname };
    }

    // Check for Stories
    if (LS_CONSTANTS.CONTEXT.STORIES.test(pathname)) {
      return { type: TYPES.STORIES, pathname };
    }

    // Check for Explore
    if (LS_CONSTANTS.CONTEXT.EXPLORE.test(pathname)) {
      return { type: TYPES.EXPLORE, pathname };
    }

    // Check for Feed (root)
    if (pathname === '/' || pathname === '') {
      return { type: TYPES.FEED, pathname };
    }

    // Check for modal overlays (followers/following)
    const modalContext = _detectModal();
    if (modalContext) {
      const username = LSUtils.extractUsernameFromPath(pathname);
      return { ...modalContext, username, pathname };
    }

    // Check for profile
    const username = LSUtils.extractUsernameFromPath(pathname);
    if (username) {
      return { type: TYPES.PROFILE, username, pathname };
    }

    return { type: TYPES.UNKNOWN, pathname };
  }

  /**
   * Checks if a followers/following modal is currently open
   */
  function _detectModal() {
    const dialog = document.querySelector(LS_CONSTANTS.SELECTORS.MODAL.DIALOG);
    if (!dialog) return null;

    // Check dialog title/header text for "Seguidores" or "Seguidos"
    const headerTexts = dialog.querySelectorAll('h1, h2, span[dir="auto"]');
    for (const el of headerTexts) {
      const text = el.textContent.toLowerCase().trim();
      if (text.includes('seguidores') || text.includes('followers')) {
        return { type: TYPES.FOLLOWERS };
      }
      if (text.includes('seguidos') || text.includes('siguiendo') || text.includes('following')) {
        return { type: TYPES.FOLLOWING };
      }
    }

    // Fallback: check the URL hash or search params
    const url = window.location.href;
    if (url.includes('followers') || url.includes('seguidores')) {
      return { type: TYPES.FOLLOWERS };
    }
    if (url.includes('following') || url.includes('seguidos')) {
      return { type: TYPES.FOLLOWING };
    }

    return null;
  }

  /**
   * Gets the current context (cached, updated on navigation)
   */
  function getContext() {
    return _currentContext || detect();
  }

  /**
   * Registers a listener for context changes
   */
  function onChange(callback) {
    _listeners.push(callback);
    return () => {
      _listeners = _listeners.filter(l => l !== callback);
    };
  }

  /**
   * Notify listeners of context change
   */
  function _notifyChange(oldContext, newContext) {
    _listeners.forEach(cb => {
      try { cb(newContext, oldContext); } catch (e) { /* ignore */ }
    });
  }

  /**
   * Check for context changes and notify
   */
  function _checkForChanges() {
    const newContext = detect();
    const changed = !_currentContext
      || _currentContext.type !== newContext.type
      || _currentContext.username !== newContext.username
      || _currentContext.postId !== newContext.postId;

    if (changed) {
      const old = _currentContext;
      _currentContext = newContext;
      LSLogger.info(`Contexto: ${_getContextLabel(newContext)}`);
      _notifyChange(old, newContext);
    }
  }

  /**
   * Returns a human-readable label for a context
   */
  function _getContextLabel(ctx) {
    switch (ctx.type) {
      case TYPES.PROFILE: return `Perfil de @${ctx.username}`;
      case TYPES.FOLLOWERS: return `Seguidores de @${ctx.username || '?'}`;
      case TYPES.FOLLOWING: return `Seguidos de @${ctx.username || '?'}`;
      case TYPES.POST: return `Publicación ${ctx.postId}`;
      case TYPES.REEL: return `Reel ${ctx.reelId}`;
      case TYPES.DM: return 'Mensajes Directos';
      case TYPES.FEED: return 'Feed principal';
      case TYPES.EXPLORE: return 'Explorar';
      case TYPES.STORIES: return 'Historias';
      default: return 'Página desconocida';
    }
  }

  /**
   * Starts monitoring for context changes.
   * Instagram is a SPA, so we need to detect URL changes
   * via popstate events and MutationObserver.
   */
  function startMonitoring() {
    // Initial detection
    _currentContext = detect();
    _lastPathname = window.location.pathname;

    LSLogger.info(`Contexto inicial: ${_getContextLabel(_currentContext)}`);

    // Listen for popstate (back/forward)
    window.addEventListener('popstate', () => {
      setTimeout(_checkForChanges, 300); // small delay for DOM update
    });

    // Listen for pushState/replaceState (SPA navigation)
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;

    history.pushState = function (...args) {
      originalPushState.apply(this, args);
      setTimeout(_checkForChanges, 300);
    };

    history.replaceState = function (...args) {
      originalReplaceState.apply(this, args);
      setTimeout(_checkForChanges, 300);
    };

    // MutationObserver as fallback for DOM changes (modals, etc.)
    _observer = new MutationObserver((mutations) => {
      // Only check if significant DOM changes occurred
      const significant = mutations.some(m =>
        m.addedNodes.length > 0 &&
        Array.from(m.addedNodes).some(n =>
          n.nodeType === 1 && (
            n.getAttribute('role') === 'dialog' ||
            n.querySelector?.('[role="dialog"]')
          )
        )
      );

      if (significant || window.location.pathname !== _lastPathname) {
        _lastPathname = window.location.pathname;
        setTimeout(_checkForChanges, 200);
      }
    });

    _observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  /**
   * Stops monitoring
   */
  function stopMonitoring() {
    if (_observer) {
      _observer.disconnect();
      _observer = null;
    }
  }

  /**
   * Public helper to get a readable context label
   */
  function getContextLabel(ctx) {
    return _getContextLabel(ctx || _currentContext);
  }

  return {
    TYPES,
    detect,
    getContext,
    getContextLabel,
    onChange,
    startMonitoring,
    stopMonitoring,
  };

})();




