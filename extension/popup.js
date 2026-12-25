import { loadCore } from "./core.js";
import { getSettings, saveSettings, isKindleAddress } from "./settings.js";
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
  $("error-text").textContent = err?.message ?? String(err);
  $("error-url").textContent = page?.url ? `Original URL: ${page.url}` : "";
  show("error");
}

// Read the page exactly as the user sees it: the live DOM after scripts,
// logins and interactions, instead of refetching the URL.
async function capturePage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) {
    throw new Error("Only regular web pages (http/https) can be sent.");
  }
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["wasm/snapshot.js"],
    });
    return result;
  } catch (err) {
    throw new Error(`Chrome doesn't allow reading this page (${err.message}).`);
  }
}

async function processPage() {
  show("loading");
  $("loading-text").textContent = settings.excludeImages ? "Extracting article…" : "Extracting article and images…";
  const core = await loadCore();
  if (article) core.release(article.id);
  article = null;
  article = await core.process(page.html, page.url, { excludeImages: settings.excludeImages });
  await showReview(core);
}

async function showReview(core) {
  $("original-title").textContent = `Original: ${article.title}`;
  const parts = [`Language: ${article.language}`, `Words: ${article.wordCount}`];
  if (!settings.excludeImages && article.imageCount > 0) parts.push(`Images: ${article.imageCount}`);
  $("metadata").textContent = parts.join(" • ");
  if (!titleEdited) $("title").value = article.title;
  $("exclude-images").checked = settings.excludeImages;
  updateDatePreview(core);

  from = await accountEmail();
  const kindle = settings.kindleEmail;
  const ready = from && isKindleAddress(kindle);
  $("send-target").textContent = ready
    ? `From ${from} to ${kindle}`
    : "Set up Gmail and your Kindle address in Settings before sending.";
  $("send").disabled = !ready;
  show("review");
  $("title").focus();
  $("title").select();
}

function updateDatePreview(core) {
  $("date-preview").textContent = $("include-dates").checked ? core.dateContext(article.id, Date.now()) : "";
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

$("send").addEventListener("click", guard(send));
$("title").addEventListener("input", () => { titleEdited = true; });
$("title").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !$("send").disabled) guard(send)();
});
$("include-dates").addEventListener("change", guard(async () => updateDatePreview(await loadCore())));
$("exclude-images").addEventListener("change", guard(async (e) => {
  settings.excludeImages = e.target.checked;
  await saveSettings({ excludeImages: settings.excludeImages });
  await processPage();
}));
$("retry").addEventListener("click", guard(async () => {
  page ??= await capturePage();
  await processPage();
}));
$("open-settings").addEventListener("click", openSettings);
$("open-settings-error").addEventListener("click", openSettings);

guard(async () => {
  settings = await getSettings();
  page = await capturePage();
  await processPage();
})();
