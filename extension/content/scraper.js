/**
 * InstaLeads Pro — DOM Scraper
 * 
 * Extracts public profile data from Instagram's DOM.
 * Uses multiple selector strategies for resilience.
 * 
 * v1.1 — Fixed selectors for current Instagram DOM structure.
 *         Uses href-based selectors for followers/following links
 *         and text-content matching for stat counts.
 */

const ILScraper = (() => {

  /**
   * Scrapes profile data from the current profile page.
   * @returns {Object} Profile data object
   */
  function scrapeProfile() {
    ILLogger.info('Iniciando scraping de perfil...');

    const data = {
      username: _scrapeUsername(),
      fullName: _scrapeFullName(),
      bio: _scrapeBio(),
      avatarUrl: _scrapeAvatar(),
      postsCount: _scrapePostsCount(),
      followersCount: _scrapeFollowersCount(),
      followingCount: _scrapeFollowingCount(),
      websiteUrl: _scrapeWebsite(),
      isVerified: _isVerified(),
      isPrivate: _isPrivate(),
      profileUrl: window.location.href,
      scrapedAt: new Date().toISOString(),
    };

    ILLogger.success(`Perfil extraído: @${data.username} | ${ILUtils.formatNumber(data.followersCount)} seguidores`);
    return data;
  }

  function _scrapeUsername() {
    // Strategy 1: From URL (most reliable)
    const fromUrl = ILUtils.extractUsernameFromPath(window.location.pathname);
    if (fromUrl) return fromUrl;

    // Strategy 2: From header h2 (Instagram uses h2 for username)
    const h2 = document.querySelector('header h2');
    if (h2) return h2.textContent.trim();

    // Strategy 3: From header h1
    const h1 = document.querySelector('header h1');
    if (h1) return h1.textContent.trim();

    // Strategy 4: From title
    const title = document.title;
    const match = title.match(/@([a-zA-Z0-9._]+)/);
    if (match) return match[1];

    // Strategy 5: From title (alternative format: "Username • Instagram")
    const titleMatch = title.match(/^(.+?)\s*[•·|]/);
    if (titleMatch) {
      const candidate = titleMatch[1].trim().replace(/\(.*\)/, '').trim();
      if (/^[a-zA-Z0-9._]+$/.test(candidate)) return candidate;
    }

    return null;
  }

  function _scrapeFullName() {
    const header = document.querySelector('header');
    if (!header) return null;

    // Strategy 1: Look for span with dir="auto" that is NOT inside stats/links
    const spans = header.querySelectorAll('span[dir="auto"]');
    for (const span of spans) {
      const text = span.textContent.trim();
      if (!text || text.length === 0) continue;
      // Skip if it looks like a username (starts with @)
      if (text.startsWith('@')) continue;
      // Skip numbers
      if (/^\d/.test(text)) continue;
      // Skip if inside a link (followers/following)
      if (span.closest('a')) continue;
      // Skip if inside the stats li
      if (span.closest('li')) continue;
      // Skip if it contains stat keywords
      if (/^(publicacion|seguidor|seguido|follower|following|post)/i.test(text)) continue;
      return text;
    }

    // Strategy 2: Look for an h1 element in the header
    const h1 = header.querySelector('h1');
    if (h1) {
      const text = h1.textContent.trim();
      const username = _scrapeUsername();
      if (text && text !== username) return text;
    }

    return null;
  }

  function _scrapeBio() {
    const header = document.querySelector('header');
    if (!header) return null;

    // Strategy 1: Find spans with dir="auto" that look like bio text
    // Bio spans are typically NOT inside links and NOT stat-related
    const allSpans = header.querySelectorAll('span[dir="auto"]');
    const bioTexts = [];
    const username = _scrapeUsername();
    const fullName = _scrapeFullName();

    for (const span of allSpans) {
      const text = span.textContent.trim();
      if (!text || text.length < 3) continue;
      // Skip username
      if (text === username || text === `@${username}`) continue;
      // Skip full name (already captured)
      if (text === fullName) continue;
      // Skip if inside a link
      if (span.closest('a[href*="/followers"], a[href*="/following"]')) continue;
      // Skip stat text
      if (/^\d+[.,]?\d*[KMBkmb]?\s*(publicacion|seguidor|seguido|follower|following|post)/i.test(text)) continue;
      // Skip if it's a single number
      if (/^[\d,.]+[KMBkmb]?$/.test(text)) continue;
      // This looks like bio content
      if (!bioTexts.includes(text)) {
        bioTexts.push(text);
      }
    }

    // Strategy 2: Look for the bio section below the header stats
    // Instagram often puts bio in a div after the stats section
    const sections = header.querySelectorAll('section');
    for (const section of sections) {
      const divs = section.querySelectorAll(':scope > div');
      for (const div of divs) {
        // Skip if this div contains the stats
        if (div.querySelector('a[href*="/followers/"]')) continue;
        const spans = div.querySelectorAll('span');
        for (const span of spans) {
          const text = span.textContent.trim();
          if (text && text.length > 10 && !bioTexts.includes(text) && text !== fullName) {
            // Check it's not a stat
            if (!/^\d+[.,]?\d*[KMBkmb]?\s*(publicacion|seguidor|seguido)/i.test(text)) {
              bioTexts.push(text);
            }
          }
        }
      }
    }

    return bioTexts.length > 0 ? bioTexts.join('\n') : null;
  }

  function _scrapeAvatar() {
    // Strategy 1: Header image with alt text containing username or photo keywords
    const headerImgs = document.querySelectorAll('header img');
    for (const img of headerImgs) {
      const src = img.src || '';
      // Skip tiny icons, look for profile pictures (usually from CDN)
      if (src.includes('cdninstagram') || src.includes('fbcdn')) {
        return src;
      }
    }

    // Strategy 2: Any img in header with reasonable size
    const img = document.querySelector('header img');
    if (img) return img.src;

    return null;
  }

  /**
   * Scrapes followers count using multiple strategies.
   * Instagram uses <a href="/username/followers/"> with nested <span> for the count.
   */
  function _scrapeFollowersCount() {
    // Strategy 1: Find the followers link by href pattern
    const username = _scrapeUsername();
    const selectors = [
      `a[href="/${username}/followers/"]`,
      `a[href*="/followers/"]`,
      `a[href$="/followers/"]`,
    ];

    for (const sel of selectors) {
      const link = document.querySelector(sel);
      if (link) {
        // The count is in a nested span, or the span has a title attribute with the full number
        const spanWithTitle = link.querySelector('span[title]');
        if (spanWithTitle) {
          return ILUtils.parseFormattedNumber(spanWithTitle.getAttribute('title'));
        }
        // Look for the first span with a number
        const spans = link.querySelectorAll('span');
        for (const span of spans) {
          const text = span.textContent.trim();
          if (/^[\d,.]+[KMBkmb]?$/.test(text)) {
            return ILUtils.parseFormattedNumber(text);
          }
        }
        // Fallback: extract number from the full text
        const fullText = link.textContent.trim();
        const numMatch = fullText.match(/([\d,.]+[KMBkmb]?)/);
        if (numMatch) return ILUtils.parseFormattedNumber(numMatch[1]);
      }
    }

    // Strategy 2: Find by text content "seguidores" or "followers"
    return _findStatByText(['seguidores', 'followers']);
  }

  /**
   * Scrapes following count.
   */
  function _scrapeFollowingCount() {
    const username = _scrapeUsername();
    const selectors = [
      `a[href="/${username}/following/"]`,
      `a[href*="/following/"]`,
      `a[href$="/following/"]`,
    ];

    for (const sel of selectors) {
      const link = document.querySelector(sel);
      if (link) {
        const spanWithTitle = link.querySelector('span[title]');
        if (spanWithTitle) {
          return ILUtils.parseFormattedNumber(spanWithTitle.getAttribute('title'));
        }
        const spans = link.querySelectorAll('span');
        for (const span of spans) {
          const text = span.textContent.trim();
          if (/^[\d,.]+[KMBkmb]?$/.test(text)) {
            return ILUtils.parseFormattedNumber(text);
          }
        }
        const fullText = link.textContent.trim();
        const numMatch = fullText.match(/([\d,.]+[KMBkmb]?)/);
        if (numMatch) return ILUtils.parseFormattedNumber(numMatch[1]);
      }
    }

    return _findStatByText(['seguidos', 'siguiendo', 'following']);
  }

  /**
   * Scrapes posts count.
   * Posts are NOT always inside a link — sometimes just text in a <li> or <span>.
   */
  function _scrapePostsCount() {
    // Strategy 1: Find the UL/LI with stats and get first item
    const headerUl = document.querySelector('header ul');
    if (headerUl) {
      const firstLi = headerUl.querySelector('li');
      if (firstLi) {
        const spans = firstLi.querySelectorAll('span');
        for (const span of spans) {
          const text = span.textContent.trim();
          if (/^[\d,.]+[KMBkmb]?$/.test(text)) {
            return ILUtils.parseFormattedNumber(text);
          }
        }
        // Extract number from full text
        const fullText = firstLi.textContent.trim();
        const numMatch = fullText.match(/([\d,.]+[KMBkmb]?)/);
        if (numMatch) return ILUtils.parseFormattedNumber(numMatch[1]);
      }
    }

    // Strategy 2: Text content matching
    return _findStatByText(['publicaciones', 'publicación', 'posts', 'post']);
  }

  /**
   * Generic helper: finds a stat number by looking for text content
   * containing a keyword (e.g., "seguidores", "following").
   */
  function _findStatByText(keywords) {
    const header = document.querySelector('header');
    if (!header) return 0;

    // Search all spans in the header section
    const allSpans = header.querySelectorAll('span');
    for (const span of allSpans) {
      const text = span.textContent.trim().toLowerCase();
      for (const keyword of keywords) {
        if (text.includes(keyword)) {
          // Found the stat text. Extract the number.
          // The number might be in a child span or in the parent
          const numMatch = text.match(/([\d,.]+[KMBkmb]?)/);
          if (numMatch) return ILUtils.parseFormattedNumber(numMatch[1]);

          // Check sibling or parent spans
          const parent = span.parentElement;
          if (parent) {
            const parentText = parent.textContent.trim();
            const parentMatch = parentText.match(/([\d,.]+[KMBkmb]?)/);
            if (parentMatch) return ILUtils.parseFormattedNumber(parentMatch[1]);
          }
        }
      }
    }

    // Strategy: meta description tag
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      const content = metaDesc.getAttribute('content') || '';
      for (const keyword of keywords) {
        const regex = new RegExp(`([\\d,.]+[KMB]?)\\s+${keyword}`, 'i');
        const match = content.match(regex);
        if (match) return ILUtils.parseFormattedNumber(match[1]);
      }
    }

    return 0;
  }

  function _scrapeWebsite() {
    // Strategy 1: External link in header (rel attribute)
    const link = document.querySelector('header a[rel*="nofollow"], header a[rel*="noopener"]');
    if (link && !link.href.includes('instagram.com')) {
      return link.href || link.textContent.trim();
    }

    // Strategy 2: Look for a link that points to an external domain
    const headerLinks = document.querySelectorAll('header a[href]');
    for (const a of headerLinks) {
      const href = a.href;
      if (href && !href.includes('instagram.com') && !href.includes('facebook.com') && href.startsWith('http')) {
        return href;
      }
    }

    return null;
  }

  function _isVerified() {
    // Multiple strategies for the verified badge
    const selectors = [
      'header [aria-label*="erificad"]',   // "Verificado" (ES)
      'header [aria-label*="erified"]',     // "Verified" (EN)
      'header [title*="erificad"]',
      'header [title*="erified"]',
      'header svg[aria-label*="erificad"]',
      'header svg[aria-label*="erified"]',
    ];
    for (const sel of selectors) {
      if (document.querySelector(sel)) return true;
    }
    return false;
  }

  function _isPrivate() {
    const mainContent = document.querySelector('main[role="main"], main');
    if (mainContent) {
      const text = mainContent.textContent.toLowerCase();
      if (text.includes('esta cuenta es privada') || text.includes('this account is private')) {
        return true;
      }
    }
    return false;
  }

  /**
   * Scrapes usernames from a followers or following modal.
   * Returns rich objects with username and profile URL.
   * 
   * @param {number} maxCount - Max usernames
   * @param {Function} onProgress - Progress callback (current, total)
   * @param {AbortSignal} signal - Abort signal
   * @returns {Promise<Object[]>} Array of { username, profileUrl }
   */
  async function scrapeFollowerList(maxCount = 500, onProgress = null, signal = null) {
    ILLogger.info(`Iniciando extracción de lista (máx: ${maxCount})...`);

    const usersMap = new Map(); // username → { username, profileUrl }
    let lastCount = 0;
    let staleCount = 0;
    const MAX_STALE_ROUNDS = 5;

    // Find the dialog
    const dialog = document.querySelector('div[role="dialog"]');
    if (!dialog) {
      ILLogger.error('No se encontró el diálogo de seguidores/seguidos');
      return [];
    }

    // Find the scrollable container
    let scrollContainer = null;
    const divs = dialog.querySelectorAll('div');
    for (const div of divs) {
      const style = window.getComputedStyle(div);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && div.scrollHeight > div.clientHeight) {
        scrollContainer = div;
        break;
      }
    }
    if (!scrollContainer) scrollContainer = dialog;

    // Extract usernames from visible items
    function extractVisible() {
      // Look for links that point to user profiles
      const links = dialog.querySelectorAll('a[href]');
      for (const link of links) {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('/') || href === '/') continue;

        // Extract username from href (remove slashes)
        const username = href.replace(/\//g, '').trim();
        if (!username || username.length === 0 || username.length > 30) continue;
        if (IL_CONSTANTS.CONTEXT.RESERVED_PATHS.includes(username.toLowerCase())) continue;

        // Skip if it's not a username pattern
        if (!/^[a-zA-Z0-9._]+$/.test(username)) continue;

        // Skip if already collected
        if (usersMap.has(username)) continue;

        usersMap.set(username, {
          username,
          profileUrl: `https://www.instagram.com/${username}/`,
          dmUrl: null, // Will be populated when visiting the profile
          source: 'follower_list',
          extractedAt: new Date().toISOString(),
        });
      }
    }

    // Initial extraction
    extractVisible();

    // Scroll and extract loop
    while (usersMap.size < maxCount && staleCount < MAX_STALE_ROUNDS) {
      if (signal?.aborted) {
        ILLogger.warn('Extracción cancelada por el usuario');
        break;
      }

      await ILUtils.simulateScroll(scrollContainer, 400, 'down');
      await ILUtils.randomDelay(
        IL_CONSTANTS.DELAYS.SCROLL_PAUSE_MIN,
        IL_CONSTANTS.DELAYS.SCROLL_PAUSE_MAX
      );

      extractVisible();

      if (onProgress) {
        onProgress(usersMap.size, maxCount);
      }

      if (usersMap.size === lastCount) {
        staleCount++;
        ILLogger.debug(`Sin nuevos usuarios (intento ${staleCount}/${MAX_STALE_ROUNDS})`);
        await ILUtils.sleep(1500);
      } else {
        staleCount = 0;
        lastCount = usersMap.size;
      }
    }

    const result = Array.from(usersMap.values()).slice(0, maxCount);
    ILLogger.success(`Extracción completada: ${result.length} usuarios obtenidos`);
    return result;
  }

  /**
   * Scrapes visible posts from a profile grid.
   */
  function scrapePostsGrid() {
    ILLogger.info('Extrayendo publicaciones visibles...');

    const posts = [];
    const postLinks = document.querySelectorAll('article a[href*="/p/"], main a[href*="/p/"]');

    postLinks.forEach(link => {
      const href = link.getAttribute('href');
      const img = link.querySelector('img');

      posts.push({
        url: href ? `https://www.instagram.com${href}` : null,
        postId: href ? href.match(/\/p\/([^/]+)/)?.[1] : null,
        thumbnail: img?.src || null,
        alt: img?.alt || null,
      });
    });

    ILLogger.info(`${posts.length} publicaciones extraídas del grid`);
    return posts;
  }

  /**
   * Exports scraped profiles as CSV
   */
  function exportProfilesCSV(profiles) {
    const headers = [
      'username', 'fullName', 'bio', 'followersCount',
      'followingCount', 'postsCount', 'websiteUrl',
      'isVerified', 'isPrivate', 'profileUrl', 'scrapedAt'
    ];

    const csv = ILUtils.toCSV(profiles, headers);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    ILUtils.downloadFile(csv, `instaleads_perfiles_${timestamp}.csv`, 'text/csv');
    ILLogger.success(`Exportación CSV: ${profiles.length} perfiles`);
  }

  /**
   * Exports extracted follower/following list as CSV
   */
  function exportFollowerListCSV(users) {
    const headers = ['username', 'profileUrl', 'source', 'extractedAt'];
    const csv = ILUtils.toCSV(users, headers);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    ILUtils.downloadFile(csv, `instaleads_lista_${timestamp}.csv`, 'text/csv');
    ILLogger.success(`Exportación CSV: ${users.length} usuarios`);
  }

  // Keep backward compat
  function exportAsCSV(profiles) {
    return exportProfilesCSV(profiles);
  }

  return {
    scrapeProfile,
    scrapeFollowerList,
    scrapePostsGrid,
    exportAsCSV,
    exportProfilesCSV,
    exportFollowerListCSV,
  };

})();
