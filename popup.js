'use strict';

const main = document.getElementById('main');

// Check if active tab is ChatGPT
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  const isChatGPT =
    tab && tab.url &&
    (tab.url.includes('chatgpt.com') || tab.url.includes('chat.openai.com'));

  if (!isChatGPT) {
    main.innerHTML = `
      <div class="not-chatgpt">
        Open <a href="https://chatgpt.com" target="_blank">chatgpt.com</a>
        to use the History Marker panel.
      </div>`;
    return;
  }

  // Read current panel state from storage
  chrome.storage.local.get('chmPanelVisible', (res) => {
    const visible = res.chmPanelVisible !== false; // default true
    renderActive(tab.id, visible);
  });
});

function renderActive(tabId, visible) {
  main.innerHTML = `
    <div class="content">
      <div class="status">
        <div class="dot ${visible ? '' : 'inactive'}"></div>
        <span>Panel is ${visible ? 'visible' : 'hidden'} on this page</span>
      </div>
      <button class="toggle-btn" id="toggleBtn">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
        </svg>
        ${visible ? 'Hide Panel' : 'Show Panel'}
      </button>
    </div>
    <div class="instructions">
      <h2>How to use</h2>
      <div class="step">
        <div class="step-num">1</div>
        <span>Open any ChatGPT conversation</span>
      </div>
      <div class="step">
        <div class="step-num">2</div>
        <span>The bookmark panel appears on the right — each message is numbered</span>
      </div>
      <div class="step">
        <div class="step-num">3</div>
        <span>Click any bookmark to instantly jump to that message</span>
      </div>
    </div>`;

  document.getElementById('toggleBtn').addEventListener('click', () => {
    const newVisible = !visible;
    chrome.storage.local.set({ chmPanelVisible: newVisible });

    // Tell content script to toggle
    chrome.tabs.sendMessage(tabId, { type: 'CHM_TOGGLE', visible: newVisible });

    // Re-render popup with new state
    renderActive(tabId, newVisible);
  });
}
