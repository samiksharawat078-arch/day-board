// check.mjs: checks your code the way a reviewer would.
//
// Run it in this folder:
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It reads your files fresh
// every time, so just run it again after a change. The checks read your HTML and CSS as text and call your
// JavaScript functions with values of their own, so they run without a browser. You do not need to change
// this file.

import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// near(actual, wanted): numbers equal to within a small tolerance (for sums of decimals).
function near(actual, wanted, what = '', tolerance = 1e-6) {
  if (typeof actual !== 'number' || !(Math.abs(actual - wanted) <= tolerance)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${wanted}`);
  }
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// randomFrom(0.5, 0.1): a stand-in for Math.random that gives these numbers in turn, then again.
function randomFrom(...values) {
  let i = 0;
  const random = () => {
    random.calls += 1;
    const v = values[i % values.length];
    i += 1;
    return v;
  };
  random.calls = 0;
  return random;
}

// fakeStorage(): a stand-in for localStorage. Like the real one, it keeps every value as text.
function fakeStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  return {
    data,
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => (data.has(String(k)) ? data.get(String(k)) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
    clear: () => { data.clear(); },
  };
}

// load('./tasks.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "tasks.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (err.name === 'ReferenceError' && /\b(document|window|localStorage|requestAnimationFrame)\b/.test(err.message)) {
    text += '\nThe checks run without a page: keep code that uses the page in main.js';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- reading your HTML and CSS files
// The checks read your files as text, the way a reviewer reads the source. They never open a browser, so
// what a page looks like is for you to test by hand (the test plan in the guide).

// fileText('index.html'): the text of a file in this folder, or a FAIL that says it is missing.
function fileText(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing: it should be in this folder, next to check.mjs`);
  return readFileSync(full, 'utf8');
}

// fileExists('images/one.webp'), and fileSize('images/one.webp') in bytes.
function fileExists(file) {
  return existsSync(path.join(HERE, file));
}

function fileSize(file) {
  return statSync(path.join(HERE, file)).size;
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source',
  'track', 'wbr']);
const RAW_TAGS = new Set(['script', 'style', 'textarea', 'title']);
const TAG_RE = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<[/]([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*([/]?)>/g;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '(c)', middot: '-' };

function decode(textIn) {
  return textIn.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[name.toLowerCase()] ?? all;
  });
}

// page('index.html'): the page as a tree. Each element is { tag, attrs, children, parent, line, file }, and
// the text between tags is kept as { text } children. find(), first() and text() below work on it.
// parseHtml(text, name) does the same for HTML that is not in a file, such as what a component draws.
function page(file) {
  return parseHtml(fileText(file), file);
}

function parseHtml(source, file) {
  const starts = [0];
  for (let i = source.indexOf('\n'); i !== -1; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
  const lineOf = (index) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= index) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
  const root = { tag: '#document', attrs: {}, children: [], parent: null, line: 1, file };
  let node = root;
  let last = 0;
  const re = new RegExp(TAG_RE.source, 'g');
  for (let m = re.exec(source); m; m = re.exec(source)) {
    if (m.index > last) node.children.push({ text: decode(source.slice(last, m.index)) });
    last = re.lastIndex;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let n = node; n && n !== root; n = n.parent) {
        if (n.tag === name) {
          node = n.parent;
          break;
        }
      }
    } else if (m[2]) {
      const name = m[2].toLowerCase();
      const attrs = {};
      for (const a of m[3].matchAll(ATTR_RE)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      const el = { tag: name, attrs, children: [], parent: node, line: lineOf(m.index), file };
      node.children.push(el);
      if (RAW_TAGS.has(name)) {
        const close = source.toLowerCase().indexOf(`</${name}`, last);
        const end = close === -1 ? source.length : close;
        el.children.push({ text: name === 'title' || name === 'textarea' ? decode(source.slice(last, end)) : source.slice(last, end) });
        last = close === -1 ? source.length : source.indexOf('>', close) + 1;
        re.lastIndex = last;
      } else if (!VOID_TAGS.has(name) && !m[4]) {
        node = el;
      }
    }
  }
  if (last < source.length) node.children.push({ text: decode(source.slice(last)) });
  return root;
}

