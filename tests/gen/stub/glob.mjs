// Vite's import.meta.glob, which esbuild (this runner) doesn't know: it finds nothing, so a file the app reads with a glob
// because a copy may lack it (gestalt.config.json, ms.config.json, the generated Copilot Studio client) reads as missing here.
// Injected by the suite bundler (tests/gen/bundle.mjs); the tests that need the shipped settings import the files themselves.
export const viteGlobStub = () => ({});
