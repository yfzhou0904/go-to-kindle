import { sendRawMessage } from "./gmail.js";
import { saveToHistory } from "./history.js";

async function status(text, title) {
  await Promise.all([
    chrome.action.setBadgeText({ text }),
    chrome.action.setTitle({ title }),
  ]).catch(console.warn);
}

async function deliver({ from, message, archive }) {
  await status("…", "Sending to Kindle");
  try {
    await sendRawMessage(message, from);
  } catch (err) {
    await status("!", err.message);
    return { ok: false, error: err.message };
  }

  // Never suggest resending a message Gmail already accepted.
  if (archive) {
    try {
      await saveToHistory(archive.filename, archive.html, new Date(archive.sentAt));
    } catch (err) {
      const reason = err.name === "QuotaExceededError"
        ? "Browser storage is full. Delete old sent articles in Settings to free space."
        : err.message;
      await status("!", `Sent, but history could not be saved: ${reason}`);
      return { ok: true };
    }
  }
  await status("✓", "Sent through Gmail");
  return { ok: true };
}

let sending = false;
chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (request.type !== "send" || sender.url !== chrome.runtime.getURL("popup.html")) return;
  if (sending) {
    respond({ ok: false, error: "A send is already in progress." });
    return;
  }
  sending = true;
  deliver(request).then((result) => {
    sending = false;
    respond(result);
  });
  return true;
});
