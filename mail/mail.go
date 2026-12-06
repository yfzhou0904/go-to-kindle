package mail

import (
	"bytes"
	"crypto/tls"
	"fmt"
	"log/slog"
	"mime"
	"mime/multipart"
	"net/smtp"
	"net/textproto"
	"os"
	"path/filepath"
	"strings"
)

func SendEmailWithAttachment(smtpServer, from, password, to, subject, htmlFilePath string, port int) error {
	htmlContentBs, err := os.ReadFile(htmlFilePath)
	if err != nil {
		return err
	}
	message, err := BuildMessage(from, to, subject, filepath.Base(htmlFilePath), htmlContentBs)
	if err != nil {
		return err
	}

	// Set up authentication information
	auth := smtp.PlainAuth("", from, password, smtpServer)

	tlsconfig := &tls.Config{
		InsecureSkipVerify: false,
		ServerName:         smtpServer,
	}

	conn, err := tls.Dial("tcp", fmt.Sprintf("%s:%d", smtpServer, port), tlsconfig)
	if err != nil {
		return err
	}

	c, err := smtp.NewClient(conn, smtpServer)
	if err != nil {
		return err
	}
	if err = c.Auth(auth); err != nil {
		slog.Error("email auth error", "err", err, "auth", auth)
		return err
	}

	// To && From
	if err = c.Mail(from); err != nil {
		return err
	}

	if err = c.Rcpt(to); err != nil {
		return err
	}

	// Data
	w, err := c.Data()
	if err != nil {
		return err
	}

	_, err = w.Write(message)
	if err != nil {
		return err
	}

	err = w.Close()
	if err != nil {
		return err
	}

	c.Quit()

	return nil
}

// BuildMessage assembles the RFC 5322 message sent to Kindle: a short text
// body plus the article attached as an HTML file. Non-ASCII characters in the
// attachment are escaped as HTML entities, which Kindle's converter handles
// more reliably than raw UTF-8. The browser extension sends the same bytes
// through the Gmail API.
func BuildMessage(from, to, subject, htmlFileName string, htmlContent []byte) ([]byte, error) {
	// Create a buffer to store the email body
	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)

	headers := [][2]string{
		{"From", from},
		{"To", to},
		{"Subject", mime.QEncoding.Encode("utf-8", subject)},
		{"MIME-Version", "1.0"},
		{"Content-Type", fmt.Sprintf("multipart/mixed; boundary=%s", writer.Boundary())},
	}
	message := &bytes.Buffer{}
	for _, h := range headers {
		if h[1] == "" {
			continue
		}
		fmt.Fprintf(message, "%s: %s\r\n", h[0], h[1])
	}
	message.WriteString("\r\n")

	// Create the body part
	bodyPart, err := writer.CreatePart(textproto.MIMEHeader{"Content-Type": {"text/plain; charset=UTF-8"}})
	if err != nil {
		return nil, err
	}
	if _, err := bodyPart.Write([]byte("here's an article for you")); err != nil {
		return nil, err
	}

	// Create the attachment part
	// Encode the file name to handle most characters.
	encodedHTMLFileName := mime.QEncoding.Encode("utf-8", htmlFileName)
	attachmentPartHeader := textproto.MIMEHeader{
		"Content-Type": {"application/octet-stream"},
		"Content-Disposition": {
			"attachment; filename=\"" + htmlFileName + "\"; filename*=UTF-8''" + encodedHTMLFileName,
		},
	}
	attachmentPart, err := writer.CreatePart(attachmentPartHeader)
	if err != nil {
		return nil, err
	}
	if _, err := attachmentPart.Write([]byte(escapeNonASCII(string(htmlContent)))); err != nil {
		return nil, err
	}

	// Close the writer
	if err := writer.Close(); err != nil {
		return nil, err
	}
	message.Write(body.Bytes())
	return message.Bytes(), nil
}

func escapeNonASCII(s string) string {
	var buf strings.Builder
	for _, r := range s {
		if r > 127 {
			buf.WriteString(fmt.Sprintf("&#%d;", r))
		} else {
			buf.WriteRune(r)
		}
	}
	return buf.String()
}
