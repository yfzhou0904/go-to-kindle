import { getSettings, saveSettings, isKindleAddress } from "./settings.js";
import { accountEmail, signIn, signOut, redirectURL } from "./gmail.js";
import { listHistory, deleteFromHistory } from "./history.js";

const $ = (id) => document.getElementById(id);

function renderAccount(email) {
  $("account-status").textContent = email ? `Signed in as ${email}` : "";
  $("sender").textContent = email || "your Gmail address";
  $("sign-in").hidden = !!email;
  $("sign-out").hidden = !email;
}

function flashSaved() {
  $("saved").hidden = false;
  setTimeout(() => ($("saved").hidden = true), 1200);
}

async function renderHistory() {
  const list = $("history");
  list.replaceChildren();
  const entries = await listHistory();
  $("history-empty").hidden = entries.length > 0;
  for (const { name, handle } of entries) {
    const li = document.createElement("li");
    const open = document.createElement("a");
    open.href = "#";
    open.textContent = name.replace(/\.html$/, "");
    open.addEventListener("click", async (e) => {
      e.preventDefault();
      const file = await handle.getFile();
      window.open(URL.createObjectURL(file), "_blank");
    });
    const del = document.createElement("button");
    del.textContent = "Delete";
    del.className = "link";
    del.addEventListener("click", async () => {
      await deleteFromHistory(name);
      await renderHistory();
    });
    li.append(open, del);
    list.append(li);
  }
}

async function init() {
  const settings = await getSettings();
  let savedKindleAddress = settings.kindleEmail;
  let connectedEmail;

  function renderSetup() {
    if (connectedEmail === undefined) return;
    const hasAddress = isKindleAddress(savedKindleAddress);
    const ready = connectedEmail && hasAddress;
    $("setup-heading").textContent = ready ? "Extension setup complete" : "Setup required";
    $("setup-next").textContent = ready
      ? "Make sure your Gmail address is approved on Amazon."
      : `${connectedEmail ? "" : "Connect Gmail."} ${hasAddress ? "" : "Add your Kindle address."}`.trim();
  }

  async function refreshAccount() {
    connectedEmail = await accountEmail();
    renderAccount(connectedEmail);
    renderSetup();
  }

  $("kindle-email").value = settings.kindleEmail;
  $("include-images").checked = !settings.excludeImages;
  $("keep-history").checked = settings.keepHistory;
  $("redirect-uri").textContent = redirectURL();

  const kindleEmail = $("kindle-email");
  const kindleStatus = $("kindle-status");
  const kindleError = $("kindle-error");
  kindleEmail.addEventListener("input", () => {
    kindleStatus.textContent = "";
    kindleError.textContent = "";
  });
  kindleEmail.addEventListener("change", async () => {
    const value = kindleEmail.value.trim();
    if (value && !isKindleAddress(value)) {
      kindleStatus.textContent = "";
      kindleError.textContent = "Enter a Kindle email address ending in @kindle.com or @free.kindle.com.";
      return;
    }
    try {
      await saveSettings({ kindleEmail: value });
      savedKindleAddress = value;
      renderSetup();
      if (kindleEmail.value.trim() === value) {
        kindleStatus.textContent = "Saved";
      }
    } catch {
      if (kindleEmail.value.trim() === value) {
        kindleStatus.textContent = "";
        kindleError.textContent = "Couldn’t save the Kindle address. Edit the field to try again.";
      }
    }
  });
  $("include-images").addEventListener("change", async (e) => {
    await saveSettings({ excludeImages: !e.target.checked });
    flashSaved();
  });
  $("keep-history").addEventListener("change", async (e) => {
    await saveSettings({ keepHistory: e.target.checked });
    flashSaved();
  });
  $("sign-in").addEventListener("click", async () => {
    try {
      await signIn();
    } catch (err) {
      $("account-status").textContent = err.message;
      return;
    }
    await refreshAccount();
  });
  $("sign-out").addEventListener("click", async () => {
    await signOut();
    await refreshAccount();
  });

  await Promise.all([refreshAccount(), renderHistory()]);
}

init();
