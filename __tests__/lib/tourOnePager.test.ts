// __tests__/lib/tourOnePager.test.ts
//
// The one-pager builder: route rows, open-night runs, badges, plan lines,
// targets, and that money never appears unless the caller asked for it.

import {
  buildTourOnePager,
  badgeFor,
  formatClock,
  moneyLines,
  planLinesFrom,
  MAX_PLAN_LINES,
  type BuildOnePagerInput,
  type OnePagerBookingInput,
} from '../../lib/tourOnePager';

function booking(over: Partial<OnePagerBookingInput> = {}): OnePagerBookingInput {
  return {
    status: 'confirmed',
    show_date: '2027-07-16',
    set_time: '21:30:00',
    door_time: null,
    sound_system: 'house',
    hotel_booked: true,
    meals_provided: false,
    drinks_provided: true,
    venue: { name: 'Rustic Pine Tavern', city: 'Dubois', state: 'WY' },
    agreed_amount: 1000,
    fee: null,
    deal_type: 'guarantee',
    ...over,
  };
}

function input(over: Partial<BuildOnePagerInput> = {}): BuildOnePagerInput {
  return {
    tour: {
      name: 'High Lonesome Tour',
      start_date: '2027-07-14',
      end_date: '2027-07-18',
      description: 'Anchor is set: Friday rodeo night.',
      routing_notes: '- Travel light\n\n• Out I-80 and back',
    },
    bandName: 'Test Band',
    bookings: [booking()],
    targets: [],
    includeMoney: false,
    today: '2026-12-16',
    ...over,
  };
}

describe('buildTourOnePager', () => {
  it('lists the show and collapses the unbooked nights around it into open runs', () => {
    const sheet = buildTourOnePager(input());
    expect(sheet.rows).toEqual([
      { kind: 'open', startDate: '2027-07-14', endDate: '2027-07-15' },
      expect.objectContaining({ kind: 'show', date: '2027-07-16', venueName: 'Rustic Pine Tavern', town: 'Dubois, WY', badge: 'confirmed', setTime: '9:30 PM' }),
      { kind: 'open', startDate: '2027-07-17', endDate: '2027-07-18' },
    ]);
    expect(sheet.states).toEqual(['Wyoming']);
  });

  it('leaves pay and deal terms out unless includeMoney is true', () => {
    const memberCopy = buildTourOnePager(input({ includeMoney: false }));
    const show = memberCopy.rows.find(r => r.kind === 'show');
    expect(show && show.kind === 'show' && show.money).toBeNull();
    expect(JSON.stringify(memberCopy)).not.toContain('$');
    expect(memberCopy.includesMoney).toBe(false);

    const adminCopy = buildTourOnePager(input({ includeMoney: true }));
    const adminShow = adminCopy.rows.find(r => r.kind === 'show');
    expect(adminShow && adminShow.kind === 'show' && adminShow.money).toEqual(['$1,000 guarantee']);
  });

  it('shows day-of logistics to everyone', () => {
    const show = buildTourOnePager(input()).rows.find(r => r.kind === 'show');
    expect(show && show.kind === 'show' && show.logistics).toEqual(['House sound', 'Lodging booked', 'Drinks provided']);
  });

  it('skips cancelled shows and keeps dateless shows at the end', () => {
    const sheet = buildTourOnePager(input({
      tour: { name: 'Run', start_date: null, end_date: null, description: null, routing_notes: null },
      bookings: [
        booking({ show_date: null, venue: { name: 'Later Place', city: null, state: null } }),
        booking({ status: 'cancelled', show_date: '2027-07-15' }),
        booking({ show_date: '2027-07-16' }),
      ],
    }));
    expect(sheet.rows.map(r => (r.kind === 'show' ? r.venueName : 'open'))).toEqual(['Rustic Pine Tavern', 'Later Place']);
  });

  it('lists the towns of targets still being worked, deduplicated', () => {
    const sheet = buildTourOnePager(input({
      targets: [
        { status: 'target', venue: { name: 'A', city: 'Laramie', state: 'WY' } },
        { status: 'follow_up', venue: { name: 'B', city: 'Fort Collins', state: 'CO' } },
        { status: 'target', venue: { name: 'C', city: 'Laramie', state: 'WY' } },
      ],
    }));
    expect(sheet.stillWorkingOn).toEqual(['Laramie, WY', 'Fort Collins, CO']);
    expect(sheet.states).toEqual(['Wyoming', 'Colorado']);
  });

  it('ignores open-night expansion for an implausibly long or reversed date range', () => {
    const reversed = buildTourOnePager(input({ tour: { name: 'R', start_date: '2027-07-18', end_date: '2027-07-14', description: null, routing_notes: null } }));
    expect(reversed.rows.every(r => r.kind === 'show')).toBe(true);
    const huge = buildTourOnePager(input({ tour: { name: 'H', start_date: '2027-01-01', end_date: '2028-12-31', description: null, routing_notes: null } }));
    expect(huge.rows.every(r => r.kind === 'show')).toBe(true);
  });
});

describe('helpers', () => {
  it('maps booking statuses to badges', () => {
    expect(badgeFor('advancing')).toBe('confirmed');
    expect(badgeFor('completed')).toBe('played');
    expect(badgeFor('negotiation')).toBe('in_talks');
    expect(badgeFor('hold')).toBe('on_hold');
    expect(badgeFor('pitch')).toBe('pitched');
  });

  it('formats clock times', () => {
    expect(formatClock('00:15:00')).toBe('12:15 AM');
    expect(formatClock('12:00')).toBe('12:00 PM');
    expect(formatClock('25:00')).toBeNull();
    expect(formatClock(null)).toBeNull();
  });

  it('describes deals', () => {
    expect(moneyLines(booking({ deal_type: 'door_split', agreed_amount: null, fee: null }))).toEqual(['Door split']);
    expect(moneyLines(booking({ deal_type: null, agreed_amount: '450', fee: null }))).toEqual(['$450 agreed']);
    expect(moneyLines(booking({ deal_type: null, agreed_amount: null, fee: null }))).toEqual([]);
  });

  it('turns notes into plan bullets and caps them', () => {
    expect(planLinesFrom('- one\n2) two', null, '  \n• three')).toEqual(['one', 'two', 'three']);
    const many = Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n');
    expect(planLinesFrom(many)).toHaveLength(MAX_PLAN_LINES);
  });
});
