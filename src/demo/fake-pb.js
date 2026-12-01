// A stand-in for PocketBase that lives in the page: the unchanged app talks to
// it through `fetch`, and it answers from a small store kept in localStorage.
// Only the parts of the PocketBase REST API the app uses are implemented:
// record CRUD with `a = "x" && b >= "y"` filters and sort, auth-refresh, and
// the users record. thesession.org lookups (`/api/session/*`) still go to the
// real proxy; uploads and the sheet music scanner answer with a "sign up" message.
import { makeSeed, makeDemoUser, DEMO_USER_ID } from './seed';

const PB_URL = (import.meta.env.VITE_PB_URL || 'https://pb.home.nkorobkov.com').replace(/\/$/, '');
const OMR_URL = (import.meta.env.VITE_OMR_URL || 'https://omr.tunebox.net').replace(/\/$/, '');
const DB_KEY = 'tunebox_demo_db';
const DB_VERSION = 2; // 2: seed tempos re-expressed in beats (lib/tempo-units.js)
const SIGN_UP = 'Sign up at tunebox.net to use this — it isn’t available in the demo.';

const pbDate = (ms) => new Date(ms).toISOString().replace('T', ' ');
const b64url = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
// The SDK only reads the token's payload (expiry) locally; nothing verifies it.
const TOKEN = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ exp: 4102444800, id: DEMO_USER_ID, type: 'auth', collectionId: '_pb_users_auth_' })}.demo`;

let state; // { version, db, user, nextId }

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(DB_KEY));
    if (saved?.version === DB_VERSION) return saved;
  } catch { /* fall through to a fresh seed */ }
  const { db, nextId } = makeSeed();
  return { version: DB_VERSION, db, user: makeDemoUser(), nextId };
}

function save() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(state)); }
  catch (err) { console.warn('Demo data could not be saved:', err); }
}

export function resetDemo() {
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem('pocketbase_auth');
}

function newId(collection) {
  state.nextId += 1;
  return (collection.replace(/_/g, '').slice(0, 4) + 'demo' + state.nextId.toString(36)).padEnd(15, '0').slice(0, 15);
}

// `user = "x" && practiced_at >= "2026-..."`: the only filter shape the app sends.
function matches(record, filter) {
  if (!filter) return true;
  return filter.split('&&').every(clause => {
    const m = clause.match(/(\w+)\s*(>=|<=|!=|=|>|<|~)\s*"([^"]*)"/);
    if (!m) return true;
    const [, field, op, value] = m;
    const a = String(record[field] ?? '').replace('T', ' ');
    const b = value.replace('T', ' ');
    switch (op) {
      case '=': return a === b;
      case '!=': return a !== b;
      case '>=': return a >= b;
      case '<=': return a <= b;
      case '>': return a > b;
      case '<': return a < b;
      case '~': return a.toLowerCase().includes(b.toLowerCase());
    }
    return true;
  });
}

function sorted(items, sort) {
  if (!sort) return items;
  const keys = sort.split(',').map(k => k.trim()).filter(Boolean);
  return [...items].sort((x, y) => {
    for (const k of keys) {
      const desc = k.startsWith('-');
      const f = k.replace(/^[-+]/, '');
      const a = String(x[f] ?? ''), b = String(y[f] ?? '');
      if (a !== b) return (a < b ? -1 : 1) * (desc ? -1 : 1);
    }
    return 0;
  });
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const pbError = (status, message) => json({ status, message, data: {} }, status);

// JSON bodies pass through; FormData is accepted only without files.
async function readBody(body) {
  if (!body) return {};
  if (typeof body === 'string') return JSON.parse(body);
  if (body instanceof FormData) {
    const out = {};
    for (const [k, v] of body.entries()) {
      if (v instanceof Blob) return null;
      if (k === '@jsonPayload') Object.assign(out, JSON.parse(v));
      else out[k] = v;
    }
    return out;
  }
  return {};
}

async function handlePb(url, method, body) {
  const path = url.pathname;
  let m;

  if (path === '/api/collections/users/auth-refresh') return json({ token: TOKEN, record: state.user });

  if ((m = path.match(/^\/api\/collections\/users\/records\/(\w+)$/))) {
    if (method === 'PATCH') {
      const patch = await readBody(body);
      if (patch === null) return pbError(400, SIGN_UP);
      Object.assign(state.user, patch, { updated: pbDate(Date.now()) });
      save();
    }
    return json(state.user);
  }

  if (path.startsWith('/api/files/')) return pbError(404, 'File not found.');

  if ((m = path.match(/^\/api\/collections\/(\w+)\/records(?:\/(\w+))?$/))) {
    const [, collection, id] = m;
    const rows = state.db[collection] || [];

    if (method === 'GET' && !id) {
      const page = Number(url.searchParams.get('page') || 1);
      const perPage = Number(url.searchParams.get('perPage') || 30);
      const all = sorted(rows.filter(r => matches(r, url.searchParams.get('filter'))), url.searchParams.get('sort'));
      const items = all.slice((page - 1) * perPage, page * perPage);
      return json({ page, perPage, totalItems: all.length, totalPages: Math.ceil(all.length / perPage), items });
    }
    if (method === 'GET') {
      const record = rows.find(r => r.id === id);
      return record ? json(record) : pbError(404, 'The requested resource wasn’t found.');
    }
    if (method === 'POST') {
      const data = await readBody(body);
      if (data === null) return pbError(400, SIGN_UP);
      const now = pbDate(Date.now());
      const record = { id: newId(collection), collectionId: `pbc_${collection}`, collectionName: collection, created: now, updated: now, ...data };
      (state.db[collection] ||= []).push(record);
      save();
      return json(record);
    }
    if (method === 'PATCH') {
      const record = rows.find(r => r.id === id);
      if (!record) return pbError(404, 'The requested resource wasn’t found.');
      const data = await readBody(body);
      if (data === null) return pbError(400, SIGN_UP);
      Object.assign(record, data, { updated: pbDate(Date.now()) });
      save();
      return json(record);
    }
    if (method === 'DELETE') {
      state.db[collection] = rows.filter(r => r.id !== id);
      if (collection === 'user_tunes') {
        // PocketBase cascades these deletes; keep the store consistent too.
        for (const c of ['practice_log', 'attachments']) state.db[c] = (state.db[c] || []).filter(r => r.user_tune !== id);
      }
      save();
      return new Response(null, { status: 204 });
    }
  }

  return pbError(404, 'Not available in the demo.');
}

export function installDemo() {
  state = load();
  save();
  // Signed in as the demo user before the app (and its PocketBase client) loads.
  localStorage.setItem('pocketbase_auth', JSON.stringify({ token: TOKEN, record: state.user }));

  const realFetch = window.fetch.bind(window);
  // relative in development (`/omr-api`, proxied by vite), absolute in production
  const OMR_PREFIX = new URL(OMR_URL, location.href).href;
  window.fetch = async (input, init = {}) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), location.href);
    const method = (init.method || request?.method || 'GET').toUpperCase();

    if (url.href.startsWith(OMR_PREFIX)) {
      return json({ error: { code: 'demo', message: 'The sheet music scanner isn’t available in the demo. Try it at tunebox.net/play-sheet-music.' } }, 403);
    }
    if (url.href.startsWith(PB_URL)) {
      // thesession.org search and tune lookups: public, read-only — use the real proxy.
      if (url.pathname.startsWith('/api/session/')) return realFetch(input, init);
      return handlePb(url, method, init.body ?? (request ? await request.text() : undefined));
    }
    return realFetch(input, init);
  };
}
