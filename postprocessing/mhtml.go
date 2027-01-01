package postprocessing

import (
	"bytes"
	"encoding/base64"
	"io"
	"mime"
	"mime/multipart"
	"net/mail"
	"net/url"
	"strings"
)

// CapturedImages indexes Chrome's MHTML image parts. Keep the DOM snapshot as
// the article source and decode only images selected by readability.
type CapturedImages map[string][]byte

func ParseCapturedImages(data []byte) (CapturedImages, error) {
	msg, err := mail.ReadMessage(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	_, params, err := mime.ParseMediaType(msg.Header.Get("Content-Type"))
	if err != nil {
		return nil, err
	}
	reader := multipart.NewReader(msg.Body, params["boundary"])
	images := CapturedImages{}
	for {
		part, err := reader.NextPart()
		if err == io.EOF {
			return images, nil
		}
		if err != nil {
			return nil, err
		}
		location := part.Header.Get("Content-Location")
		if location == "" || !strings.HasPrefix(part.Header.Get("Content-Type"), "image/") ||
			!strings.EqualFold(part.Header.Get("Content-Transfer-Encoding"), "base64") {
			continue
		}
		encoded, err := io.ReadAll(part)
		if err != nil {
			return nil, err
		}
		images[location] = encoded
	}
}

func (images CapturedImages) ResolveImage(src string, base *url.URL) (string, bool, error) {
	u, err := base.Parse(src)
	if err != nil {
		return "", false, err
	}
	u.Fragment = ""
	encoded, ok := images[u.String()]
	if !ok {
		return "", false, nil
	}
	data, err := io.ReadAll(base64.NewDecoder(base64.StdEncoding, bytes.NewReader(encoded)))
	if err != nil {
		return "", false, err
	}
	result, err := processImageData(data)
	return result, err == nil, err
}
