# TV4 Play: English subtitles

> [!WARNING]
> **Installing browser extensions from strangers is risky, and that includes this one.**
> An extension can read and change the pages it has access to, and a later version
> can do more than the one you checked. This one is not from the Chrome Web Store,
> so nobody has reviewed it for you.
>
> Read the code first (it is short), and install it in a **separate browser that you
> use only for this streaming**. See below.

Translates Swedish subtitles on [tv4play.se](https://www.tv4play.se/) to English,
using Chrome's built-in translator. There is no API key and no cost. Translation
runs on your computer, and the extension itself sends nothing anywhere.

Unofficial: not connected to TV4.

## 1. Set up a separate browser

A separate browser keeps the extension away from your email, bank and other accounts.

| Your main browser | Install for streaming |
| --- | --- |
| Chromium, Firefox, Safari, Edge, Brave... | [Chrome](https://www.google.com/chrome/) |
| Chrome | [Chromium](https://www.chromium.org/getting-involved/download-chromium/), or [Chrome Beta](https://www.google.com/chrome/beta/) if Chromium does not work |

**Chromium may not work.** Many builds lack Chrome's built-in translator, the
component for playing protected video, or both. This extension has only been used
in Chrome. Chrome Beta installs next to normal Chrome and keeps its own data.

In the streaming browser:

- Sign in to TV4 Play and nothing else.
- Do not turn on browser sync or import passwords from your main browser.
- Do not use it for email, banking, shopping or work.

## 2. Install the extension

You need a desktop computer and version 138 or newer of the browser.

1. Download this folder and keep it somewhere permanent. The browser loads the
   extension from it, so moving or deleting it breaks the extension.
2. In the **streaming browser**, open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder that contains `manifest.json`.

### What you should see

- A card named **TV4 Play: English subtitles** on `chrome://extensions`, switched
  on, with no **Errors** button.
- The extension in the toolbar's puzzle-piece menu. Pin it to keep it visible.
- A small menu with **English** selected when you click it.

If TV4 Play was already open, refresh that tab.

## 3. Watch

1. Open something on TV4 Play and set **Undertexter** to **Svenska**. The extension
   translates the Swedish subtitles, so they must be on.
2. The first time, click **Click to download Swedish → English translation** at the
   top right and wait for it to finish.
3. Subtitles now appear in English. For example, "Han är amerikan." becomes
   something like "He is American."
4. To change what is shown, click the extension's icon: **English** (default),
   **Swedish + English** or **Off**.

## If it does not work

- **No English:** check that Swedish subtitles are on, then refresh the page.
- **"Not available in this browser" or "need desktop Chrome 138 or newer":** the
  browser has no built-in translator. Use Chrome or Chrome Beta.
- **The video does not play:** the browser may not support protected video. Use
  Chrome or Chrome Beta.
- **Odd translations:** slang and idioms can come out too literal.

## What it can access

- Pages on `www.tv4play.se`, to read and replace subtitles.
- Browser storage, to remember the chosen mode.

You can check this in `manifest.json`.

## Development

- `text.js`: joins subtitles into sentences and splits the English back
- `content.js`: reads and rewrites the player's subtitles, runs the translator
- `popup.html`, `popup.js`: the mode menu

After a change, reload the extension in `chrome://extensions` and refresh the TV4
tab. Run the tests with `node --test`.
