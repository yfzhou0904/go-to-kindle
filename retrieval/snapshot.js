// Read computed styles on the live page and prune only the clone. Removing
// live siblings could change CSS selectors before we inspect the next node.
// Keep the head for readability metadata and non-rendering image resources.
(() => {
  // An inert document prevents cloned images from starting new requests.
  const root = document.implementation.createHTMLDocument().importNode(document.documentElement, true);
  // In the extension, Chrome archives the selected responsive image only.
  // Pin that URL on the detached clone, including images inside <picture>.
  if (globalThis.chrome?.runtime?.id) {
    const copies = root.querySelectorAll("img");
    document.querySelectorAll("img").forEach((img, i) => {
      copies[i].removeAttribute("data-processed");
      if (img.currentSrc) {
        copies[i].setAttribute("src", img.currentSrc);
        copies[i].removeAttribute("srcset");
      }
    });
  }
  const pending = [[document.body, root.querySelector("body, frameset")]];
  while (pending.length) {
    const [live, copy] = pending.pop();
    if (!live || !copy) continue;
    // Readability extracts article metadata from non-rendering JSON-LD scripts.
    if (live.matches('script[type="application/ld+json"]')) continue;
    if (getComputedStyle(live).display === "none") {
      copy.remove();
      continue;
    }
    if (live.matches("svg, picture")) continue;
    for (let i = 0; i < live.children.length; i++) {
      pending.push([live.children[i], copy.children[i]]);
    }
  }
  return { html: root.outerHTML, url: location.href };
})();
