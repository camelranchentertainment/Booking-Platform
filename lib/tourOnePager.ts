// lib/tourOnePager.ts
//
// Turns a tour's rows (the tour, its shows and its open targets) into the
// content of the printable tour one-pager: a header, one route row per show,
// collapsed "open" rows for unbooked nights, a plan box and a "still working
// on" line.
//
// Pure and framework-free so the API route can build it on the server and the
// tests can pin it without a database. Money is the caller's decision:
// `includeMoney` must only be true for a band admin who asked for it, and the
// server never even selects the money columns otherwise (see
// lib/server/tourOnePagerData.ts). This module also drops them when the flag
// is off, so a mistake in one layer is caught by the other.

/** Badge shown on a show row. */
export type OnePagerBadge = 'confirmed' | 'played' | 'in_talks' | 'on_hold' | 'pitched';

export const ONE_PAGER_BADGE_LABELS: Record<OnePagerBadge, string> = {
  confirmed: 'Confirmed',
  played:    'Played',
  in_talks:  'In talks',
  on_hold:   'On hold',
  pitched:   'Pitched',
};

export interface OnePagerShowRow {
  kind: 'show';
  /** YYYY-MM-DD, or null when the show has no date yet. */
  date: string | null;
  venueName: string;
  /** "Dubois, WY", or '' when the venue has no town. */
  town: string;
  badge: OnePagerBadge;
  /** "9:30 PM" style set and door times, when set. */
  setTime: string | null;
  doorTime: string | null;
  /** Day-of facts every band member may see: house sound, lodging, meals… */
  logistics: string[];
  /** Pay and deal terms. Always null unless the sheet includes money. */
  money: string[] | null;
}

export interface OnePagerOpenRow {
  kind: 'open';
  /** First and last unbooked night of a run of consecutive open nights. */
  startDate: string;
  endDate: string;
}

export type OnePagerRow = OnePagerShowRow | OnePagerOpenRow;

export interface TourOnePager {
  tourName: string;
  bandName: string;
  startDate: string | null;
  endDate: string | null;
  /** Full state names in route order, e.g. ["Nebraska", "Wyoming"]. */
  states: string[];
  rows: OnePagerRow[];
  /** Bullet lines from the tour's description and routing notes. */
  planLines: string[];
  /** "Fort Collins, CO" style towns of targets still being worked. */
  stillWorkingOn: string[];
  /** Number of further towns left off `stillWorkingOn` to keep one page. */
  stillWorkingOnMore: number;
  includesMoney: boolean;
  /** YYYY-MM-DD the sheet was built. */
  asOf: string;
}

// ── Raw inputs (the columns the server selects) ─────────────────────────────

export interface OnePagerTourInput {
  name: string | null;
  start_date: string | null;
  end_date: string | null;
  description: string | null;
  routing_notes: string | null;
}

export interface OnePagerVenueInput {
  name: string | null;
  city: string | null;
  state: string | null;
}

export interface OnePagerBookingInput {
  status: string | null;
  show_date: string | null;
  set_time: string | null;
  door_time: string | null;
  sound_system: string | null;
  hotel_booked: boolean | null;
  meals_provided: boolean | null;
  drinks_provided: boolean | null;
  venue: OnePagerVenueInput | null;
  /** Money columns: present only when the server selected them for an admin. */
  agreed_amount?: number | string | null;
  fee?: number | string | null;
  deal_type?: string | null;
}

export interface OnePagerTargetInput {
  status: string | null;
  venue: OnePagerVenueInput | null;
}

export interface BuildOnePagerInput {
  tour: OnePagerTourInput;
  bandName: string | null;
  bookings: OnePagerBookingInput[];
  targets: OnePagerTargetInput[];
  includeMoney: boolean;
  /** YYYY-MM-DD; injected so the output is deterministic in tests. */
  today: string;
}

/** Longest run of nights the sheet will expand into open rows (a safety cap). */
const MAX_TOUR_NIGHTS = 120;
/** Plan bullets kept so the sheet stays on one letter page. */
export const MAX_PLAN_LINES = 8;
/** Target towns listed before "+N more". */
export const MAX_TARGET_TOWNS = 10;

const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'Washington DC', FL: 'Florida',
  GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri',
  MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio',
  OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** The YYYY-MM-DD part of a date or timestamp string, or null when unparseable. */
export function isoDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = ISO_DATE.exec(value);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Adds whole days to a YYYY-MM-DD date (UTC, so no timezone drift). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (both YYYY-MM-DD). */
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** "WY" → "Wyoming"; anything not a known code is returned trimmed as typed. */
export function stateName(state: string | null | undefined): string | null {
  const s = (state ?? '').trim();
  if (!s) return null;
  return US_STATES[s.toUpperCase()] ?? s;
}

/** "Dubois, WY" from a venue's city and state ('' when neither is set). */
export function townLabel(venue: OnePagerVenueInput | null): string {
  const city = venue?.city?.trim() ?? '';
  const state = venue?.state?.trim() ?? '';
  return [city, state].filter(Boolean).join(', ');
}

/** Maps a booking status to the sheet's badge. Unknown statuses read as in talks. */
export function badgeFor(status: string | null): OnePagerBadge {
  switch (status) {
    case 'confirmed':
    case 'contract':
    case 'advancing':
      return 'confirmed';
    case 'completed':
      return 'played';
    case 'hold':
      return 'on_hold';
    case 'pitch':
      return 'pitched';
    default:
      return 'in_talks';
  }
}

