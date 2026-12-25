// Read computed styles on the live page and prune only the clone. Removing
// live siblings could change CSS selectors before we inspect the next node.
// Keep the head for readability metadata and non-rendering image resources.
(() => {
  const root = document.documentElement.cloneNode(true);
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
