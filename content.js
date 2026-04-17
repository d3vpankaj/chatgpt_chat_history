(function () {
  'use strict';

  const PANEL_ID   = 'chm-panel';
  const TOGGLE_ID  = 'chm-toggle';
  const PANEL_W    = 230; // px — must match CSS --chm-panel-w

  let panelVisible = true;
  let debounceTimer = null;
  let lastUrl = location.href;

  // ─── DOM helpers ─────────────────────────────────────────────────────────────

  function $(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ─── ChatGPT message detection ───────────────────────────────────────────────

  /**
   * Returns all conversation-turn article elements.
   * Tries multiple selectors to survive ChatGPT DOM changes.
   */
  function getMessages() {
    const byArticle = document.querySelectorAll(
      'article[data-testid^="conversation-turn"]'
    );
    if (byArticle.length) return Array.from(byArticle);

    const byTestId = document.querySelectorAll(
      '[data-testid^="conversation-turn"]'
    );
    if (byTestId.length) return Array.from(byTestId);

    // Last-resort: any element carrying a message-id
    return Array.from(document.querySelectorAll('[data-message-id]'));
  }

  /**
   * Returns 'user' or 'ai' for a message element.
   */
  function getRole(el) {
    // Preferred: explicit role attribute in the subtree
    const roleEl = el.querySelector('[data-message-author-role]');
    if (roleEl) {
      return roleEl.getAttribute('data-message-author-role') === 'user'
        ? 'user'
        : 'ai';
    }

    // Fallback: data-testid index (even = user, odd = ai in ChatGPT's turn order)
    const testId = el.getAttribute('data-testid') || '';
    const match  = testId.match(/conversation-turn-(\d+)/);
    if (match) {
      return parseInt(match[1], 10) % 2 === 0 ? 'user' : 'ai';
    }

    return 'ai';
  }

  /**
   * Extracts a short text preview from a message element.
   */
  function getPreview(el) {
    const candidates = [
      '[data-message-author-role] .markdown',
      '[data-message-author-role] [class*="prose"]',
      '[data-message-author-role] p',
      '[data-message-author-role]',
    ];

    for (const sel of candidates) {
      const node = el.querySelector(sel);
      if (node) {
        const text = node.textContent.trim().replace(/\s+/g, ' ');
        if (text.length > 2) {
          return text.length > 60 ? text.slice(0, 60) + '…' : text;
        }
      }
    }

    const fallback = el.textContent.trim().replace(/\s+/g, ' ');
    return fallback.length > 60 ? fallback.slice(0, 60) + '…' : fallback;
  }

  // ─── Scroll & highlight ──────────────────────────────────────────────────────

  /**
   * Walk up from el, collect every ancestor that can actually scroll
   * (scrollHeight > clientHeight AND overflow not hidden/visible).
   * Returns the innermost such container, or null.
   */
  function findScrollContainer(el) {
    let node = el.parentElement;
    while (node && node !== document.documentElement) {
      const style = window.getComputedStyle(node);
      const oy    = style.overflowY;
      const scrollable = oy === 'auto' || oy === 'scroll' || oy === 'overlay';
      const hasRoom    = node.scrollHeight > node.clientHeight;
      if (scrollable && hasRoom) {
        console.log('[CHM] scroll container found:', node.tagName, node.className.slice(0, 60));
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  /**
   * Scroll to a bookmarked user message by index.
   *
   * Always re-queries the DOM fresh — ChatGPT's React reconciler can remove
   * attributes we set, making stored references unreliable.
   */
  function scrollToMessage(idx) {
    // Re-query live DOM every time
    const allMessages  = getMessages();
    const userMessages = allMessages.filter(el => getRole(el) === 'user');
    const el           = userMessages[idx];

    console.log('[CHM] click idx=%d, found %d user msgs, el=%o', idx, userMessages.length, el);

    if (!el) return;

    const container = findScrollContainer(el);
    console.log('[CHM] container=%o', container);

    if (container) {
      // Prefer the inner user-content div over the outer article wrapper
      // so we land exactly on the user's text, not on surrounding padding.
      const innerEl = el.querySelector('[data-message-author-role="user"]') || el;
      const elRect  = innerEl.getBoundingClientRect();
      const cRect   = container.getBoundingClientRect();
      const target  = Math.max(0, container.scrollTop + (elRect.top - cRect.top) - 16);
      console.log('[CHM] scrollTop now=%d target=%d', container.scrollTop, target);

      // Set instantly — smooth can be cancelled by ChatGPT's own scroll handler.
      // Hold the position for 800 ms via rAF to beat ChatGPT's auto-scroll-to-bottom.
      container.scrollTop = target;
      const deadline = Date.now() + 800;
      const hold = () => {
        container.scrollTop = target;
        if (Date.now() < deadline) requestAnimationFrame(hold);
      };
      requestAnimationFrame(hold);
    } else {
      // No scrollable ancestor found — try window then scrollIntoView
      console.log('[CHM] no container, falling back to scrollIntoView');
      el.scrollIntoView({ block: 'start' });
    }

    // Highlight
    el.style.transition = 'background-color 0.2s ease';
    el.style.backgroundColor = 'rgba(124, 58, 237, 0.25)';
    setTimeout(() => {
      el.style.backgroundColor = '';
      setTimeout(() => { el.style.transition = ''; }, 300);
    }, 1200);
  }

  // ─── Panel UI ────────────────────────────────────────────────────────────────

  function buildPanel() {
    const existing = $(PANEL_ID);
    if (existing) return existing;

    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.innerHTML = `
      <div class="chm-header">
        <div class="chm-header-left">
          <svg class="chm-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
          </svg>
          <span class="chm-title">Bookmarks</span>
        </div>
        <span class="chm-badge" id="chm-count">0</span>
      </div>
      <div class="chm-list" id="chm-list">
        <div class="chm-empty">No messages yet</div>
      </div>
    `;
    document.body.appendChild(panel);

    // Single delegated listener on the stable list container.
    // Individual item listeners get wiped when rebuildList clears innerHTML;
    // this listener survives because it lives on the container itself.
    document.getElementById('chm-list').addEventListener('mousedown', (e) => {
      const item = e.target.closest('[data-chm-idx]');
      if (!item) return;
      e.preventDefault();
      e.stopPropagation();
      const idx = parseInt(item.getAttribute('data-chm-idx'), 10);
      scrollToMessage(idx);
    });

    return panel;
  }

  function buildToggle() {
    const existing = $(TOGGLE_ID);
    if (existing) return existing;

    const btn = document.createElement('button');
    btn.id       = TOGGLE_ID;
    btn.title    = 'Toggle Bookmarks Panel';
    btn.setAttribute('aria-label', 'Toggle ChatGPT History Marker panel');
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
      </svg>`;

    btn.addEventListener('click', togglePanel);
    document.body.appendChild(btn);
    return btn;
  }

  function togglePanel() {
    panelVisible = !panelVisible;
    applyPanelState();
    // Persist choice
    try {
      chrome.storage.local.set({ chmPanelVisible: panelVisible });
    } catch (_) {}
  }

  function applyPanelState() {
    const panel  = $(PANEL_ID);
    const toggle = $(TOGGLE_ID);
    if (!panel || !toggle) return;

    if (panelVisible) {
      panel.classList.remove('chm-hidden');
      toggle.style.right = PANEL_W + 'px';
      toggle.title = 'Hide Bookmarks';
    } else {
      panel.classList.add('chm-hidden');
      toggle.style.right = '0px';
      toggle.title = 'Show Bookmarks';
    }
  }

  // ─── List rebuild ────────────────────────────────────────────────────────────

  function rebuildList() {
    const listEl  = $('chm-list');
    const countEl = $('chm-count');
    if (!listEl) return;

    const messages = getMessages();
    listEl.innerHTML = '';

    // Keep only user messages
    const userMessages = messages.filter(el => getRole(el) === 'user');

    if (!userMessages.length) {
      listEl.innerHTML = '<div class="chm-empty">No messages yet</div>';
      if (countEl) countEl.textContent = '0';
      return;
    }

    if (countEl) countEl.textContent = userMessages.length;

    const fragment = document.createDocumentFragment();

    userMessages.forEach((el, i) => {
      const preview = getPreview(el);

      const item = document.createElement('div');
      item.className = 'chm-item chm-user';
      item.setAttribute('data-chm-idx', i);   // read by the delegated mousedown handler
      item.setAttribute('title', preview);
      item.innerHTML = `
        <div class="chm-num">${i + 1}</div>
        <div class="chm-body">
          <span class="chm-role">You</span>
          <span class="chm-preview">${escapeHtml(preview)}</span>
        </div>
      `;
      fragment.appendChild(item);
    });

    listEl.appendChild(fragment);
  }

  // ─── Debounced rebuild ───────────────────────────────────────────────────────

  function scheduleRebuild(delay = 350) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(rebuildList, delay);
  }

  // ─── Initialisation ──────────────────────────────────────────────────────────

  function init() {
    // Restore persisted visibility preference
    try {
      chrome.storage.local.get('chmPanelVisible', (res) => {
        if (typeof res.chmPanelVisible === 'boolean') {
          panelVisible = res.chmPanelVisible;
        }
        finishInit();
      });
    } catch (_) {
      finishInit();
    }
  }

  function finishInit() {
    buildPanel();
    buildToggle();
    applyPanelState();
    rebuildList();

    // Watch for new messages being streamed / added
    new MutationObserver(scheduleRebuild).observe(document.body, {
      childList: true,
      subtree: true,
    });

    // Watch for SPA navigation (new conversation loaded)
    new MutationObserver(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        scheduleRebuild(900); // give the new page time to render
      }
    }).observe(document, { childList: true, subtree: true });
  }

  // ─── Message listener (from popup) ──────────────────────────────────────────

  try {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === 'CHM_TOGGLE' && typeof msg.visible === 'boolean') {
        panelVisible = msg.visible;
        applyPanelState();
      }
    });
  } catch (_) {}

  // ─── Boot ────────────────────────────────────────────────────────────────────

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
