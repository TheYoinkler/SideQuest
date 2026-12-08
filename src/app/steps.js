// Turns the phone's lifetime step counter into "steps since you accepted this mission".
// The baseline is stored per mission so it survives app restarts; demo steps are added on top
// so a classroom demo works without walking 6,000 steps.

import { native } from './native.js';

const KEY = 'sq.steps.v1';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}
function save(all) {
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* storage full */ }
}

export function stepsFor(missionId, alreadyReported = 0) {
  const all = load();
  const st = all[missionId] || { base: null, demo: 0, last: alreadyReported };
  const total = native.stepTotal();
  let sensor = 0;
  if (total >= 0) {
    if (st.base == null) st.base = total - Math.max(0, (st.last || 0) - (st.demo || 0));
    if (total < st.base) st.base = total - Math.max(0, (st.last || 0) - (st.demo || 0)); // phone rebooted
    sensor = Math.max(0, Math.round(total - st.base));
  }
  const steps = Math.max(alreadyReported, sensor + (st.demo || 0));
  st.last = steps;
  all[missionId] = st;
  save(all);
  return { steps, sensor, demo: st.demo || 0, sensorLive: total >= 0 };
}

export function addDemoSteps(missionId, n) {
  const all = load();
  const st = all[missionId] || { base: null, demo: 0, last: 0 };
  st.demo = (st.demo || 0) + n;
  all[missionId] = st;
  save(all);
}

export function forgetSteps(missionId) {
  const all = load();
  delete all[missionId];
  save(all);
}
