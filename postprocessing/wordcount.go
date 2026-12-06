package postprocessing

import (
	"strings"
	"unicode/utf8"

	"github.com/abadojack/whatlanggo"
)

// MinArticleWords is the shortest extracted HTML article accepted for sending.
// Shorter results usually mean extraction picked up a stub rather than the article.
const MinArticleWords = 100

// CountWords detects whether text is Chinese or English and counts words
// accordingly: runes for Chinese, whitespace-separated fields otherwise.
func CountWords(text string) (language string, count int) {
	lang := whatlanggo.DetectLangWithOptions(text, whatlanggo.Options{
		Whitelist: map[whatlanggo.Lang]bool{
			whatlanggo.Cmn: true,
			whatlanggo.Eng: true,
		},
	})
	if lang == whatlanggo.Cmn {
		return lang.String(), utf8.RuneCountInString(text)
	}
	return lang.String(), len(strings.Fields(text))
}
