// Local archive in the extension's Origin Private File System. The files are
// private to the extension and removed when it is uninstalled.
const DIR = "archive";

async function archiveDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(DIR, { create: true });
}

function stamp(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export async function saveToHistory(filename, html, sentAt = new Date()) {
  const dir = await archiveDir();
  const handle = await dir.getFileHandle(`${stamp(sentAt)} ${filename}`, { create: true });
  const writable = await handle.createWritable();
  await writable.write(html);
  await writable.close();
}

export async function listHistory() {
  const dir = await archiveDir();
  const entries = [];
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === "file") entries.push({ name, handle });
  }
  return entries.sort((a, b) => b.name.localeCompare(a.name));
}

export async function deleteFromHistory(name) {
  const dir = await archiveDir();
  await dir.removeEntry(name);
}
