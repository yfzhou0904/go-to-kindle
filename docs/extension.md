# Browser Extension

`extension/` is a Manifest V3 extension for Chromium browsers. It sends the page in the current tab to Kindle through the user's Gmail account. It shares the CLI's processing code by running the Go core as WebAssembly.

## First use

Open [Settings](assets/extension-settings.png), connect Gmail, and enter your Kindle email address. The field shows **Saved** after you leave it. The yellow **Setup required** banner lists missing steps. It turns green once Gmail is connected and a valid Kindle address is saved. Add the connected Gmail address to Amazon’s Approved Personal Document E-mail List. Open an article and click the extension. [Review the article](assets/extension-popup.png). Choose **Preview article** to read the HTML attachment locally before sending. Use **Back to editing** to change the title, dates, or images, or choose **Send to Kindle** directly. Kindle may reformat the article during conversion. Reading time is estimated at 225 words per minute.

## Flow

```text
Toolbar popup ── chrome.scripting ──> live DOM of the active tab (outerHTML + URL)
      │
      ▼
Go core (core.wasm): readability → image embedding → word count
      │
      ▼
Review: title, include dates, include images
      │
      ▼
Go core renders HTML + MIME message ──> Gmail API send ──> local history (OPFS)
```

The extension reads the live DOM without refetching the URL. It shares `retrieval/snapshot.js` with the CLI browser mode to remove hidden translations and other `display: none` subtrees from a clone. Everything after capture matches the CLI: the same extraction, image resizing, 100-word minimum, filename rules, HTML template, and attachment encoding.

## Go Core Boundary

`cmd/wasm/main.go` (built only for `js/wasm`) registers a global `goToKindle` object:

- `process(html, url, {excludeImages, mhtml})` returns a Promise with the title, word count, language, image count, and an `id`.
- `dateContext(id, sentMillis)` previews the date line.
- `render(id, title, includeDates, sentMillis)` returns only the HTML for the sandboxed preview.
- `render(id, title, includeDates, sentMillis, from, to)` returns the archive HTML and a complete RFC 5322 message built by `mail.BuildMessage`.
- `release(id)` frees the processed article.

With images enabled, the popup asks `chrome.pageCapture.saveAsMHTML` for the selected tab’s resources. The Go core indexes base64 image parts by Content-Location and resolves the browser’s selected responsive images locally. Only the live DOM snapshot supplies article text. The archive is temporary and never sent or saved in history. Missing images are skipped without network fallback.

## Modules

- `popup.js` captures the page, preserves title edits across image changes, and passes the rendered message to the worker.
- `background.js` handles Gmail upload and optional history even after the popup closes. The toolbar badge shows `…` while sending, `✓` when Gmail accepts the message, or `!` for a delivery or history error. Hover over the icon for details.
- `core.js`: loads `wasm/core.wasm` with Go's `wasm_exec.js`.
- `gmail.js`: OAuth through `chrome.identity.launchWebAuthFlow`, which works in all Chromium browsers. It requests the `gmail.send` and `email` scopes and sends the complete MIME message as base64url in the JSON `raw` field of Gmail’s `messages.send` API. This lets the worker read Gmail’s response without additional host permissions. Implicit-flow tokens last an hour and are renewed silently with `prompt=none`.
- `settings.js`: the Kindle address, the image preference, and the history toggle, all in `chrome.storage.sync`.
- `history.js`: sent articles stored in the Origin Private File System. The files are private to the extension and deleted on uninstall.
- `options.html`/`options.js`: account, settings, and history.

## Building

```bash
make extension-wasm   # compiles extension/wasm/core.wasm and copies wasm_exec.js and snapshot.js
make extension-test   # Node smoke test of the WASM core
make extension-zip    # bin/go-to-kindle-extension.zip for the Web Store
```

`extension/wasm/` is generated and ignored by git. To load the extension during development, open `chrome://extensions`, enable Developer mode, and choose **Load unpacked** on `extension/`.

For the optional browser regression test, install `playwright-core` locally and set `TEST_EXTENSION_CHROME` to a Chromium executable that supports loading unpacked extensions before running `make extension-test`. The test uses a temporary profile and simulates Gmail without sending mail.

## Google OAuth Setup

1. In Google Cloud Console, enable the Gmail API and configure the OAuth consent screen with the scopes `gmail.send` and `email`.
2. Create an OAuth client of type **Web application**. Add the redirect URI shown under **Developer info** on the settings page (`https://<extension-id>.chromiumapp.org/`).
3. Put the client ID in `extension/config.js`.

The extension ID must stay stable for the redirect URI to keep working. Unpacked builds get a path-derived ID unless the manifest has a `key`. The Web Store assigns a permanent ID on first upload, so register that ID's redirect URI as well.

## Web Store Checklist

- `gmail.send` is a sensitive scope. Until Google verifies the app, at most 100 test users (added in the consent screen) can sign in.
- Serve [site/](../site/) as a static root at `https://go-to-kindle.yfzhou.fyi/`. Check that it serves the homepage, `/privacy/`, and `/terms/` without redirecting to the blog before using these URLs in Google Auth Platform. Use `site/logo.png` for branding. Use the [scope justification and recording guide](oauth-verification.md) for verification.
- The store listing must justify `pageCapture` (already loaded images), `scripting`/`activeTab` (reading the current page), and `identity` (Gmail sign-in).

## Limits

- Chrome blocks script access to `chrome://` pages, the Web Store, and other extensions' pages.
- Keep the browser running during delivery. Chrome can stop a worker during a slow upload. If the result is unclear, check Gmail Sent before retrying.
- Lazy images may be missing until you scroll them into view and reopen the popup. If capture fails or the archive exceeds 64 MiB, the popup warns you and continues without archived images.
- History uses the browser’s normal storage quota. A history error after Gmail accepts the message shows a badge warning. Free space in Settings without resending the article.
- `core.wasm` is about 22 MB uncompressed (about 5 MB compressed).

Related: [Processing](processing.md), [Delivery](delivery.md), [Architecture](architecture.md).

## Store screenshots

Run `make store-images` from the repository root with Go 1.26+, Node.js 22+ and npm.
The first run downloads Playwright and Chromium. Run on macOS for Mac typography.
The [generator](../scripts/store-images.mjs) opens a temporary extension copy in a fresh
profile with a sample article and simulated account. It never sends mail.
Review the two 1280 × 800 PNGs in `bin/store-images/` before uploading them
alongside the [store description](store-description.txt).
