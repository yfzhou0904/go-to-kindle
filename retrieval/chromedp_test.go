package retrieval

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
)

func TestBrowserSnapshot(t *testing.T) {
	chrome := os.Getenv("TEST_CHROME_PATH")
	if chrome == "" {
		t.Skip("set TEST_CHROME_PATH to run the browser integration test")
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `<!doctype html><title>Page metadata</title>
 <style>.ready article:first-child, .ready aside { display:none } .group {display:contents}</style>
 <body><main><article><p>Inactive translation</p><script type="application/ld+json">{"headline":"Inactive headline"}</script></article>
 <article class="group">Active translation<aside>Hidden note</aside>
 <script type="application/ld+json">{"headline":"Active headline"}</script>
 <picture><source srcset="/image.webp"><img alt="Fallback"></picture>
 <svg><defs><linearGradient id="gradient"></linearGradient></defs></svg>
 </article></main><script>document.body.classList.add("ready")</script></body>`)
	}))
	defer server.Close()
	u, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	result := NewChromedpMethod(chrome).Retrieve(u)
	if result.Error != nil {
		t.Fatal(result.Error)
	}
	defer result.Content.Close()
	body, err := io.ReadAll(result.Content)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Page metadata", "Active headline", "Active translation", "image.webp", "Fallback", "gradient"} {
		if !strings.Contains(string(body), want) {
			t.Errorf("missing %q in %s", want, body)
		}
	}
	for _, hidden := range []string{"Inactive translation", "Inactive headline", "Hidden note"} {
		if strings.Contains(string(body), hidden) {
			t.Errorf("unexpected %q in %s", hidden, body)
		}
	}
}
