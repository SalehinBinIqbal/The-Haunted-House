// The rules of the game, with no idea how it is drawn or heard.
// act() returns the next state plus the names of what just happened.
import { SCENES } from './story.js';

const VERSION = 1;
export const HITS_TO_BREAK = 5;

export const newGame = () => ({ version: VERSION, scene: 'door', hits: 0, open: null, read: [], symbols: [] });

const allSpots = scene => SCENES[scene].hotspots ?? [];

export const hotspots = state => allSpots(state.scene)
  .filter(h => (h.after ?? []).every(id => state.read.includes(id)));

export function exitOpen(state) {
  if (state.open || !SCENES[state.scene].exit) return false;
  if (state.scene === 'door') return state.hits >= HITS_TO_BREAK;
  return allSpots(state.scene).every(h => state.read.includes(h.id));
}

const enter = (state, scene) => ({ state: { ...state, scene }, events: ['enter'] });

export function act(state, action) {
  const nothing = { state, events: [] };
  const spot = hotspots(state).find(h => h.id === action.id);
  switch (action.type) {
    case 'hit': {
      if (state.scene !== 'door' || state.hits >= HITS_TO_BREAK) return nothing;
      const hits = state.hits + 1;
      return { state: { ...state, hits }, events: [hits === HITS_TO_BREAK ? 'door-broken' : 'door-hit'] };
    }
    case 'open':
      if (state.open || !spot || spot.symbol) return nothing;
      return { state: { ...state, open: spot.id }, events: ['open'] };
    case 'close': {
      if (!state.open) return nothing;
      const id = state.open;
      if (state.read.includes(id)) return { state: { ...state, open: null }, events: ['close'] };
      const next = { ...state, open: null, read: [...state.read, id] };
      const event = allSpots(state.scene).find(h => h.id === id).event;
      return { state: next, events: ['close', ...(event ? [event] : []), ...(exitOpen(next) ? ['exit-open'] : [])] };
    }
    case 'symbol': {
      if (!spot?.symbol || state.symbols.includes(spot.id)) return nothing;
      const next = { ...state, symbols: [...state.symbols, spot.id] };
      if (next.symbols.length < allSpots(state.scene).length) return { state: next, events: ['symbol'] };
      return { state: { ...next, scene: 'scare' }, events: ['symbol', 'enter'] };
    }
    case 'exit':
      return exitOpen(state) ? enter(state, SCENES[state.scene].next) : nothing;
    case 'advance':
      return state.scene === 'scare' ? enter(state, 'porch') : nothing;
    default:
      return nothing;
  }
}

// A note counts as read only once it is put down, so an open one is saved as unread.
export const serialize = state => JSON.stringify({ ...state, open: null });

export function restore(text) {
  let s;
  try { s = JSON.parse(text); } catch { return null; }
  if (!s || s.version !== VERSION || !Object.hasOwn(SCENES, s.scene)) return null;
  if (!Number.isInteger(s.hits) || s.hits < 0 || s.hits > HITS_TO_BREAK) return null;
  const spots = Object.values(SCENES).flatMap(x => x.hotspots ?? []);
  const valid = (list, symbol) => Array.isArray(list)
    && list.every(id => spots.some(h => h.id === id && !!h.symbol === symbol));
  if (!valid(s.read, false) || !valid(s.symbols, true)) return null;
  return { version: VERSION, scene: s.scene, hits: s.hits, open: null, read: s.read, symbols: s.symbols };
}
