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

// Stagger the first meal, shower and bathroom visit before the idle timeout.
const startingNeeds = {
  101: { Hunger: 21, Energy: 82, Bladder: 69, Hygiene: 54 },
  102: { Hunger: 68, Energy: 93, Bladder: 29, Hygiene: 87 },
  103: { Hunger: 92, Energy: 47, Bladder: 88, Hygiene: 24 },
};

const actions = { Bladder: 'toilet', Hygiene: 'shower', Hunger: 'meal', Energy: 'lie' };
const low = 20;

export function residentNeeds(unit, initial = startingNeeds[unit]) {
  const levels = { ...initial };
  return {
    levels,
    advance(seconds, sleeping = false, seated = false) {
      for (const [name, minutes] of definitions) {
        // Seated activities burn less energy than moving around the apartment.
        const effort = seated ? (name === 'Energy' ? 0.32 : name === 'Hunger' ? 0.55 : 1) : 1;
        const rate = sleeping && name === 'Energy' ? 5 : (-100 * effort) / (60 * minutes);
        levels[name] = Math.max(0, Math.min(100, levels[name] + seconds * rate));
      }
    },
    nextAction(sleeping = false) {
      let lowest = Infinity;
      let action = null;
      for (const [name, value] of Object.entries(actions)) {
        if (sleeping && name === 'Energy') continue;
        if (levels[name] <= low && levels[name] < lowest) {
          lowest = levels[name];
          action = value;
        }
      }
      return action;
    },
    rested: () => levels.Energy >= 100,
    refill(name) {
      levels[name] = 100;
    },
  };
}

export function studioNeeds(resident, started) {
  const state = residentNeeds(resident.unit, resident.levels);
  const panel = resident.panel;
  const meters = new Map();
  for (const [name, , color, path] of definitions) {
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

  let last = started;
  let shownMinute;
  function updateClock(minutes) {
    if (minutes === shownMinute) return;
    shownMinute = minutes;
    const hour = Math.floor(minutes / 60) % 24;
    day.textContent = 'Day ' + (1 + Math.floor(minutes / 1440));
    time.textContent = (hour % 12 || 12) + ':' + String(minutes % 60).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM');
  }
  return {
    ...state,
    minute: 480,
    update(sleeping, seated) {
      // Use elapsed time independently of the animation's frame-time cap.
      const now = performance.now();
      // Day one starts at 8 AM. Each second advances one game minute.
      this.minute = 480 + Math.floor((now - started) / 1000);
      if (resident.unit === 102) updateClock(this.minute);
      const seconds = (now - last) / 1000;
      last = now;
      state.advance(seconds, sleeping, seated);
      for (const [name, m] of meters) {
        const percent = Math.round(state.levels[name]);
        m.el.classList.toggle('low', state.levels[name] <= low);
        if (percent === m.shown) continue;
        m.shown = percent;
        m.fill.style.transform = 'scaleX(' + percent / 100 + ')';
        m.label.textContent = percent + '%';
        m.el.setAttribute('aria-valuenow', percent);
      }
    },
  };
}