function parseSelector(selector) {
  const steps = [];
  let comb = ' ';
  for (const token of selector.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/)) {
    if (token === '>') {
      comb = '>';
      continue;
    }
    const m = /^([a-zA-Z][\w-]*|\*)?((?:#[\w-]+|\.[\w-]+|\[[^\]]+\])*)$/.exec(token);
    if (!m) throw new Error(`check.mjs cannot read the selector "${selector}"`);
    const simple = { tag: m[1] && m[1] !== '*' ? m[1].toLowerCase() : null, id: null, classes: [], attrs: [] };
    for (const part of m[2].match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]/g) || []) {
      if (part[0] === '#') simple.id = part.slice(1);
      else if (part[0] === '.') simple.classes.push(part.slice(1));
      else {
        const a = /^\[\s*([\w:-]+)\s*(?:([~^$*|]?=)\s*["']?([^"'\]]*)["']?\s*)?\]$/.exec(part);
        simple.attrs.push({ name: a[1].toLowerCase(), op: a[2] || null, value: a[3] ?? null });
      }
    }
    steps.push({ simple, comb });
    comb = ' ';
  }
  return steps;
}

function matchesSimple(el, s) {
  if (!el.tag || el.tag === '#document') return false;
  if (s.tag && el.tag !== s.tag) return false;
  if (s.id && el.attrs.id !== s.id) return false;
  const classes = (el.attrs.class || '').split(/\s+/);
  if (s.classes.some((c) => !classes.includes(c))) return false;
  return s.attrs.every(({ name, op, value }) => {
    if (!(name in el.attrs)) return false;
    const v = el.attrs[name];
    if (op === '=') return v === value;
    if (op === '^=') return v.startsWith(value);
    if (op === '$=') return v.endsWith(value);
    if (op === '*=') return v.includes(value);
    if (op === '~=') return v.split(/\s+/).includes(value);
    return true;
  });
}

function matchesAt(el, steps, i) {
  if (!matchesSimple(el, steps[i].simple)) return false;
  if (i === 0) return true;
  if (steps[i].comb === '>') return Boolean(el.parent) && matchesAt(el.parent, steps, i - 1);
  for (let p = el.parent; p; p = p.parent) if (matchesAt(p, steps, i - 1)) return true;
  return false;
}

function allElements(root) {
  const out = [];
  const walk = (n) => {
    for (const c of n.children || []) {
      if (c.tag) {
        out.push(c);
        walk(c);
      }
    }
  };
  walk(root);
  return out;
}

// find(root, 'section > h2'): every element inside root that matches, in page order. A selector is tags,
// #ids, .classes and [attributes] (also [attr="value"], ^= $= *= ~=), joined by spaces or >.
function find(root, selector) {
  const steps = parseSelector(selector);
  return allElements(root).filter((el) => matchesAt(el, steps, steps.length - 1));
}

// first(root, 'h1'): the first match, or null.
function first(root, selector) {
  return find(root, selector)[0] ?? null;
}

function rawText(n) {
  if (n.text !== undefined) return n.text;
  if (n.tag === 'script' || n.tag === 'style' || n.tag === 'template') return '';
  if (n.tag === 'br') return ' ';
  if (n.tag === 'img') return ` ${n.attrs.alt ?? ''} `;
  return n.children.map(rawText).join('');
}

// text(el): the words inside an element (with the alt text of images), runs of spaces made one.
function text(el) {
  return el ? rawText(el).replace(/\s+/g, ' ').trim() : '';
}

// at(el): "index.html line 12", for messages.
function at(el) {
  return `${el.file} line ${el.line}`;
}

// tagOf(el): a short picture of an element for messages, such as <img src="photo.webp">.
function tagOf(el) {
  const keys = ['id', 'class', 'href', 'src', 'name', 'type', 'for'].filter((k) => k in el.attrs);
  return `<${el.tag}${keys.map((k) => ` ${k}="${el.attrs[k]}"`).join('')}>`;
}

