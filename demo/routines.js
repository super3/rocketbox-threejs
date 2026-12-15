import { places, seatOffset } from './places.js';
import { mark } from './transit.js';

// Each appointment owns one chair. Departures include time to get downstairs
// and walk to the venue. Day one is Monday.
const shifts = [
  // apartment, desk, departure (minutes after 8 AM)
  [302, 1, 1],
  [205, 7, 9],
  [202, 3, 17],
  [305, 5, 25],
  [105, 9, 33],
];
const visits = [
  // apartment, table, departure, return (minutes after midnight)
  [104, 1, 485, 650],
  [106, 3, 499, 686],
  [303, 0, 715, 915],
  [204, 4, 743, 959],
];

// Early commuters start day one rested and fed. Retain the seed's variation.
export function morningNeeds(unit, levels) {
  if (!shifts.some(([id]) => id === unit) && !visits.some(([id, , departure]) => id === unit && departure < 540))
    return levels;
  return {
    ...levels,
    Energy: 68 + 0.32 * levels.Energy,
    Hunger: 60 + 0.4 * levels.Hunger,
    Bladder: 45 + ((unit * 19 + levels.Bladder) % 55),
    Hygiene: 35 + 0.65 * levels.Hygiene,
  };
}

export function appointment(unit, minute) {
  const day = Math.floor(minute / 1440);
  const shift = shifts.find(([id]) => id === unit);
  const entry = shift || visits.find(([id]) => id === unit);
  if (!entry || (shift && day % 7 >= 5)) return;
  const [, index, departure, finish] = entry;
  const start = day * 1440 + (shift ? 480 + departure : departure);
  const end = day * 1440 + (shift ? 17 * 60 : finish);
  if (minute < start || minute >= end) return;
  const place = places.find((p) => p.id === (shift ? 'office' : 'cafe'));
  const [u, v] = place.furniture[index];
  const chair = mark(place.x - place.side * (v + seatOffset(place.id)), place.z + place.side * u);
  // Approach from the aisle, sit sideways and turn to face the table.
  const side = -Math.sign(u) * place.side;
  const approach = chair.clone();
  approach.z += side * 0.64;
  return {
    index,
    departureDelay: shift ? shifts.indexOf(shift) * 4 : 0,
    place,
    chair,
    approach,
    side,
    start: shift ? day * 1440 + 540 : start,
    end,
  };
}
