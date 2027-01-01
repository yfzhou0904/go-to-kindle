package mail

import (
	"bytes"
	"io"
	"mime"
	"mime/multipart"
	"net/mail"
	"strings"
	"testing"
)

func TestBuildMessage(t *testing.T) {
	raw, err := BuildMessage("me@example.com", "me@kindle.com", "文章 title", "文章 title.html", []byte("<p>你好</p>"))
	if err != nil {
		t.Fatalf("BuildMessage error: %v", err)
	}

	msg, err := mail.ReadMessage(bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("ReadMessage error: %v", err)
	}
	if got := msg.Header.Get("To"); got != "me@kindle.com" {
		t.Errorf("To = %q", got)
	}
	subject, err := new(mime.WordDecoder).DecodeHeader(msg.Header.Get("Subject"))
	if err != nil || subject != "文章 title" {
		t.Errorf("Subject = %q, %v", subject, err)
	}

	_, params, err := mime.ParseMediaType(msg.Header.Get("Content-Type"))
	if err != nil {
		t.Fatalf("Content-Type error: %v", err)
	}
	reader := multipart.NewReader(msg.Body, params["boundary"])
	if _, err := reader.NextPart(); err != nil {
		t.Fatalf("text part error: %v", err)
	}
	attachment, err := reader.NextPart()
	if err != nil {
		t.Fatalf("attachment part error: %v", err)
	}
	if !strings.Contains(attachment.Header.Get("Content-Disposition"), "attachment") {
		t.Errorf("Content-Disposition = %q", attachment.Header.Get("Content-Disposition"))
	}
	body, _ := io.ReadAll(attachment)
	if string(body) != "<p>&#20320;&#22909;</p>" {
		t.Errorf("attachment body = %q", body)
	}
}

func TestBuildMessageOmitsEmptyFrom(t *testing.T) {
	raw, err := BuildMessage("", "me@kindle.com", "t", "t.html", []byte("x"))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), "From:") {
		t.Errorf("message contains an empty From header:\n%s", raw)
	}
}
