import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

test("review preserves edits and delivery survives popup closure", {
  skip: !process.env.TEST_EXTENSION_CHROME,
  timeout: 30000,
}, async (t) => {
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  const path = fileURLToPath(new URL("../", import.meta.url));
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
    await options.waitForFunction(async expected =>
      (await chrome.storage.sync.get("kindleEmail")).kindleEmail === expected, email);
  }
  await options.close();
  await worker.evaluate(async () => {
    await chrome.storage.local.set({
      gmailToken: { email: "reader@gmail.com", accessToken: "fake", expiresAt: Date.now() + 60000 },
    });
    self.fetch = async (url, options) => {
      self.upload = { url, body: new TextDecoder().decode(options.body) };
      await new Promise(resolve => { self.finishUpload = resolve; });
      return new Response("{}");
    };
  });

  // Keep the article active while loading the actual popup document in a background tab.
  const article = await context.newPage();
  const paragraph = "A beautiful morning in the park, with birds flying overhead. ".repeat(22);
  await article.route("http://localhost/**", route => route.fulfill({
    contentType: "text/html",
    body: `<title>Example article for testing</title><style>.inactive{display:none}</style>
      <article><p>${paragraph}</p><p class="inactive">Hidden translation ${paragraph}</p></article>`,
  }));
  await article.goto("http://localhost/article");
  await popup.goto(new URL("popup.html", worker.url()).href);
  await popup.waitForSelector("#review");
  assert.match(await popup.innerText("#metadata"), /220 words/);
  assert.equal(await article.locator(".inactive").count(), 1);
  await popup.fill("#title", "Edited title");
  await popup.uncheck("#include-images");
  await popup.waitForSelector("#review");
  assert.equal(await popup.inputValue("#title"), "Edited title");
  await popup.click("#preview");
  const preview = popup.frameLocator("#article-preview");
  await preview.locator(".article-dates").waitFor();
  assert.equal(await preview.locator("title").textContent(), "Edited title");
  assert.match(await preview.locator("body").innerText(), /beautiful morning/);
  assert.doesNotMatch(await preview.locator("body").innerText(), /Hidden translation/);
  assert.equal(await worker.evaluate(() => !!self.upload), false);
  await popup.click("#preview");
  assert.equal(await popup.inputValue("#title"), "Edited title");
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
  assert.match(upload.url, /gmail.googleapis.com\/upload/);
  assert.match(upload.body, /Subject: Edited title/);
  const result = await worker.evaluate(async () => {
    while (await chrome.action.getBadgeText({}) === "…") await new Promise(resolve => setTimeout(resolve, 20));
    const root = await navigator.storage.getDirectory();
    const archive = await root.getDirectoryHandle("archive");
    const { value: handle } = await archive.values().next();
    return { badge: await chrome.action.getBadgeText({}), html: await (await handle.getFile()).text() };
  });
  assert.equal(result.badge, "✓");
  assert.match(result.html, /Edited title/);
  assert.doesNotMatch(result.html, /Hidden translation/);
});
