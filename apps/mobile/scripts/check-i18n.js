#!/usr/bin/env node
/* global __dirname */
/**
 * The two checks of the app's languages (logic.md 29.2 LG2, plan.md 42.4).
 *
 * 1. Dictionaries (src/i18n/locales): every entry has every language, no text
 *    is empty, no English text is a copy of a Vietnamese one, and both
 *    languages use the same {marks}. A failure here always exits with 1.
 * 2. Inventory: string literals, template strings and JSX text outside
 *    src/i18n that still contain Vietnamese letters, counted per folder and
 *    per file. This is the work list of the conversion (plan.md 42.3).
 *
 *   node scripts/check-i18n.js                      both checks
 *   node scripts/check-i18n.js --strict             exit with 1 while any hard-coded Vietnamese string remains
 *   node scripts/check-i18n.js src/features/hub     inventory of these folders or files only
 *   node scripts/check-i18n.js --list src/match     print every remaining string with its line
 *   node scripts/check-i18n.js --plain              also list text without Vietnamese letters that is written
 *                                                   straight into JSX ("HLV", "Story"): to review by hand
 *
 * It adds no dependency: files are read with the TypeScript the project already has.
 */
const fs = require('fs');
const path = require('path');

const mobileRoot = path.resolve(__dirname, '..');
const srcDir = path.join(mobileRoot, 'src');
const i18nDir = path.join(srcDir, 'i18n');
const localesDir = path.join(i18nDir, 'locales');

let ts;
try {
  ts = require(require.resolve('typescript', { paths: [mobileRoot] }));
} catch {
  console.error('check-i18n: the "typescript" package is missing. Run npm install in apps/mobile first.');
  process.exit(2);
}

/** Letters that Vietnamese has and English does not. */
const VIETNAMESE = /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/iu;
const WORD = /\p{L}{2,}/u;
const KEY_SHAPE = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/;
const PLURAL_FORMS = ['one', 'other'];
/** Props whose value is shown or read to the player (for --plain). */
const TEXT_PROPS = new Set([
  'label',
  'title',
  'hint',
  'placeholder',
  'message',
  'status',
  'eyebrow',
  'accessibilityLabel',
  'accessibilityHint',
  'confirmLabel',
  'cancelLabel',
  'actionLabel',
]);

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const scopes = args.filter((arg) => !arg.startsWith('--')).map((arg) => toPosix(path.resolve(process.cwd(), arg)));
const strict = flags.has('--strict');
const list = flags.has('--list');
const plain = flags.has('--plain');

function toPosix(file) {
  return file.split(path.sep).join('/');
}

function relative(file) {
  return toPosix(path.relative(mobileRoot, file));
}

function hasVietnamese(text) {
  return VIETNAMESE.test(text.normalize('NFC'));
}

// ---------------------------------------------------------------------------
// 1. Dictionaries
// ---------------------------------------------------------------------------

const loaded = new Map();

