package postprocessing

import (
	"net/url"
	"testing"
)

func TestCapturedImages(t *testing.T) {
	const archive = `Content-Type: multipart/related; boundary="capture"

--capture
Content-Type: text/html
Content-Location: https://site.test/

<p>ignored</p>
--capture
Content-Type: image/png
Content-Transfer-Encoding: base64
Content-Location: https://site.test/a.png?size=1

iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwC
AAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=
--capture--
`
	images, err := ParseCapturedImages([]byte(archive))
	if err != nil || len(images) != 1 {
		t.Fatalf("image count %d, error %v", len(images), err)
	}
	base, _ := url.Parse("https://site.test/page")
	if data, ok, err := images.ResolveImage("a.png?size=1#fragment", base); err != nil || !ok || data == "" {
		t.Fatalf("resolve: %v, %v", ok, err)
	}
	if _, ok, err := images.ResolveImage("a.png?size=2", base); ok || err != nil {
		t.Fatal("expected missing resource")
	}
	if _, err := ParseCapturedImages([]byte("invalid")); err == nil {
		t.Fatal("expected invalid archive error")
	}
}
