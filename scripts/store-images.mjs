// Run with make store-images from the repository root.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "../bin/store-tools/node_modules/playwright-core/index.mjs";

const output = "bin/store-images";
const extension = await mkdtemp(join(tmpdir(), "kindle-store-"));
let context;
try {
  await mkdir(output, { recursive: true });
  await cp("extension", extension, { recursive: true });
  // A background popup tab has no toolbar gesture. Grant the fixture origin only.
  const file = join(extension, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  manifest.host_permissions = ["http://localhost/*"];
  await writeFile(file, JSON.stringify(manifest));
  context = await chromium.launchPersistentContext("", {
    channel: "chromium", colorScheme: "light", deviceScaleFactor: 2,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  await worker.evaluate(async () => {
    await chrome.storage.sync.set({ kindleEmail: "reader@kindle.com" });
    await chrome.storage.local.set({
      gmailToken: { email: "reader@example.com", accessToken: "fake", expiresAt: Date.now() + 3600000 },
    });
  });
  const popup = context.pages()[0];
  const slide = await context.newPage();
  const article = await context.newPage();
  await article.route("http://localhost/**", route => route.fulfill({
    contentType: "text/html", body: `<title>On the Last Ferry to the Island</title>
    <article><h1>On the Last Ferry to the Island</h1>
    <p>Just before the ferry leaves, a man in a blue sweater walks down the ramp carrying a single lemon tree. He sets it beside the bicycles and ties it to the rail.</p>
    <p>By the time we clear the harbor, the whole deck smells of lemon leaves and salt. The town folds itself into a thin white line at the foot of the hills.</p>
    <p>I have taken this boat every summer since I was eight. I still stand on the same side, waiting for the lighthouse to appear between the two small islands. For a moment the light seems to be floating on the water.</p>
    <p>The man beside me points out a narrow path above the landing. At the top, he says, is his new garden.</p></article>`,
  }));
  await article.goto("http://localhost/ferry");
  await popup.goto(new URL("popup.html", worker.url()).href);
  await popup.waitForSelector("#send");
  const logo = (await readFile("extension/icons/icon128.png")).toString("base64");

  async function capture(name, heading) {
    await popup.mouse.move(0, 0);
    const png = await popup.locator("body").screenshot({ caret: "hide" });
    await slide.setContent(`<style>
      body { margin:0; background:#edf2e9; color:#103f36; display:grid;
        grid-template-columns: 510px 1fr; align-items:center; height:100vh; padding:0 88px }
      header { display:flex; align-items:center; gap:16px; font:bold 34px Georgia,serif }
      h1 { font:68px/1.04 Georgia,serif; letter-spacing:-.045em; margin:50px 0 0 }
      aside { justify-self:center }
      aside img { display:block; width:504px; max-height:690px; object-fit:contain;
        border-radius:18px; box-shadow:0 22px 60px #123e3326,0 2px 6px #123e3310 }
    </style><main><header><img width="58" src="data:image/png;base64,${logo}">Go to Kindle</header>
      <h1>${heading}</h1></main>
      <aside><img src="data:image/png;base64,${png.toString("base64")}"></aside>`);
    await slide.evaluate(() => {
      const img = document.querySelector("aside img");
      img.style.width = Math.min(504, 690 * img.naturalWidth / img.naturalHeight) + "px";
    });
    await slide.screenshot({ path: `${output}/${name}.png`, scale: "css" });
  }

  await capture("01-send", "Send an article<br>to your Kindle<br>to read later.");
  await popup.click("#preview");
  await popup.frameLocator("#article-preview").getByText(/blue sweater/).first().waitFor();
  await capture("02-preview", "Preview the article before you send it.");
  // Remove obsolete slides from earlier runs.
  for (const old of ["02-edit.png", "03-preview.png"]) {
    await rm(join(output, old), { force: true });
  }
  console.log(`Saved two 1280 × 800 PNGs in ${output}`);
} finally {
  await context?.close();
  await rm(extension, { recursive: true, force: true });
}