function resolveModule(base) {
  for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Runs a TypeScript file of src/i18n in Node. Such a file may only import its neighbours. */
function loadModule(file) {
  if (loaded.has(file)) return loaded.get(file).exports;
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const moduleObject = { exports: {} };
  loaded.set(file, moduleObject);
  const localRequire = (specifier) => {
    const target = specifier.startsWith('.') ? resolveModule(path.resolve(path.dirname(file), specifier)) : null;
    if (!target || !target.startsWith(i18nDir)) {
      throw new Error(
        `${relative(file)} imports "${specifier}". A dictionary file may only import from src/i18n (../define).`,
      );
    }
    return loadModule(target);
  };
  new Function('exports', 'require', 'module', outputText)(moduleObject.exports, localRequire, moduleObject);
  return moduleObject.exports;
}

function marksOf(message) {
  const texts = typeof message === 'string' ? [message] : Object.values(message);
  const marks = new Set();
  for (const text of texts) {
    for (const match of String(text).matchAll(/\{(\w+)\}/g)) marks.add(match[1]);
  }
  return [...marks].sort().join(', ');
}

/** The reason a message is not valid, or null. */
function messageProblem(message) {
  if (typeof message === 'string') return message.trim() ? null : 'is empty';
  if (!message || typeof message !== 'object') return 'is not a text';
  const forms = Object.keys(message);
  const unknown = forms.filter((form) => !PLURAL_FORMS.includes(form));
  if (unknown.length) return `has unknown plural form "${unknown[0]}" (use one and other)`;
  for (const form of PLURAL_FORMS) {
    if (typeof message[form] !== 'string' || !message[form].trim()) return `has no "${form}" form`;
  }
  return null;
}

function sameText(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function checkDictionaries() {
  const errors = [];
  const warnings = [];
  let languages;
  let dictionaries;
  try {
    languages = loadModule(path.join(i18nDir, 'define.ts')).LANGUAGE_CODES;
    dictionaries = loadModule(path.join(localesDir, 'index.ts')).dictionaries;
  } catch (error) {
    return { errors: [`Could not load the dictionaries: ${error.message}`], warnings, keys: 0, namespaces: 0 };
  }
  const [source, ...others] = languages;

  // Every file of the folder is a registered namespace, under its own name.
  const files = fs
    .readdirSync(localesDir)
    .filter((name) => name.endsWith('.ts') && name !== 'index.ts')
    .map((name) => name.slice(0, -3));
  for (const name of files) {
    if (!(name in dictionaries)) errors.push(`locales/${name}.ts is not registered in locales/index.ts.`);
  }
  for (const name of Object.keys(dictionaries)) {
    if (!files.includes(name)) errors.push(`Namespace "${name}" has no file locales/${name}.ts.`);
  }

  let keys = 0;
  for (const [namespace, entries] of Object.entries(dictionaries)) {
    for (const [key, entry] of Object.entries(entries ?? {})) {
      keys += 1;
      const id = `${namespace}.${key}`;
      if (!KEY_SHAPE.test(key)) errors.push(`${id}: a key is made of letters, digits, _ and dots.`);
      if (!entry || typeof entry !== 'object') {
        errors.push(`${id}: is not an entry of the form { ${languages.join(', ')} }.`);
        continue;
      }

      const missing = languages.filter((language) => !(language in entry));
      const extra = Object.keys(entry).filter((language) => !languages.includes(language));
      for (const language of missing) errors.push(`${id}: has no "${language}" text.`);
      for (const language of extra) errors.push(`${id}: "${language}" is not a language of the app.`);

      let valid = missing.length === 0;
      for (const language of languages) {
        if (!(language in entry)) continue;
        const problem = messageProblem(entry[language]);
        if (problem) {
          errors.push(`${id}: the "${language}" text ${problem}.`);
          valid = false;
        }
      }
      if (!valid) continue;

      const sourceText = JSON.stringify(entry[source]);
      for (const language of others) {
        if (sameText(entry[language], entry[source]) && hasVietnamese(sourceText)) {
          errors.push(`${id}: the "${language}" text is a copy of the Vietnamese one.`);
        } else if (hasVietnamese(JSON.stringify(entry[language]))) {
          warnings.push(`${id}: the "${language}" text still has Vietnamese letters.`);
        }
        if (marksOf(entry[language]) !== marksOf(entry[source])) {
          errors.push(
            `${id}: marks differ, "${source}" has {${marksOf(entry[source])}} and "${language}" has {${marksOf(entry[language])}}.`,
          );
        }
      }
    }
  }
  return { errors, warnings, keys, namespaces: Object.keys(dictionaries).length };
}

// ---------------------------------------------------------------------------
// 2. Inventory of hard-coded strings
// ---------------------------------------------------------------------------

function sourceFiles(dir, out = []) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) {
      if (file !== i18nDir) sourceFiles(file, out);
    } else if (/\.tsx?$/.test(item.name) && !item.name.endsWith('.d.ts')) {
      out.push(file);
    }
  }
  return out;
}

function inScope(file) {
  if (!scopes.length) return true;
  const posix = toPosix(file);
  return scopes.some((scope) => posix === scope || posix.startsWith(`${scope}/`));
}

function clip(text) {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > 96 ? `${oneLine.slice(0, 95)}…` : oneLine;
}

