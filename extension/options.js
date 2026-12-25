import { getSettings, saveSettings, isKindleAddress } from "./settings.js";
import { accountEmail, signIn, signOut, redirectURL } from "./gmail.js";
import { listHistory, deleteFromHistory } from "./history.js";

const $ = (id) => document.getElementById(id);

async function renderAccount() {
  const email = await accountEmail();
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
  $("kindle-email").value = settings.kindleEmail;
  $("include-images").checked = !settings.excludeImages;
  $("keep-history").checked = settings.keepHistory;
  $("redirect-uri").textContent = redirectURL();

  $("kindle-email").addEventListener("change", async (e) => {
    const value = e.target.value.trim();
    const valid = isKindleAddress(value);
    $("kindle-error").hidden = valid || value === "";
    if (valid || value === "") {
      await saveSettings({ kindleEmail: value });
      flashSaved();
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
    await renderAccount();
  });
  $("sign-out").addEventListener("click", async () => {
    await signOut();
    await renderAccount();
  });

  await Promise.all([renderAccount(), renderHistory()]);
}

init();
