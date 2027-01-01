import { loadCore } from "./core.js";
import { getSettings, saveSettings, setupPrompt } from "./settings.js";
import { accountEmail } from "./gmail.js";

const $ = (id) => document.getElementById(id);
let page; // {html, url} captured from the tab
let article; // result of core.process
let settings;
let from; // Account shown in the review and verified by the worker before upload.
let titleEdited = false;

function show(section) {
  for (const s of document.querySelectorAll("body > section")) s.hidden = s.id !== section;
}

function fail(err) {
  const message = err?.message ?? String(err);
  const short = message.startsWith("article is too short");
  $("error-heading").textContent = short ? "Try a longer article"
    : !$("sending").hidden ? "Check your delivery" : "Couldn’t prepare this article";
  $("error-text").textContent = short ? "We couldn’t find enough article text on this page." : message;
  $("retry").hidden = short;
  show("error");
}

// Read the page exactly as the user sees it: the live DOM after scripts,
// logins and interactions, instead of refetching the URL.
async function capturePage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) {
    return null;
  }
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["wasm/snapshot.js"],
    });
    return { ...result, tabId: tab.id };
  } catch (err) {
    // Chrome also restricts some HTTPS pages, including the Web Store.
    if (/cannot access|extensions gallery|chrome web store/i.test(err.message)) return null;
    throw err;
  }
}

async function captureImages(tabId) {
  try {
    const blob = await chrome.pageCapture.saveAsMHTML({ tabId });
    // Bound the extra copies made when transferring a whole page to WASM.
    if (!blob || blob.size > 64 * 1024 * 1024) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

async function processPage() {
  if (!page) return show("empty");
  show("loading");
  $("loading-text").textContent = settings.excludeImages ? "Preparing article…" : "Preparing article and images…";
  const core = await loadCore();
  if (article) core.release(article.id);
  article = null;
  const { excludeImages } = settings;
  const mhtml = excludeImages ? null : await captureImages(page.tabId);
  article = await core.process(page.html, page.url, { excludeImages, mhtml });
  $("capture-note").hidden = excludeImages || (!!mhtml && !article.captureFailed);
  await showReview(core);
}

async function showReview(core) {
  const minutes = Math.ceil(article.wordCount / 225);
  $("metadata").textContent = `${article.wordCount.toLocaleString()} words · ${minutes} min read`;
  if (!titleEdited) $("title").value = article.title;
  $("include-images").checked = !settings.excludeImages;
  updateDatePreview(core);

  from = await accountEmail();
  const kindle = settings.kindleEmail;
  const prompt = setupPrompt(from, kindle);
  $("send-target").classList.toggle("notice", !!prompt);
  $("send-target").dataset.state = prompt ? "required" : "";
  $("send-target").textContent = prompt || `To ${kindle}`;
  $("send").hidden = $("send").disabled = !!prompt;
  $("setup").hidden = !prompt;
  show("review");

}

function updateDatePreview(core) {
  $("date-preview").textContent = $("include-dates").checked ? core.dateContext(article.id, Date.now()) : "";
}

async function togglePreview() {
  const frame = $("article-preview");
  const opening = frame.hidden;
  if (opening) {
    const core = await loadCore();
    const out = core.render(article.id, $("title").value, $("include-dates").checked, Date.now());
    if (out instanceof Error) throw out;
    // Keep untrusted article markup isolated and allow only embedded images.
    frame.srcdoc = out.html.replace("<head>", `<head>
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'">
      <style>a { pointer-events: none } body { overflow-wrap: anywhere }</style>`);
  } else {
    frame.removeAttribute("srcdoc");
  }
  frame.hidden = !opening;
  $("editor").hidden = opening;
  document.querySelector('label[for="title"]').hidden = opening;
  $("preview").textContent = opening ? "Back to editing" : "Preview article";
}

async function send() {
  const core = await loadCore();
  show("sending");
  const sentAt = new Date();
  const out = core.render(article.id, $("title").value, $("include-dates").checked, sentAt.getTime(), from, settings.kindleEmail);
  if (out instanceof Error) throw out;
  const result = await chrome.runtime.sendMessage({
    type: "send",
    from,
    message: out.message,
    archive: settings.keepHistory ? { filename: out.filename, html: out.html, sentAt: sentAt.getTime() } : null,
  }).catch(() => null);
  if (!result?.ok) throw new Error(result?.error ?? "Delivery status unknown. Check Gmail Sent before retrying.");
  show("done");
  setTimeout(() => window.close(), 1500);
}

function guard(fn) {
  return (...args) => fn(...args).catch(fail);
}

function openSettings() {
  chrome.runtime.openOptionsPage();
  window.close();
}

$("preview").addEventListener("click", guard(togglePreview));
$("send").addEventListener("click", guard(send));
$("title").addEventListener("input", () => { titleEdited = true; });
$("title").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !$("send").disabled) guard(send)();
});
$("include-dates").addEventListener("change", guard(async () => updateDatePreview(await loadCore())));
$("include-images").addEventListener("change", guard(async (e) => {
  settings.excludeImages = !e.target.checked;
  await saveSettings({ excludeImages: settings.excludeImages });
  await processPage();
}));
$("retry").addEventListener("click", guard(async () => {
  page ??= await capturePage();
  await processPage();
}));
$("open-settings").addEventListener("click", openSettings);
$("setup").addEventListener("click", openSettings);

guard(async () => {
  settings = await getSettings();
  page = await capturePage();
  await processPage();
})();
