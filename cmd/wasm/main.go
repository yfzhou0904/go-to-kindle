//go:build js && wasm

// Command wasm exposes the go-to-kindle processing core to the browser
// extension. It registers a global `goToKindle` object with:
//
//	process(html, url, {excludeImages, mhtml}) -> Promise<Article>
//	dateContext(id, sentMillis)         -> string
//	render(id, title, includeDates, sentMillis) -> {html}
//	render(id, title, includeDates, sentMillis, from, to) -> {filename, html, message}
//	release(id)
//
// Processing state stays in Go between calls and is addressed by id, so the
// review screen can re-render with an edited title without reprocessing.
package main

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"syscall/js"
	"time"

	readability "github.com/go-shiori/go-readability"
	"github.com/yfzhou0904/go-to-kindle/internal/repositories"
	"github.com/yfzhou0904/go-to-kindle/mail"
	"github.com/yfzhou0904/go-to-kindle/postprocessing"
)

var (
	mu       sync.Mutex
	nextID   int
	articles = map[int]*readability.Article{}
)

func main() {
	api := js.Global().Get("Object").New()
	api.Set("process", js.FuncOf(process))
	api.Set("dateContext", js.FuncOf(dateContext))
	api.Set("render", js.FuncOf(render))
	api.Set("release", js.FuncOf(release))
	js.Global().Set("goToKindle", api)
	if ready := js.Global().Get("onGoToKindleReady"); ready.Type() == js.TypeFunction {
		ready.Invoke()
	}
	select {}
}

// process runs the same readability and image pipeline the CLI uses on HTML
// captured from the user's tab. Missing images never trigger network requests.
func process(this js.Value, args []js.Value) any {
	html := args[0].String()
	pageURL := args[1].String()
	excludeImages := len(args) > 2 && args[2].Truthy() && args[2].Get("excludeImages").Truthy()

	var archive js.Value
	if !excludeImages && len(args) > 2 && args[2].Truthy() {
		archive = args[2].Get("mhtml")
	}

	return newPromise(func() (any, error) {
		base, err := url.Parse(pageURL)
		if err != nil {
			return nil, fmt.Errorf("invalid page URL: %v", err)
		}
		resp := &http.Response{
			Body:    io.NopCloser(strings.NewReader(html)),
			Request: &http.Request{URL: base},
		}
		var resolver postprocessing.CapturedImages
		if archive.Truthy() {
			data := make([]byte, archive.Get("byteLength").Int())
			js.CopyBytesToGo(data, archive)
			// A malformed archive must not block sending the article text.
			resolver, _ = postprocessing.ParseCapturedImages(data)
		}
		article, filename, imageCount, err := postprocessing.ProcessArticleWithContext(context.Background(), resp, excludeImages, resolver)
		if err != nil {
			return nil, fmt.Errorf("failed to process article: %v", err)
		}
		language, wordCount := postprocessing.CountWords(article.TextContent)
		if wordCount < postprocessing.MinArticleWords {
			return nil, fmt.Errorf("article is too short (%d words)", wordCount)
		}

		mu.Lock()
		nextID++
		id := nextID
		articles[id] = article
		mu.Unlock()

		return map[string]any{
			"id":            id,
			"title":         article.Title,
			"byline":        article.Byline,
			"filename":      filename,
			"language":      language,
			"wordCount":     wordCount,
			"imageCount":    imageCount,
			"captureFailed": archive.Truthy() && resolver == nil,
		}, nil
	})
}

func dateContext(this js.Value, args []js.Value) any {
	article := lookup(args[0].Int())
	if article == nil {
		return ""
	}
	return repositories.FormatDateContext(article, millisToTime(args[1]))
}

// render produces the final archive HTML and the complete RFC 5322 message
// for the Gmail API. An empty title keeps the extracted one, as in the TUI.
func render(this js.Value, args []js.Value) any {
	article := lookup(args[0].Int())
	if article == nil {
		return jsError("article is no longer available; reopen the popup")
	}
	final := *article
	if title := strings.TrimSpace(args[1].String()); title != "" {
		final.Title = title
	}
	filename := postprocessing.TitleToFilename(final.Title)
	dates := ""
	if args[2].Truthy() {
		dates = repositories.FormatDateContext(&final, millisToTime(args[3]))
	}

	var html bytes.Buffer
	if err := repositories.RenderArticle(&html, &final, dates); err != nil {
		return jsError(err.Error())
	}
	if len(args) == 4 {
		// Preview needs neither an account nor a MIME copy of the attachment.
		return map[string]any{"html": html.String()}
	}
	subject := strings.TrimSuffix(filename, ".html")
	message, err := mail.BuildMessage(args[4].String(), args[5].String(), subject, filename, html.Bytes())
	if err != nil {
		return jsError(err.Error())
	}
	return map[string]any{
		"filename": filename,
		"html":     html.String(),
		"message":  string(message),
	}
}

func release(this js.Value, args []js.Value) any {
	mu.Lock()
	delete(articles, args[0].Int())
	mu.Unlock()
	return nil
}

func lookup(id int) *readability.Article {
	mu.Lock()
	defer mu.Unlock()
	return articles[id]
}

func millisToTime(v js.Value) time.Time {
	return time.UnixMilli(int64(v.Float())).Local()
}

func jsError(msg string) js.Value {
	return js.Global().Get("Error").New(msg)
}

func newPromise(fn func() (any, error)) js.Value {
	var handler js.Func
	handler = js.FuncOf(func(this js.Value, args []js.Value) any {
		resolve, reject := args[0], args[1]
		go func() {
			defer handler.Release()
			result, err := fn()
			if err != nil {
				reject.Invoke(jsError(err.Error()))
				return
			}
			resolve.Invoke(result)
		}()
		return nil
	})
	return js.Global().Get("Promise").New(handler)
}