// css('style.css'): the rules of a style sheet, in order: { selectors, decls, media, line, file }. A rule
// inside @media keeps its condition in media (null outside); @keyframes and @font-face are left out.
// decls maps each property (lower case) to its last value, as written.
function css(file) {
  const source = fileText(file).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const rules = [];
  let i = 0;
  const lineAt = (pos) => source.slice(0, pos).split('\n').length;
  const skipBlock = () => {
    let depth = 1;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
      i += 1;
    }
  };
  const readBlock = (media) => {
    while (i < source.length) {
      const open = source.indexOf('{', i);
      const close = source.indexOf('}', i);
      const semi = source.indexOf(';', i);
      if (close !== -1 && (open === -1 || close < open)) {
        i = close + 1;
        return;
      }
      if (open === -1) {
        i = source.length;
        return;
      }
      if (semi !== -1 && semi < open && source.slice(i, semi).trim().startsWith('@')) {
        i = semi + 1;
        continue;
      }
      const prelude = source.slice(i, open).trim();
      const line = lineAt(open);
      i = open + 1;
      if (/^@media/i.test(prelude)) {
        const inner = prelude.replace(/^@media\s*/i, '');
        readBlock(media ? `${media} and ${inner}` : inner);
        continue;
      }
      if (/^@(supports|layer|container)/i.test(prelude)) {
        readBlock(media);
        continue;
      }
      if (prelude.startsWith('@')) {
        skipBlock();
        continue;
      }
      const end = source.indexOf('}', i);
      const body = source.slice(i, end === -1 ? source.length : end);
      i = end === -1 ? source.length : end + 1;
      const decls = {};
      for (const part of body.split(';')) {
        const c = part.indexOf(':');
        if (c > 0) decls[part.slice(0, c).trim().toLowerCase()] = part.slice(c + 1).trim().replace(/\s+/g, ' ');
      }
      const selectors = prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
      rules.push({ selectors, decls, media, line, file });
    }
  };
  readBlock(null);
  return rules;
}

// rulesFor(rules, '.card'): the rules whose selector list has exactly this selector.
function rulesFor(rules, selector) {
  const wanted = selector.trim().replace(/\s+/g, ' ');
  return rules.filter((r) => r.selectors.includes(wanted));
}

// prop(rules, '.card', 'display'): the last value given to a property for a selector, outside media
// queries; prop(rules, '.card', 'display', 'min-width') looks only inside media queries whose condition
// includes that text. null when it is never set.
function prop(rules, selector, property, mediaText = null) {
  let value = null;
  for (const r of rulesFor(rules, selector)) {
    const inMedia = mediaText === null ? r.media === null : r.media !== null && r.media.includes(mediaText);
    if (inMedia && property in r.decls) value = r.decls[property];
  }
  return value;
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'done') finish(null);         // every check ran: stop the thread, even if a tool it used is open
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your code\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

// Day Board: the page (index.html), the tasks (tasks.js), saving them (storage.js) and the page script (main.js).
const html = () => page('index.html');

const board = () => [
  { id: 1, text: 'Revise the flexbox notes', done: true },
  { id: 2, text: 'Push the landing page', done: false },
  { id: 4, text: 'Write the README', done: false },
];

// A stand-in for localStorage: the same getItem and setItem, kept in a Map.
function memory(start = {}) {
  const data = new Map(Object.entries(start));
  return { data, getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => { data.set(key, String(value)); } };
}
const refusing = {
  getItem() { throw new Error('SecurityError: storage is turned off'); },
  setItem() { throw new Error('QuotaExceededError: storage is full'); },
};

