// Smoke test for the WebAssembly build of the Go core, run under Node.
// Build first: make extension-wasm. Run: node --test extension/test/
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
let core;

before(async () => {
  await import(root("extension/wasm/wasm_exec.js"));
  const go = new globalThis.Go();
  const started = new Promise((resolve) => (globalThis.onGoToKindleReady = resolve));
  const { instance } = await WebAssembly.instantiate(await readFile(root("extension/wasm/core.wasm")), go.importObject);
  go.run(instance);
  await started;
  core = globalThis.goToKindle;
});

test("processes captured HTML and renders a Kindle message", async () => {
  const para = "<p>" + "Kindle readers enjoy long form writing without distractions. ".repeat(12) + "</p>";
  const html = `<html><head><title>A Long Read</title></head><body><nav>Menu</nav><article><h1>A Long Read</h1>${para.repeat(4)}<img src="/a.png"></article></body></html>`;
  const article = await core.process(html, "https://example.com/post", { excludeImages: true });
  assert.equal(article.title, "A Long Read");
  assert.ok(article.wordCount >= 100);
  assert.equal(article.imageCount, 0);

  const sent = Date.UTC(2026, 0, 2, 12);
  assert.match(core.dateContext(article.id, sent), /Sent 2026\/1\/2/);

  const out = core.render(article.id, "Edited: title?", true, sent, "me@gmail.com", "me@kindle.com");
  assert.deepEqual(core.render(article.id, "Edited: title?", true, sent), { html: out.html });
  assert.equal(out.filename, "Edited_ title_.html");
  assert.match(out.html, /<title>Edited: title\?<\/title>/);
  assert.match(out.html, /class="article-dates"/);
  assert.match(out.message, /^From: me@gmail.com\r\nTo: me@kindle.com\r\nSubject: Edited_ title_\r\n/);
  assert.match(out.message, /Content-Disposition: attachment; filename="Edited_ title_.html"/);

  core.release(article.id);
  assert.ok(core.render(article.id, "", false, sent, "", "") instanceof Error);
});

test("rejects pages that are too short", async () => {
  await assert.rejects(core.process("<html><body><p>hi</p></body></html>", "https://example.com/", {}), /too short/);
});
