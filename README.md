# go-to-kindle

Send articles to your Kindle from [Chrome](https://chromewebstore.google.com/detail/go-to-kindle/npgdfjhopgpnidaibifiinmpjfkhohnm) or your [terminal](#quick-start).

- **Chrome extension** — Preview the current article and send it through Gmail. [Setup guide](docs/extension.md#first-use)
- **Terminal app** — Open URLs, local HTML or Markdown files, and Safari webarchives, or read Markdown from your clipboard. Use your own SMTP server and keep a local HTML archive.

[Project website](https://go-to-kindle.yfzhou.fyi/)

![A short terminal demo of importing an article and reviewing it before sending to Kindle](docs/assets/demo.gif)

## Start Here

- [Usage](docs/usage.md) — installation, email setup, controls, and troubleshooting.
- [Architecture](docs/architecture.md) — end-to-end flow, invariants, and module boundaries.
- [Development](docs/development.md) — project layout and contributor workflow.
- [Testing](docs/testing.md) — test boundaries and commands.
- [Browser extension](docs/extension.md) — Chromium extension that sends the current tab through Gmail.
- [Documentation guide](docs/README.md) — documentation map and writing conventions.

Before changing the project, read the architecture overview and the relevant module document from the documentation guide. Keep tests beside the code they cover, update affected documentation when behavior changes, and treat the code as the source of truth.

## Quick Start

Requires Go 1.26 or newer, an SMTP-enabled email account, and a Kindle address configured for email delivery.

```bash
go install github.com/yfzhou0904/go-to-kindle@latest
go-to-kindle
```

The first run creates `~/.go-to-kindle/config.toml` and opens it for setup. See the [usage guide](docs/usage.md) for source builds, configuration, and Kindle setup.
