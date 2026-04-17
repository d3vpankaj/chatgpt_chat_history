# ChatGPT History Marker

A Chrome extension that adds a numbered bookmark panel to ChatGPT, letting you instantly jump to any message in a long conversation.

## Features

- Sidebar panel listing all your messages, numbered in order
- Click any bookmark to scroll directly to that message with a highlight effect
- Toggle the panel on/off via the extension popup or the floating button
- Persists panel visibility preference across sessions
- Works on both `chatgpt.com` and `chat.openai.com`

## Setup

### Requirements

- Google Chrome (or any Chromium-based browser)
- No build step required — plain HTML/CSS/JS

### Install as an unpacked extension

1. Clone or download this repository to your machine.

2. Open Chrome and navigate to `chrome://extensions`.

3. Enable **Developer mode** using the toggle in the top-right corner.

4. Click **Load unpacked** and select the project folder (`gpt_chat_history_marker/`).

5. The extension icon will appear in the Chrome toolbar.

## Usage

1. Navigate to [chatgpt.com](https://chatgpt.com) and open any conversation.
2. A **Bookmarks** panel appears on the right side listing each of your messages.
3. Click any numbered item to jump to that message instantly.
4. Use the floating bookmark button or click the extension icon in the toolbar to **show/hide** the panel.

## Project Structure

```
gpt_chat_history_marker/
├── manifest.json   # Extension manifest (MV3)
├── content.js      # Injects the bookmark panel into ChatGPT
├── styles.css      # Panel styles
├── popup.html      # Toolbar popup UI
└── popup.js        # Popup logic — toggle panel, show status
```

## Updating the Extension

After making code changes, go to `chrome://extensions` and click the **refresh icon** on the extension card, then reload the ChatGPT tab.
