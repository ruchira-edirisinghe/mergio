/* The stage: what the Stage overlay shows right now (a question from the Q&A queue, and more to come).
 * Each feature owns one key and sets it to what should show, or null to take it off. The server sends
 * the whole view to the overlays whenever it changes. */
const { EventEmitter } = require('node:events');

const events = new EventEmitter();
const state = {};

/** Puts something on the stage under key (or takes it off with null). */
function set(key, value) {
  if (value == null) { if (!(key in state)) return; delete state[key]; } else state[key] = value;
  events.emit('change', view());
}
const get = key => state[key] || null;
const view = () => ({ ...state });

module.exports = { set, get, view, events };
