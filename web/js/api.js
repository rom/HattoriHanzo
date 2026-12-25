// JSON API client.
import { t, N_ } from './i18n.js';
async function call(method, path, body) {
  const o = { method, headers: {}, credentials: 'same-origin', cache: 'no-store' }; if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  let r; try { r = await fetch(path, o); } catch { throw new Error(N_('The server does not answer. Check your connection.')); }
  let d = null; try { d = await r.json(); } catch { /* empty */ } if (!r.ok) { const e = new Error(d?.error || N_('Request failed')); e.status = r.status; throw e; } return d;
}
export const errorText = (e) => t(e.message);
// what the server may answer
N_('this chapter is still closed'); N_('that was too fast to be true'); N_('the report does not fit the chapter'); N_('the dojo is full, please try again later'); N_('this game has ended or expired'); N_('please enter a name'); N_('the name may have at most 16 characters'); N_('the name may only contain letters, digits, spaces and - _ . \''); N_('slow down'); N_('internal error');
export const api = {
  info: () => call('GET', 'api/info'), scores: (d = 'all') => call('GET', `api/scores?difficulty=${encodeURIComponent(d)}`), profile: (name) => call('GET', `api/profile?name=${encodeURIComponent(name)}`),
  /** setup: { name, level, difficulty } */
  create: (setup) => call('POST', 'api/games', setup), finish: (id, report) => call('POST', `api/games/${id}/finish`, report),
  // The arcade launcher watches POSTs to /api/scores to learn that a session is over; the score is informational.
  submit: (game, name, score, difficulty) => call('POST', 'api/scores', { game, name, score, difficulty }),
};
