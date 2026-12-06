/* Break screens: a full-screen "Starting soon", "Be right back" or "Thanks for watching" scene with a
 * countdown, the chat and your latest supporters. The look is a setting; which screen shows and when the
 * countdown ends is live state, set from the control panel. */
const { EventEmitter } = require('node:events');

const MODES = ['starting', 'brb', 'ending'];
const events = new EventEmitter();
const state = { mode: '', endsAt: 0, startedAt: 0 }; // mode '' = no screen; endsAt 0 = no countdown

const view = () => ({ ...state, now: Date.now() }); // the overlay corrects for its own clock with `now`
const changed = () => events.emit('change', view());

/** Applies one change from the panel: { mode, minutes (start a countdown), add (minutes, ±), stop }. */
function set(body = {}) {
  if ('mode' in body) {
    const mode = MODES.includes(body.mode) ? body.mode : '';
    if (mode !== state.mode) { state.mode = mode; if (!mode) state.endsAt = state.startedAt = 0; }
  }
  const mins = Number(body.minutes);
  if (Number.isFinite(mins) && mins > 0) { state.startedAt = Date.now(); state.endsAt = state.startedAt + Math.min(180, mins) * 60000; }
  const add = Number(body.add);
  if (Number.isFinite(add) && add && state.endsAt) state.endsAt = Math.max(Date.now(), Math.min(Date.now() + 180 * 60000, state.endsAt + Math.max(-60, Math.min(60, add)) * 60000));
  if (body.stop) state.endsAt = state.startedAt = 0;
  changed();
  return view();
}

module.exports = { MODES, events, view, set };
