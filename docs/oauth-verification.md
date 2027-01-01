# Go to Kindle OAuth verification

## Scope justification for Google Auth Platform

Go to Kindle lets users send a web article to their own Kindle for offline reading. The extension prepares an HTML attachment locally. When the user clicks Send to Kindle, it calls Gmail API users.messages.send once to send the attachment from the connected Gmail account to the configured Kindle email address. The gmail.send scope is the narrowest permission that supports this operation. An email address alone cannot authorize sending. The extension does not read mail, manage drafts, or modify existing messages. It uses the email scope to display the connected address, help users approve that sender on Amazon, and verify that the sending account matches the account connected when the user reviewed the article.

## Prepare the recording

Use the extension build and OAuth client being submitted. Use a dedicated Google account with no unrelated mail, signed in to Google before recording. If the app is in Testing, add this account as a test user. Sign out of the extension and check [Google connections](https://myaccount.google.com/connections) for a previous grant. Remove the test account’s grant for Go to Kindle if necessary so the full consent screen appears.

Use a Kindle address you control and approve the test sender in Amazon settings. Open a public article of at least 100 words and Gmail Sent in separate tabs. Pin the extension, silence notifications, and close unrelated windows. On macOS, press Shift–Command–5 and record the entire screen so the separate OAuth window is visible. Keep passwords, tokens, and private messages out of the recording.

## Suggested narration and shots

Allow extra time for the reviewer to read each permission. Do not cut or obscure the consent flow.

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:10 | Open the extension settings with the name and logo visible. | “Go to Kindle turns a web article into a document I can read offline on my Kindle.” |
| 0:10–0:35 | Click Sign in with Google. Select the test account. Show each consent screen in English. Expand the permissions, scroll through them and grant access. | “I’m connecting Gmail. The extension uses my email address to identify the sender. I’m granting permission to send email on my behalf. The extension can’t read my inbox.” |
| 0:35–0:50 | Show the signed-in address, the Kindle email field and Amazon’s approved sender instructions. | “This is the Gmail address I approved on Amazon. I enter my Kindle email address here as the destination.” |
| 0:50–1:05 | Open the article and click the extension. Edit the title to “Weekend reading demo” and show the destination. | “My browser prepares the article locally. I can change its title and choose whether to include images and dates.” |
| 1:05–1:15 | Click Send to Kindle once and show the success message. | “When I click Send to Kindle, the extension uses gmail.send to send one email with the article attached.” |
| 1:15–1:30 | In Gmail Sent, open the matching message and show the title and HTML attachment. | “Here’s the message I just sent. I opened Gmail myself to show the result. The extension has no permission to read this folder.” |

## YouTube submission

**Title** — Go to Kindle | Google OAuth verification demo | Gmail send permission

**Description** — This walkthrough shows Google sign-in, consent for email and gmail.send, Kindle address setup, local article preparation and one user-initiated Gmail delivery. It ends with the resulting HTML attachment in Gmail Sent.

- [Homepage](https://go-to-kindle.yfzhou.fyi/)
- [Privacy policy](https://go-to-kindle.yfzhou.fyi/privacy/)
- [Terms of Service](https://go-to-kindle.yfzhou.fyi/terms/)

Upload to YouTube as **Unlisted**. Anyone with the link can watch it. Check playback in a signed-out window before pasting the watch URL into Google Auth Platform.

See Google’s [demo requirements](https://support.google.com/cloud/answer/13804565?hl=en), [sensitive scope verification guide](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) and [Gmail send method](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send).