/** { vietnamese: [{ line, text }], plain: [{ line, text }] } of one file. */
function scanFile(file) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = { vietnamese: [], plain: [] };

  const record = (node, text, isJsxCopy) => {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    if (hasVietnamese(text)) found.vietnamese.push({ line, text: clip(text) });
    else if (isJsxCopy && WORD.test(text)) found.plain.push({ line, text: clip(text) });
  };

  const visit = (node) => {
    if (ts.isJsxText(node)) {
      record(node, node.text, true);
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const attribute = node.parent && ts.isJsxAttribute(node.parent) ? node.parent.name.getText(source) : null;
      record(node, node.text, attribute !== null && TEXT_PROPS.has(attribute));
    } else if (ts.isTemplateExpression(node)) {
      record(node, node.head.text + node.templateSpans.map((span) => `\${…}${span.literal.text}`).join(''), false);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** src/features/hub/HubScreen.tsx → src/features/hub; src/match/Ball.tsx → src/match. */
function folderOf(file) {
  const parts = relative(file).split('/');
  const depth = parts[1] === 'features' ? 3 : 2;
  return parts.slice(0, Math.min(depth, parts.length - 1)).join('/');
}

function printTable(title, rows) {
  if (!rows.length) return;
  const width = Math.max(...rows.map(([name]) => name.length));
  console.log(`\n${title}`);
  for (const [name, count] of rows) console.log(`  ${name.padEnd(width)}  ${String(count).padStart(5)}`);
}

function inventory() {
  const perFile = [];
  const perFolder = new Map();
  const plainRows = [];
  let total = 0;
  let plainTotal = 0;

  for (const file of sourceFiles(srcDir).filter(inScope).sort()) {
    const found = scanFile(file);
    plainTotal += found.plain.length;
    if (found.plain.length) plainRows.push([file, found.plain]);
    if (!found.vietnamese.length) continue;
    total += found.vietnamese.length;
    perFile.push([file, found.vietnamese]);
    const folder = folderOf(file);
    perFolder.set(folder, (perFolder.get(folder) ?? 0) + found.vietnamese.length);
  }

  const where = scopes.length ? ` in ${scopes.map((scope) => relative(scope)).join(', ')}` : ' outside src/i18n';
  console.log(`\nHard-coded Vietnamese strings${where}: ${total} in ${perFile.length} files`);
  printTable(
    'By folder',
    [...perFolder].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  );
  printTable(
    'By file',
    perFile.map(([file, items]) => [relative(file), items.length]),
  );

  if (list) {
    for (const [file, items] of perFile) {
      console.log(`\n${relative(file)}`);
      for (const item of items) console.log(`  ${String(item.line).padStart(4)}  ${item.text}`);
    }
  }

  if (plain) {
    console.log(`\nText without Vietnamese letters written straight into JSX: ${plainTotal} (review by hand)`);
    for (const [file, items] of plainRows) {
      console.log(`\n${relative(file)}`);
      for (const item of items) console.log(`  ${String(item.line).padStart(4)}  ${item.text}`);
    }
  } else if (plainTotal) {
    console.log(
      `\nAlso ${plainTotal} pieces of text without Vietnamese letters are written straight into JSX ("HLV", "Story").`,
    );
    console.log('They never fail this check. List them with --plain and review them by hand.');
  }
  return total;
}

// ---------------------------------------------------------------------------

const dictionaries = checkDictionaries();
console.log(`Dictionaries: ${dictionaries.keys} keys in ${dictionaries.namespaces} namespaces`);
for (const warning of dictionaries.warnings) console.log(`  warning  ${warning}`);
for (const error of dictionaries.errors) console.log(`  error    ${error}`);
if (!dictionaries.errors.length) console.log('  every key has both languages');

const remaining = inventory();

if (dictionaries.errors.length) {
  console.error(`\ncheck-i18n: ${dictionaries.errors.length} dictionary error(s).`);
  process.exit(1);
}
if (strict && remaining > 0) {
  console.error(`\ncheck-i18n --strict: ${remaining} hard-coded Vietnamese string(s) remain.`);
  process.exit(1);
}
