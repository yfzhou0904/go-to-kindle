# Define the binary name
BINARY_NAME=go-to-kindle

# Define the build, test, and clean targets
.PHONY: build test clean extension-wasm extension-test extension-zip

build:
	# Create the bin directory if it doesn't exist
	mkdir -p bin/
	mkdir -p ~/.go-to-kindle
	# Build the main package and place the executable in the bin directory
	go build -o bin/$(BINARY_NAME) *.go

test:
	# Run all tests
	go test ./...

# Compile the Go core to WebAssembly for the browser extension
extension-wasm:
	GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o extension/wasm/core.wasm ./cmd/wasm
	cp "$$(go env GOROOT)/lib/wasm/wasm_exec.js" extension/wasm/wasm_exec.js
	cp retrieval/snapshot.js extension/wasm/snapshot.js

# Smoke-test the WebAssembly core under Node
extension-test: extension-wasm
	node --test extension/test/

# Package the extension for the Chrome Web Store
extension-zip: extension-wasm
	mkdir -p bin/
	rm -f bin/go-to-kindle-extension.zip
	cd extension && zip -r ../bin/go-to-kindle-extension.zip . -x 'test/*'

clean:
	# Remove the binary from the bin directory
	rm -f bin/$(BINARY_NAME) bin/go-to-kindle-extension.zip extension/wasm/core.wasm extension/wasm/wasm_exec.js extension/wasm/snapshot.js

.PHONY: store-images
store-images: extension-wasm
	npm install --prefix bin/store-tools --no-audit --no-fund playwright-core@1.65.0
	bin/store-tools/node_modules/.bin/playwright-core install chromium --no-shell
	node scripts/store-images.mjs
