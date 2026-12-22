/**
 * Loads a file of apps/mobile/src in plain Node, for the parity tests that
 * compare a client copy with the server module (kit, player style, ...).
 *
 *   const { loadMobileModule, setMobileLanguage } = require("./helpers/mobile-module");
 *   const mobile = loadMobileModule("lib/kit.ts");   // path under apps/mobile/src
 *   setMobileLanguage("en");                          // what `t` and the lazy texts return from now on
 *
 * The mobile package is an ES module written in TypeScript: each file is
 * transpiled to CommonJS here, and its imports ("@/x" and relative paths) are
 * loaded the same way from apps/mobile/src. The real dictionaries and the real
 * `t` are used (logic.md 29.2). Only the language store is replaced, because
 * the app's one needs React Native: Vietnamese until setMobileLanguage is called.
 *
 * A file that imports React Native or a package the server does not have
 * fails to load, with the name of the import.
 */
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const serverRoot = path.resolve(__dirname, "../..");
const mobileSrc = path.resolve(serverRoot, "../mobile/src");
const ts = require(path.join(serverRoot, "node_modules/typescript"));

const LANGUAGE_CODES = ["vi", "en"];
let language = "vi";
const listeners = new Set();

/** Stands in for apps/mobile/src/i18n/language.ts. */
const languageStore = {
  LANGUAGE_STORAGE_KEY: "b4f.settings.language",
  LANGUAGES: [
    { code: "vi", name: "Tiếng Việt" },
    { code: "en", name: "English" },
  ],
  isLanguage: (value) => LANGUAGE_CODES.includes(value),
  initLanguage: () => {},
  getLanguage: () => language,
  setLanguage: (next) => setMobileLanguage(next),
  subscribeLanguage: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  useLanguage: () => language,
};

const stubs = new Map([[path.join(mobileSrc, "i18n", "language.ts"), languageStore]]);
const loaded = new Map();

function setMobileLanguage(next) {
  if (!LANGUAGE_CODES.includes(next)) throw new Error(`mobile-module: unknown language "${next}"`);
  language = next;
  for (const listener of listeners) listener();
}

function getMobileLanguage() {
  return language;
}

/** The file an import of a mobile file points to, or null for a package. */
function resolveImport(request, fromFile) {
  let base;
  if (request.startsWith("@/")) base = path.join(mobileSrc, request.slice(2));
  else if (request.startsWith(".")) base = path.resolve(path.dirname(fromFile), request);
  else return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`mobile-module: cannot find "${request}", imported by ${fromFile}`);
}

function loadFile(file) {
  if (stubs.has(file)) return stubs.get(file);
  if (loaded.has(file)) return loaded.get(file).exports;

  const output = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  // Registered before it runs, so a circular import gets the partial exports instead of looping.
  loaded.set(file, mod);
  const requireFrom = (request) => {
    const target = resolveImport(request, file);
    if (target) return loadFile(target);
    try {
      return require(request);
    } catch (error) {
      throw new Error(`mobile-module: ${file} imports "${request}", which cannot be loaded in Node (${error.message})`);
    }
  };
  const run = vm.runInThisContext(
    `(function (exports, require, module, __filename, __dirname) {${output}\n})`,
    { filename: file },
  );
  try {
    run(mod.exports, requireFrom, mod, file, path.dirname(file));
  } catch (error) {
    loaded.delete(file);
    throw error;
  }
  return mod.exports;
}

/** `relativePath` is under apps/mobile/src, for example "lib/kit.ts". */
function loadMobileModule(relativePath) {
  // React Native's global; the dictionary reader only uses it to print warnings.
  if (typeof globalThis.__DEV__ === "undefined") globalThis.__DEV__ = false;
  const file = path.join(mobileSrc, relativePath);
  if (!fs.existsSync(file)) throw new Error(`mobile-module: no file ${file}`);
  return loadFile(file);
}

module.exports = { loadMobileModule, setMobileLanguage, getMobileLanguage, mobileSrc };
