---
title: Go to Kindle — Privacy Policy
---

# Privacy Policy

_Last updated: December 6, 2026_

The Go to Kindle browser extension sends the web page you are viewing to your Kindle by email. This policy explains what data it uses.

## What the extension accesses

- **The current page.** When you click the toolbar button, the extension reads the page in the active tab so it can extract the article. It reads only that tab, and only when you click.
- **Images in the article.** If image embedding is on, the extension downloads the article's images so it can include them.
- **Your Google account.** With your permission, the extension uses the `gmail.send` scope to send one email per article from your Gmail account to the Kindle address you configured. It uses the `email` scope only to show which account is signed in. It cannot read, modify, or delete your email.

## Where data goes

- Articles are sent through the Gmail API directly from your browser to your own Kindle address. No other server is involved. The developer runs no backend and receives none of your data.
- Settings (your Kindle address and preferences) are stored in your browser's extension storage. If browser sync is enabled, they sync through your browser vendor.
- Sent articles can optionally be kept as files in the extension's private browser storage. They never leave your device and are deleted when you uninstall the extension. You can turn this off or delete individual items in Settings.
- The Google access token is stored locally and can be revoked at any time by signing out or at <https://myaccount.google.com/permissions>.

## Google API Services

The extension's use of information received from Google APIs complies with the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. Data from Google APIs is used only to send articles you explicitly choose to send. It is not sold, used for advertising, or shared with anyone.

## Contact

Questions: open an issue at <https://github.com/yfzhou0904/go-to-kindle/issues>.
