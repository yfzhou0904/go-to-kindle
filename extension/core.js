// Thin wrapper around the Go core compiled to WebAssembly (cmd/wasm).
let ready;

export function loadCore() {
  ready ??= (async () => {
    const go = new Go(); // from wasm/wasm_exec.js
    const started = new Promise((resolve) => (globalThis.onGoToKindleReady = resolve));
    const { instance } = await WebAssembly.instantiateStreaming(
      fetch(chrome.runtime.getURL("wasm/core.wasm")),
      go.importObject,
    );
    go.run(instance); // never resolves; the Go program blocks forever
    await started;
    return globalThis.goToKindle;
  })();
  return ready;
}
