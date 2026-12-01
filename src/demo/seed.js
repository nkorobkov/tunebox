// The demo's starting library: 17 real tunes (thesession.org first settings,
// see seed-tunes.json) with instrument progress, tags, a set and practice
// history, all dated relative to the moment the demo is first opened, so
// something is always due and the charts always show recent progress.
// Tempos below are written in beats per minute, as the app shows them, and
// stored as quarter-note tempos (lib/tempo-units.js).
import TUNES from './seed-tunes.json';
import { buildAbcString, getDefaultTempo } from '../lib/abc-utils';
import { fromBeats } from '../lib/tempo-units';

export const DEMO_USER_ID = 'demouser000001';
const DAY = 86400000;

const pbDate = (ms) => new Date(ms).toISOString().replace('T', ' ');

export function makeDemoUser() {
  return {
    id: DEMO_USER_ID, collectionId: '_pb_users_auth_', collectionName: 'users',
    email: 'demo@tunebox.net', emailVisibility: false, verified: true,
    name: 'Demo', avatar: '', instruments: ['Fiddle', 'Tin whistle'],
    created: pbDate(Date.now() - 90 * DAY), updated: pbDate(Date.now()),
  };
}

export function makeSeed(now = Date.now()) {
  let seq = 0;
  const id = (prefix) => (prefix + String(++seq).padStart(15 - prefix.length, '0'));
  const at = (daysAgo, hour = 19) => { const t = new Date(now - daysAgo * DAY); t.setHours(hour, 15, 0, 0); return t.getTime(); };
  const iso = (ms) => new Date(ms).toISOString();

  const tag = (value) => ({ type: 'tag', value });
  const set = (value, order) => ({ type: 'set', value, order });
  const playing = (target, stability, daysAgo) => ({ keys: [], current_tempo: target, target_tempo: target, stability, last_practiced: iso(at(daysAgo)) });
  const learning = (current, target, daysAgo, hour) => ({ keys: [], current_tempo: current, target_tempo: target, stability: 1, last_practiced: iso(at(daysAgo, hour)) });

  const db = { user_tunes: [], practice_log: [], attachments: [], set_attachments: [], feedback: [] };
  const bySession = new Map(TUNES.map(t => [t.id, t]));

  const add = (sessionId, createdDaysAgo, { labels = [], instruments: inBeats = {}, notes = '' } = {}) => {
    const t = bySession.get(sessionId);
    const instruments = Object.fromEntries(Object.entries(inBeats).map(([name, d]) => [name, {
      ...d, current_tempo: fromBeats(d.current_tempo, t.type), target_tempo: fromBeats(d.target_tempo, t.type),
    }]));
    const created = pbDate(at(createdDaysAgo, 12));
    const record = {
      id: id('tune'), collectionId: 'pbc_user_tunes', collectionName: 'user_tunes', user: DEMO_USER_ID,
      title: t.name, type: t.type, abc: buildAbcString(t.name, t.type, t.key, t.abc),
      session_id: t.id, session_url: `https://thesession.org/tunes/${t.id}`, setting_key: t.key,
      canonical_tempo: getDefaultTempo(t.type), practice_tempo: 0, transpose: 0,
      notes, labels, instruments, backing: null, author: '', source_url: '',
      created, updated: created,
    };
    db.user_tunes.push(record);
    return record;
  };

  const kesh = add(55, 60, {
    labels: [tag('session'), set('Monday jigs', 1)], instruments: { Fiddle: playing(110, 14, 15) },
    notes: 'Learned from **Kevin Burke** — *Promenade* (1979).\n\nGoes into Morrison\'s at the Monday session.',
  });
  const morrisons = add(71, 58, { labels: [tag('session'), set('Monday jigs', 2)], instruments: { Fiddle: playing(110, 10, 12) } });
  const cooleys = add(1, 55, { labels: [tag('session'), tag('Sligo')], instruments: { Fiddle: playing(100, 25, 3), 'Tin whistle': playing(90, 9, 4) } });
  const maggie = add(27, 21, { labels: [tag('session')], instruments: { Fiddle: learning(80, 100, 1) } });
  add(10, 30, { labels: [tag('slow session')], instruments: { Fiddle: playing(100, 12, 2) } });
  const banish = add(9, 50, { labels: [tag('session')], instruments: { Fiddle: playing(110, 7, 6) } });
  add(108, 45, { labels: [tag('slow session')], instruments: { Fiddle: playing(100, 20, 4), 'Tin whistle': playing(100, 15, 2) } });
  add(106, 40, { labels: [tag('session')] });
  add(73, 38, { labels: [tag('Sligo')], instruments: { Fiddle: playing(95, 18, 5) } });
  add(1104, 12);
  const toss = add(113, 35, { labels: [tag('session'), tag('Sligo')], instruments: { Fiddle: playing(100, 9, 9) } });
  const banshee = add(60, 10, { labels: [tag('slow session')], instruments: { Fiddle: learning(70, 110, 2) } });
  add(83, 33, { labels: [tag('slow session')], instruments: { 'Tin whistle': playing(80, 12, 3) } });
  add(651, 28, { instruments: { 'Tin whistle': learning(65, 80, 1) } });
  add(141, 25, { labels: [tag('session')], instruments: { Fiddle: playing(100, 16, 6) } });
  add(72, 8, { labels: [tag('Kerry')] });
  add(64, 20, { labels: [tag('session')], instruments: { Fiddle: playing(100, 11, 7) } });

  const log = (tune, instrument, rows) => {
    for (const [daysAgo, tempo, rating] of rows) {
      const when = pbDate(at(daysAgo));
      db.practice_log.push({
        id: id('log'), collectionId: 'pbc_practice_log', collectionName: 'practice_log', user: DEMO_USER_ID,
        user_tune: tune.id, instrument, practiced_at: when, tempo_used: fromBeats(tempo, tune.type), fluency_rating: rating,
        created: when, updated: when,
      });
    }
  };
  // Drowsy Maggie: a learning ladder over three weeks (one hard day)
  log(maggie, 'Fiddle', [[20, 60, 4], [18, 64, 4], [16, 64, 2], [14, 68, 4], [12, 70, 4], [9, 72, 4], [7, 75, 4], [4, 78, 4], [1, 80, 4]]);
  // The Kesh: learned, then reviewed at widening intervals
  log(kesh, 'Fiddle', [[58, 80, 4], [56, 88, 4], [54, 95, 4], [52, 102, 4], [50, 110, 4], [47, 110, 4], [43, 110, 2], [41, 110, 4], [34, 110, 5], [15, 110, 4]]);
  log(toss, 'Fiddle', [[30, 95, 4], [25, 100, 4], [20, 100, 5], [12, 100, 4]]);
  log(morrisons, 'Fiddle', [[40, 110, 4], [20, 110, 4], [12, 110, 5]]);
  log(banshee, 'Fiddle', [[9, 62, 4], [5, 66, 4], [2, 70, 4]]);
  log(banish, 'Fiddle', [[20, 100, 4], [6, 110, 4]]);
  log(cooleys, 'Fiddle', [[25, 100, 5], [3, 100, 4]]);

  return { db, nextId: seq };
}