// main.js without its comments, so a TODO comment that names a function does not count as a call.
const script = () => fileText('main.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// ---------------------------------------------------------------- the page (given)
check('the head is complete: lang, charset, viewport, title, description, stylesheet, module script', () => {
  const doc = html();
  ok(first(doc, 'html[lang]') && first(doc, 'meta[charset]') && first(doc, 'meta[name="viewport"]')
    && first(doc, 'title') && first(doc, 'meta[name="description"]'), 'a line of the head is missing');
  ok(first(doc, 'link[rel="stylesheet"][href="style.css"]'), 'no link to style.css');
  ok(first(doc, 'script[type="module"][src="main.js"]'), 'no <script type="module" src="main.js">');
});

// ---------------------------------------------------------------- the form (TODO 1)
check('the form: form#new-task with a text box and a submit button', () => {
  const doc = html();
  const form = first(doc, 'form#new-task');
  ok(form, 'no <form id="new-task"> yet (TODO 1)');
  const box = first(form, 'input#task-text');
  if (!box) fail('the form has no <input id="task-text"> (TODO 1)');
  ok((box.attrs.type || 'text') === 'text', `${at(box)}: the box should be type="text"`);
  const button = first(form, 'button[type="submit"]');
  ok(button && text(button).trim() !== '', 'the form needs a <button type="submit"> with a word on it, such as Add');
});

check('the box has a label: label for="task-text" (a placeholder is not a label)', () => {
  const label = find(html(), 'label').find((l) => l.attrs.for === 'task-text');
  ok(label, 'no <label for="task-text"> yet (TODO 1)');
  ok(text(label).trim() !== '', `${at(label)}: the label has no words`);
});

check('the box is required and takes at most MAX_LENGTH characters, as tasks.js does', async () => {
  const { MAX_LENGTH } = await load('./tasks.js');
  const box = first(html(), 'input#task-text');
  if (!box) fail('no <input id="task-text"> yet (TODO 1)');
  ok('required' in box.attrs, `${at(box)}: add required, so the browser stops an empty task`);
  ok(box.attrs.maxlength === String(MAX_LENGTH), `${at(box)}: maxlength should be ${MAX_LENGTH}, the same as MAX_LENGTH`);
});

check('messages are read out: an element with id="status" and role="status"', () => {
  const status = first(html(), '#status');
  ok(status, 'no element with id="status" yet (TODO 1)');
  ok(status.attrs.role === 'status' || status.attrs['aria-live'] === 'polite',
    `${at(status)}: add role="status", so screen readers read the messages out`);
});

// ---------------------------------------------------------------- the list (TODO 2)
check('the filters: buttons All, Active and Done with data-filter and aria-pressed', () => {
  const buttons = find(html(), '.filters button');
  ok(buttons.length === 3, `found ${buttons.length} buttons in .filters: there should be three (TODO 2)`);
  expect(buttons.map((b) => b.attrs['data-filter']), ['all', 'active', 'done'], 'their data-filter values');
  for (const b of buttons) ok(b.attrs.type === 'button', `${at(b)}: add type="button"`);
  expect(buttons.map((b) => b.attrs['aria-pressed']), ['true', 'false', 'false'], 'their aria-pressed at the start');
});

check('the filters are a named group: role="group" and an aria-label', () => {
  const group = first(html(), '.filters');
  ok(group, 'no element with class="filters" yet (TODO 2)');
  ok(group.attrs.role === 'group' && (group.attrs['aria-label'] || '').trim() !== '',
    `${at(group)}: add role="group" and aria-label="Show", so a screen reader says what the buttons are for`);
});

check('the list and what goes around it: ul#task-list, #empty, #count and button#clear-done', () => {
  const doc = html();
  ok(first(doc, 'ul#task-list'), 'no <ul id="task-list"> yet (TODO 2)');
  ok(first(doc, '#empty'), 'no element with id="empty" yet (TODO 2)');
  ok(first(doc, '#count'), 'no element with id="count" yet (TODO 2)');
  const clear = first(doc, 'button#clear-done');
  ok(clear && clear.attrs.type === 'button', 'no <button type="button" id="clear-done"> yet (TODO 2)');
});

// ---------------------------------------------------------------- the tasks (TODOs 3 to 5)
check('cleanText trims the ends and makes each run of spaces one space', async () => {
  const { cleanText } = await load('./tasks.js');
  expect(cleanText('  Buy   milk '), 'Buy milk', "cleanText('  Buy   milk ')");
  expect(cleanText('Read chapter 4'), 'Read chapter 4', "cleanText('Read chapter 4')");
});

check('cleanText throws a message a person can read for empty or too long text', async () => {
  const { cleanText, MAX_LENGTH } = await load('./tasks.js');
  for (const empty of ['', '    ']) {
    const message = throws(() => cleanText(empty), `cleanText('${empty}')`);
    ok(/\w{3}/.test(message), `cleanText('${empty}') threw an Error with no words: give it a message`);
  }
  expect(cleanText('x'.repeat(MAX_LENGTH)).length, MAX_LENGTH, `a task of exactly ${MAX_LENGTH} characters`);
  throws(() => cleanText('x'.repeat(MAX_LENGTH + 1)), `a task of ${MAX_LENGTH + 1} characters`);
});

check('addTask adds a task at the end, with the next id and done: false', async () => {
  const { addTask } = await load('./tasks.js');
  expect(addTask([], ' Plan the week '), [{ id: 1, text: 'Plan the week', done: false }], "addTask([], ' Plan the week ')");
  const next = addTask(board(), 'Call the library');
  expect(next.length, 4, 'the board after one more task: its length');
  expect(next[3], { id: 5, text: 'Call the library', done: false }, 'the new task (the largest id so far is 4)');
});

check('addTask leaves the array it was given unchanged', async () => {
  const { addTask } = await load('./tasks.js');
  const before = board();
  const next = addTask(before, 'Call the library');
  expect(before, board(), 'the array after addTask');
  ok(next !== before, 'addTask returned the same array it was given: return a new one');
});

check('toggleTask flips done on one task only', async () => {
  const { toggleTask } = await load('./tasks.js');
  expect(toggleTask(board(), 2).map((t) => t.done), [true, true, false], 'toggleTask(board, 2): done of each task');
  expect(toggleTask(board(), 1).map((t) => t.done), [false, false, false], 'toggleTask(board, 1): done of each task');
  expect(toggleTask(board(), 99), board(), 'toggleTask with an id that is not there');
});

check('editTask changes the words of one task, cleaned, and throws on empty words', async () => {
  const { editTask } = await load('./tasks.js');
  expect(editTask(board(), 4, ' Write  the README  '), [board()[0], board()[1], { id: 4, text: 'Write the README', done: false }],
    "editTask(board, 4, ' Write  the README  ')");
  expect(editTask(board(), 2, 'Push Kettle Lane')[1], { id: 2, text: 'Push Kettle Lane', done: false }, 'editTask(board, 2, ...)');
  throws(() => editTask(board(), 2, '   '), 'editTask with only spaces');
});

check('removeTask takes one task out, and clearDone takes out the done ones', async () => {
  const { removeTask, clearDone } = await load('./tasks.js');
  expect(removeTask(board(), 2).map((t) => t.id), [1, 4], 'removeTask(board, 2): the ids left');
  expect(removeTask(board(), 99), board(), 'removeTask with an id that is not there');
  expect(clearDone(board()).map((t) => t.id), [2, 4], 'clearDone(board): the ids left');
});

check('toggleTask, editTask, removeTask and clearDone never change what they were given', async () => {
  const m = await load('./tasks.js');
  const calls = [['toggleTask', (b) => m.toggleTask(b, 1)], ['editTask', (b) => m.editTask(b, 1, 'New words')],
    ['removeTask', (b) => m.removeTask(b, 1)], ['clearDone', (b) => m.clearDone(b)]];
  for (const [name, call] of calls) {
    const before = board();
    const first = before[0];
    call(before);
    expect(before, board(), `the array after ${name}`);
    ok(before[0] === first, `${name} replaced a task inside the array it was given`);
  }
});

check('filterTasks gives all, active or done tasks, and all for a filter it does not know', async () => {
  const { filterTasks } = await load('./tasks.js');
  expect(filterTasks(board(), 'all').map((t) => t.id), [1, 2, 4], "filterTasks(board, 'all')");
  expect(filterTasks(board(), 'active').map((t) => t.id), [2, 4], "filterTasks(board, 'active')");
  expect(filterTasks(board(), 'done').map((t) => t.id), [1], "filterTasks(board, 'done')");
  expect(filterTasks(board(), 'urgent').map((t) => t.id), [1, 2, 4], "filterTasks(board, 'urgent')");
});

check('leftText: No tasks yet, All done, 1 task left, and 2 tasks left', async () => {
  const { leftText } = await load('./tasks.js');
  expect(leftText([]), 'No tasks yet', 'leftText of an empty board');
  expect(leftText(board().map((t) => ({ ...t, done: true }))), 'All done', 'leftText when every task is done');
  expect(leftText(board().slice(0, 2)), '1 task left', 'leftText with one task not done');
  expect(leftText(board()), '2 tasks left', 'leftText with two tasks not done');
});

// ---------------------------------------------------------------- saving (TODO 6)
check('saveTasks stores the tasks as JSON under STORAGE_KEY and returns true', async () => {
  const { saveTasks, STORAGE_KEY } = await load('./storage.js');
  expect(STORAGE_KEY, 'day-board.tasks', 'STORAGE_KEY');
  const store = memory();
  expect(saveTasks(store, board()), true, 'what saveTasks returned');
  const saved = store.data.get(STORAGE_KEY);
  ok(typeof saved === 'string', `nothing was stored under '${STORAGE_KEY}'`);
  expect(JSON.parse(saved), board(), 'the stored text, read back with JSON.parse');
});

check('saveTasks returns false, and does not crash, when the browser refuses to store', async () => {
  const { saveTasks } = await load('./storage.js');
  let result;
  try {
    result = saveTasks(refusing, board());
  } catch (err) {
    if (/^TODO/.test(err.message)) throw err;
    fail(`saveTasks threw "${err.message}": catch the error from setItem and return false`);
  }
  expect(result, false, 'what saveTasks returned when setItem threw');
});

check('loadTasks gives back what was saved, and [] when nothing is stored yet', async () => {
  const { saveTasks, loadTasks } = await load('./storage.js');
  expect(loadTasks(memory()), [], 'loadTasks with nothing stored');
  const store = memory();
  saveTasks(store, board());
  expect(loadTasks(store), board(), 'loadTasks after saveTasks');
});

check('loadTasks never trusts what is stored: bad JSON, not an array, broken entries, storage off', async () => {
  const { loadTasks, STORAGE_KEY } = await load('./storage.js');
  const stored = (value) => memory({ [STORAGE_KEY]: value });
  const tryLoad = (store, what) => {
    try {
      return loadTasks(store);
    } catch (err) {
      if (/^TODO/.test(err.message)) throw err;
      return fail(`${what}: loadTasks threw "${err.message}"; give [] instead`);
    }
  };
  expect(tryLoad(stored('{not json'), 'text that is not JSON'), [], 'text that is not JSON');
  expect(tryLoad(stored('{"id": 1}'), 'an object, not an array'), [], 'an object, not an array');
  const mixed = JSON.stringify([{ id: 1, text: 'Keep me', done: false }, { id: 'two', text: 'x', done: false },
    { id: 3, text: '   ', done: true }, null, { id: 4, text: 'Done one', done: 'yes' }, { id: 5, text: 'Me too', done: true }]);
  expect(tryLoad(stored(mixed), 'a mixed list').map((t) => t.id), [1, 5], 'the ids kept from a list with broken entries');
  expect(tryLoad(refusing, 'getItem threw'), [], 'loadTasks when getItem throws');
});

// ---------------------------------------------------------------- the page script (TODOs 7 and 8)
check('main.js never puts text in with innerHTML, outerHTML or insertAdjacentHTML', () => {
  const lines = fileText('main.js').split('\n');
  lines.forEach((line, i) => {
    if (/^\s*\/\//.test(line)) return;
    if (/\.(innerHTML|outerHTML)\s*\+?=(?!=)/.test(line) && !/innerHTML\s*=\s*(''|""|``)\s*;?\s*$/.test(line)) {
      fail(`main.js line ${i + 1}: setting innerHTML runs any HTML inside a task's words. Use textContent`);
    }
    if (/insertAdjacentHTML|document\.write/.test(line)) {
      fail(`main.js line ${i + 1}: this turns text into HTML. Build elements with createElement and use textContent`);
    }
  });
});

check('main.js builds each task with createElement: an li, a checkbox and a label', () => {
  const code = script();
  ok(/createElement\(\s*['"]li['"]\s*\)/.test(code), "taskItem() does not make an li with document.createElement('li') yet (TODO 7)");
  ok(/createElement\(\s*['"]label['"]\s*\)/.test(code), "taskItem() does not make a label with createElement('label') yet (TODO 7)");
  ok(/replaceChildren\(|\.(textContent|innerHTML)\s*=\s*(''|"")/.test(code),
    'drawList() should empty the list before it fills it: $(\'#task-list\').replaceChildren() (TODO 7)');
});

check('main.js adds a task on submit: preventDefault, then addTask', () => {
  const code = script();
  ok(/addTask\s*\(/.test(code), 'main.js does not call addTask yet: the submit listener should (TODO 8)');
  ok(/preventDefault\s*\(/.test(code), 'the submit listener should call event.preventDefault(), or the page reloads (TODO 8)');
});

check('main.js ticks, deletes and edits: toggleTask, removeTask, editTask, and Escape to cancel', () => {
  const code = script();
  for (const name of ['toggleTask', 'removeTask', 'editTask']) {
    ok(new RegExp(`${name}\\s*\\(`).test(code), `main.js does not call ${name} yet: the list's listeners should (TODO 8)`);
  }
  ok(/['"]Escape['"]/.test(code), "the edit box should close on the Escape key: event.key === 'Escape' (TODO 8)");
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
parentPort.postMessage({ type: 'done' });
