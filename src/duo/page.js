// The web demo page: one SideQuest hub running in this page, with the real hub console
// and the real phone app in two frames beside each other.
import { startPageHub } from './hub.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const chip = $('phonechip');

startPageHub({
  onPresence(users) {
    const real = users.filter((u) => !u.sim);
    chip.classList.toggle('on', real.length > 0);
    chip.querySelector('span').textContent = real.length
      ? `${real.map((u) => u.name).join(' & ')}'s phone is connected`
      : 'Phone not joined yet';
  },
});

function frame(src, title) {
  const f = document.createElement('iframe');
  f.src = src;
  f.title = title;
  return f;
}
const hubFrame = frame('admin/duo.html', 'SideQuest Hub console');
const phoneFrame = frame('app/duo.html', 'SideQuest phone app');
$('hubscreen').append(hubFrame);
$('phonescreen').append(phoneFrame);

// Both apps are laid out at their natural size and scaled to fit, so the console keeps its desktop layout.
const HUB_W = 1280;
const PHONE_W = 390;
const PHONE_H = 844;
const BEZEL = 12;

function fit() {
  const narrow = innerWidth < 1000;
  const top = stage.getBoundingClientRect().top + scrollY;
  stage.style.height = Math.max(narrow ? 640 : 580, innerHeight - top - (narrow ? 12 : 40)) + 'px';

  // The phone is sized from the height (its column follows it), then the console takes the remaining width.
  const pane = $('phonepane');
  const cap = pane.querySelector('.cap');
  const availH = pane.clientHeight - (cap ? cap.offsetHeight + 10 : 0) - 2 * BEZEL;
  const availW = (narrow ? stage.clientWidth : Math.max(280, stage.clientWidth * 0.34)) - 2 * BEZEL;
  if (availH > 0 && availW > 0) {
    const s = Math.min(1, availH / PHONE_H, availW / PHONE_W);
    const phone = $('phone');
    phone.style.width = PHONE_W * s + 2 * BEZEL + 'px';
    phone.style.height = PHONE_H * s + 2 * BEZEL + 'px';
    phone.style.setProperty('--r', 34 * s + 'px');
    Object.assign(phoneFrame.style, { width: PHONE_W + 'px', height: PHONE_H + 'px', transform: `scale(${s})` });
  }

  const box = $('hubscreen');
  const W = box.clientWidth;
  const H = box.clientHeight;
  if (W && H) {
    const lw = Math.max(HUB_W, W);
    const s = W / lw;
    Object.assign(hubFrame.style, { width: lw + 'px', height: H / s + 'px', transform: `scale(${s})` });
  }
}
const ro = new ResizeObserver(fit);
ro.observe(stage);
addEventListener('resize', fit);
fit();

// Small screens show one device at a time.
for (const b of document.querySelectorAll('.seg button')) {
  b.addEventListener('click', () => {
    stage.dataset.view = b.dataset.view;
    for (const o of document.querySelectorAll('.seg button')) o.setAttribute('aria-selected', String(o === b));
    requestAnimationFrame(fit);
  });
}

// Reset asks twice instead of using a dialog.
const reset = $('reset');
let armed = null;
reset.addEventListener('click', () => {
  if (!armed) {
    reset.textContent = 'Click again to reset';
    reset.classList.add('warn');
    armed = setTimeout(() => { armed = null; reset.textContent = 'Reset demo'; reset.classList.remove('warn'); }, 3500);
    return;
  }
  try { for (const k of ['sq.duo.v1', 'sq.cfg.v1', 'sq.cache.v1', 'sq.demo.v1']) localStorage.removeItem(k); } catch (e) { /* storage unavailable */ }
  location.reload();
});