/** "21:30:00" or "21:30" → "9:30 PM"; null for empty or unreadable values. */
export function formatClock(value: string | null | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(value ?? '');
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2];
  if (h > 23) return null;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${suffix}`;
}

function toAmount(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function money(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/** Pay and deal lines for one show (admin copy only). */
export function moneyLines(b: OnePagerBookingInput): string[] {
  const amount = toAmount(b.agreed_amount) ?? toAmount(b.fee);
  const lines: string[] = [];
  switch (b.deal_type) {
    case 'guarantee':
      lines.push(amount ? `${money(amount)} guarantee` : 'Guarantee (amount TBD)');
      break;
    case 'flat_fee':
      lines.push(amount ? `${money(amount)} flat fee` : 'Flat fee (amount TBD)');
      break;
    case 'door_split':
      lines.push(amount ? `Door split, ${money(amount)} expected` : 'Door split');
      break;
    case 'percentage':
      lines.push(amount ? `Percentage deal, ${money(amount)} expected` : 'Percentage deal');
      break;
    default:
      if (amount) lines.push(`${money(amount)} agreed`);
  }
  return lines;
}

/** Day-of facts that every band member may see. */
export function logisticsLines(b: OnePagerBookingInput): string[] {
  const lines: string[] = [];
  if (b.sound_system === 'house') lines.push('House sound');
  if (b.sound_system === 'self') lines.push('Bring our own sound');
  if (b.hotel_booked) lines.push('Lodging booked');
  if (b.meals_provided) lines.push('Meals provided');
  if (b.drinks_provided) lines.push('Drinks provided');
  return lines;
}

/** Splits free-text notes into bullet lines, dropping list markers and blanks. */
export function planLinesFrom(...texts: Array<string | null | undefined>): string[] {
  const lines: string[] = [];
  for (const text of texts) {
    for (const raw of (text ?? '').split(/\r?\n/)) {
      const line = raw.replace(/^\s*(?:[-*•·]|\d+[.)])\s+/, '').trim();
      if (line) lines.push(line);
    }
  }
  return lines.slice(0, MAX_PLAN_LINES);
}

function showRow(b: OnePagerBookingInput, includeMoney: boolean): OnePagerShowRow {
  return {
    kind: 'show',
    date: isoDay(b.show_date),
    venueName: b.venue?.name?.trim() || 'Venue TBD',
    town: townLabel(b.venue),
    badge: badgeFor(b.status),
    setTime: formatClock(b.set_time),
    doorTime: formatClock(b.door_time),
    logistics: logisticsLines(b),
    money: includeMoney ? moneyLines(b) : null,
  };
}

/** Open rows for the unbooked nights between the tour's start and end dates. */
function openRows(start: string | null, end: string | null, booked: Set<string>): OnePagerOpenRow[] {
  if (!start || !end || end < start || daysBetween(start, end) > MAX_TOUR_NIGHTS) return [];
  const rows: OnePagerOpenRow[] = [];
  let runStart: string | null = null;
  let prev: string | null = null;
  for (let day = start; day <= end; day = addDays(day, 1)) {
    if (booked.has(day)) {
      if (runStart && prev) rows.push({ kind: 'open', startDate: runStart, endDate: prev });
      runStart = null;
    } else if (!runStart) {
      runStart = day;
    }
    prev = day;
  }
  if (runStart && prev) rows.push({ kind: 'open', startDate: runStart, endDate: prev });
  return rows;
}

/** Code-unit order, so "~" (dateless) sorts after every YYYY-MM-DD; localeCompare would not. */
function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function rowSortKey(row: OnePagerRow): string {
  // Dateless shows sort last ("~" sorts after any digit).
  return row.kind === 'open' ? row.startDate : row.date ?? '~';
}

/**
 * Builds the one-pager content from a tour's rows.
 *
 * @param input the tour, band name, shows, targets, money flag and today's date
 * @returns the sheet content, with money lines only when `includeMoney` is true
 */
export function buildTourOnePager(input: BuildOnePagerInput): TourOnePager {
  const { tour, bookings, targets, includeMoney, today } = input;
  const startDate = isoDay(tour.start_date);
  const endDate = isoDay(tour.end_date);

  const shows = bookings
    .filter(b => b.status !== 'cancelled')
    .map(b => showRow(b, includeMoney));
  const booked = new Set(shows.map(s => s.date).filter((d): d is string => d !== null));

  const rows: OnePagerRow[] = [...shows, ...openRows(startDate, endDate, booked)]
    .sort((a, b) => compareKeys(rowSortKey(a), rowSortKey(b)));

  const states: string[] = [];
  const addState = (s: string | null | undefined) => {
    const name = stateName(s);
    if (name && !states.includes(name)) states.push(name);
  };
  bookings
    .filter(b => b.status !== 'cancelled')
    .map(b => ({ day: isoDay(b.show_date) ?? '~', state: b.venue?.state }))
    .sort((a, b) => compareKeys(a.day, b.day))
    .forEach(b => addState(b.state));

  const working = targets.filter(t => t.status === 'target' || t.status === 'follow_up');
  const towns: string[] = [];
  for (const t of working) {
    addState(t.venue?.state);
    const town = townLabel(t.venue);
    if (town && !towns.includes(town)) towns.push(town);
  }

  return {
    tourName: tour.name?.trim() || 'Untitled tour',
    bandName: input.bandName?.trim() || '',
    startDate,
    endDate,
    states,
    rows,
    planLines: planLinesFrom(tour.description, tour.routing_notes),
    stillWorkingOn: towns.slice(0, MAX_TARGET_TOWNS),
    stillWorkingOnMore: Math.max(0, towns.length - MAX_TARGET_TOWNS),
    includesMoney: includeMoney,
    asOf: today,
  };
}
