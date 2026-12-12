// Minutes from full to empty. Higher values always mean the need is satisfied.
const definitions = [
  ['Hunger', 5, '#bf6427', 'M4 3v6q0 3 3 3t3-3V3M7 3v18M19 3q-5 2-5 11h5M19 3v18'],
  ['Energy', 8, '#34805c', 'M14 2 4 14h7l-1 8 10-12h-7z'],
  ['Bladder', 4, '#7761ae', 'M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM9 14q0 3 3 3'],
  [
    'Hygiene',
    6,
    '#287f9c',
    'M3 15a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  ],
];

export function studioNeeds(resident) {
  const panel = resident.panel;
  const meters = new Map();
  for (const [name, minutes, color, path] of definitions) {
    const el = document.createElement('div');
    el.className = 'need';
    el.style.setProperty('--accent', color);
    el.setAttribute('role', 'meter');
    el.setAttribute('aria-label', name);
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>
      <span>${name}</span><span class="value"></span><div class="track"><div class="fill"></div></div>`;
    panel.append(el);
    meters.set(name, {
      el,
      fill: el.querySelector('.fill'),
      label: el.querySelector('.value'),
      value: 100 - ((resident.unit - 101 + meters.size) % 4) * 5,
      rate: 100 / (60 * minutes),
    });
  }
  panel.hidden = !resident.active;
  const balance = 1000;
  panel.querySelector('.money').value = balance.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
  const day = document.getElementById('day');
  const time = document.getElementById('time');
  const started = performance.now();
  let last = started;
  let shownMinute;
  function updateClock(now) {
    // Day one begins at 8 AM. One real second advances one game minute.
    const minutes = 8 * 60 + Math.floor((now - started) / 1000);
    if (minutes === shownMinute) return;
    shownMinute = minutes;
    const hour = Math.floor(minutes / 60) % 24;
    day.textContent = 'Day ' + (1 + Math.floor(minutes / 1440));
    time.textContent = (hour % 12 || 12) + ':' + String(minutes % 60).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM');
  }
  return {
    nextAction(sleeping = false) {
      const actions = { Bladder: 'toilet', Hygiene: 'shower', Hunger: 'meal', Energy: 'lie' };
      let lowest = Infinity,
        action = null;
      for (const [name, value] of Object.entries(actions)) {
        const level = meters.get(name).value;
        if (level <= 20 && level < lowest && !(sleeping && name === 'Energy')) {
          lowest = level;
          action = value;
        }
      }
      return action;
    },
    rested() {
      return meters.get('Energy').value >= 100;
    },
    refill(name) {
      meters.get(name).value = 100;
    },
    update(sleeping) {
      // Use elapsed time independently of the animation's frame-time cap.
      const now = performance.now();
      if (resident.unit === 102) updateClock(now);
      const seconds = (now - last) / 1000;
      last = now;
      for (const [name, m] of meters) {
        const rate = sleeping && name === 'Energy' ? 5 : -m.rate;
        m.value = Math.max(0, Math.min(100, m.value + seconds * rate));
        const percent = Math.round(m.value);
        if (percent === m.shown) continue;
        m.shown = percent;
        m.fill.style.transform = 'scaleX(' + percent / 100 + ')';
        m.label.textContent = percent + '%';
        m.el.setAttribute('aria-valuenow', percent);
        m.el.classList.toggle('low', percent <= 20);
      }
    },
  };
}
