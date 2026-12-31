import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

test("review preserves edits and delivery survives popup closure", {
  skip: !process.env.TEST_EXTENSION_CHROME,
  timeout: 60000,
}, async (t) => {
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  // Opening popup.html directly does not grant the toolbar's activeTab gesture.
  // Grant only the fixture origin in a disposable copy, never the image host.
  const path = await mkdtemp(join(tmpdir(), "kindle-test-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  await cp(fileURLToPath(new URL("../", import.meta.url)), path, { recursive: true });
  const file = join(path, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  assert.equal(manifest.host_permissions, undefined);
  assert.ok(!manifest.permissions.includes("unlimitedStorage"));
  manifest.host_permissions = ["http://localhost/*"];
  await writeFile(file, JSON.stringify(manifest));
  const context = await chromium.launchPersistentContext("", {
    executablePath: process.env.TEST_EXTENSION_CHROME,
    args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`],
  });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const popup = context.pages()[0];
  const options = await context.newPage();
  await options.goto(new URL("options.html", worker.url()).href);
  await options.waitForSelector("#sign-in");
  await popup.goto(new URL("popup.html", worker.url()).href);
  await popup.waitForSelector("#empty");
  assert.equal(await popup.isVisible("#error"), false);
  for (const email of ["first@kindle.com", "", "reader@kindle.com"]) {
    await options.fill("#kindle-email", email);
    await options.press("#kindle-email", "Tab");
    await options.locator("#kindle-status").getByText("Saved", { exact: true }).waitFor();
    await options.waitForFunction(async expected =>
      (await chrome.storage.sync.get("kindleEmail")).kindleEmail === expected, email);
  }
  await options.close();
  await worker.evaluate(async () => {
    await chrome.storage.local.set({
      gmailToken: { email: "reader@gmail.com", accessToken: "fake", expiresAt: Date.now() + 60000 },
    });
    self.fetch = async (url, options) => {
      self.upload = { url, contentType: options.headers["Content-Type"], raw: JSON.parse(options.body).raw };
      await new Promise(resolve => { self.finishUpload = resolve; });
      return new Response("{}");
    };
  });

  // Keep the article active while loading the actual popup document in a background tab.
  const article = await context.newPage();
  let requests = 0;
  await context.route("https://images.test/**", route => {
    requests++;
    return route.fulfill({ path: join(path, "icons/icon128.png"), contentType: "image/png" });
  });
  const paragraph = "A beautiful morning in the park, with birds flying overhead. ".repeat(22);
  await article.route("http://localhost/**", route => route.fulfill({
    contentType: "text/html",
    body: `<title>Example article for testing</title><style>.inactive{display:none}</style>
      <article><p>${paragraph}</p>
      <picture><source srcset="https://images.test/chosen.png 1x, https://images.test/large.png 2x">
      <img src="https://images.test/fallback.png" alt="Example"></picture><p class="inactive">Hidden translation ${paragraph}</p></article>`,
  }));
  await article.goto("http://localhost/article");
  await popup.goto(new URL("popup.html", worker.url()).href);
  await popup.waitForSelector("#review");
  assert.match(await popup.innerText("#metadata"), /220 words/);
  assert.equal(await article.locator(".inactive").count(), 1);
  await popup.click("#preview");
  const image = popup.frameLocator("#article-preview").locator("img");
  await image.waitFor({ timeout: 5000 });
  assert.match(await image.getAttribute("src"), /^data:image/);
  assert.equal(requests, 1);
  await popup.evaluate(() => {
    window.captureCount = 0;
    chrome.pageCapture.saveAsMHTML = async () => {
      window.captureCount++;
      throw new Error("Capture unavailable");
    };
  });
  await popup.click("#preview");
  await popup.fill("#title", "Edited title");
  await popup.uncheck("#include-images");
  await popup.waitForSelector("#review");
  assert.equal(await popup.inputValue("#title"), "Edited title");
  await popup.click("#preview");
  const preview = popup.frameLocator("#article-preview");
  await preview.locator(".article-dates").waitFor();
  assert.equal(await preview.locator("img").count(), 0);
  assert.equal(await preview.locator("title").textContent(), "Edited title");
  assert.match(await preview.locator("body").innerText(), /beautiful morning/);
  assert.doesNotMatch(await preview.locator("body").innerText(), /Hidden translation/);
  assert.equal(await worker.evaluate(() => !!self.upload), false);
  await popup.click("#preview");
  assert.equal(await popup.inputValue("#title"), "Edited title");
  assert.equal(await popup.evaluate(() => window.captureCount), 0);
  await popup.check("#include-images");
  await popup.waitForSelector("#capture-note");
  assert.equal(await popup.evaluate(() => window.captureCount), 1);
  assert.equal(requests, 1);
  await popup.uncheck("#include-dates");
  await popup.click("#preview");
  await preview.getByText(/beautiful morning/).first().waitFor();
  assert.equal(await preview.locator(".article-dates").count(), 0);
  await popup.click("#send");
  await worker.evaluate(async () => {
    while (!self.upload) await new Promise(resolve => setTimeout(resolve, 20));
  });
  await popup.close();
  const upload = await worker.evaluate(() => {
    self.finishUpload();
    return self.upload;
  });
  assert.equal(upload.url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
  assert.equal(upload.contentType, "application/json");
  assert.match(upload.raw, /^[A-Za-z0-9_-]+$/);
  assert.match(Buffer.from(upload.raw, "base64url").toString(), /Subject: Edited title/);
  const result = await worker.evaluate(async () => {
    while (await chrome.action.getBadgeText({}) === "…") await new Promise(resolve => setTimeout(resolve, 20));
    const root = await navigator.storage.getDirectory();
    const archive = await root.getDirectoryHandle("archive");
    const { value: handle } = await archive.values().next();
    return { badge: await chrome.action.getBadgeText({}), html: await (await handle.getFile()).text() };
  });
  assert.equal(result.badge, "✓");
  assert.match(result.html, /Edited title/);
  assert.doesNotMatch(result.html, /Hidden translation|images\.test/);

  // An exhausted history quota must never turn an accepted send into a retry.
  await worker.evaluate(() => {
    self.sends = 0;
    self.fetch = async () => {
      self.sends++;
      return new Response("{}");
    };
    navigator.storage.getDirectory = async () => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    };
  });
  const again = await context.newPage();
  await again.goto(new URL("popup.html", worker.url()).href);
  await again.waitForSelector("#empty");
  const response = await again.evaluate(() => chrome.runtime.sendMessage({
    type: "send", from: "reader@gmail.com", message: "test",
    archive: { filename: "test.html", html: "test", sentAt: Date.now() },
  }));
  assert.equal(response.ok, true);
  assert.equal(await worker.evaluate(() => self.sends), 1);
  assert.match(await worker.evaluate(() => chrome.action.getTitle({})), /Sent, but.*storage is full/);
});
