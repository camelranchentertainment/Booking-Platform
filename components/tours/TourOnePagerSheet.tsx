// components/tours/TourOnePagerSheet.tsx
//
// The printable tour one-pager: a letter-size sheet with the desert highway
// header, the route (one card per show, dashed cards for open nights), the
// plan box and a footer. It renders only what lib/tourOnePager.ts built, so
// whether pay shows is decided on the server, not here.
//
// Layout and print rules live in the `.one-pager*` classes in
// styles/globals.css. The ref is forwarded so the page can turn the sheet
// into an image.

import { forwardRef } from 'react';
import { HighwayScene } from './TourHighwayHero';
import { formatShowDate } from '../../lib/formatDate';
import {
  ONE_PAGER_BADGE_LABELS,
  type OnePagerOpenRow,
  type OnePagerShowRow,
  type TourOnePager,
} from '../../lib/tourOnePager';

interface Props {
  onePager: TourOnePager;
}

function DateBlock({ day }: { day: string | null }) {
  if (!day) {
    return (
      <div className="one-pager-date">
        <span className="one-pager-date-dow">Date</span>
        <span className="one-pager-date-num">TBD</span>
      </div>
    );
  }
  return (
    <div className="one-pager-date">
      <span className="one-pager-date-dow">{formatShowDate(day, { weekday: 'short' })}</span>
      <span className="one-pager-date-num">{formatShowDate(day, { day: 'numeric' })}</span>
      <span className="one-pager-date-mon">{formatShowDate(day, { month: 'short' })}</span>
    </div>
  );
}

function ShowCard({ row }: { row: OnePagerShowRow }) {
  const meta = [
    row.town,
    row.doorTime ? `Doors ${row.doorTime}` : null,
    row.setTime ? `Set ${row.setTime}` : null,
  ].filter(Boolean).join(' · ');
  const facts = [...(row.money ?? []), ...row.logistics];

  return (
    <li className={`one-pager-row one-pager-row--${row.badge}`}>
      <DateBlock day={row.date} />
      <div className="one-pager-row-body">
        <div className="one-pager-row-head">
          <h3 className="one-pager-venue">{row.venueName}</h3>
          <span className={`one-pager-badge one-pager-badge--${row.badge}`}>
            {ONE_PAGER_BADGE_LABELS[row.badge]}
          </span>
        </div>
        {meta && <p className="one-pager-meta">{meta}</p>}
        {facts.length > 0 && (
          <ul className="one-pager-facts">
            {facts.map(f => <li key={f}>{f}</li>)}
          </ul>
        )}
      </div>
    </li>
  );
}

function OpenCard({ row }: { row: OnePagerOpenRow }) {
  const single = row.startDate === row.endDate;
  const label = single
    ? formatShowDate(row.startDate, { weekday: 'short', month: 'short', day: 'numeric' })
    : `${formatShowDate(row.startDate, { weekday: 'short', month: 'short', day: 'numeric' })} – ${formatShowDate(row.endDate, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  return (
    <li className="one-pager-row one-pager-row--open">
      <span className="one-pager-open-dates">{label}</span>
      <span className="one-pager-open-label">{single ? 'Open night' : 'Open nights'} · still booking</span>
    </li>
  );
}

/** "July 14–18, 2027", "July 30–August 3, 2027" or "Dec 30, 2027–Jan 2, 2028" style. */
function dateRange(start: string | null, end: string | null): string | null {
  const one = start ?? end;
  if (!one) return null;
  const long = (d: string) => formatShowDate(d, { month: 'long', day: 'numeric', year: 'numeric' });
  if (!start || !end || start === end) return long(one);
  const year = start.slice(0, 4);
  if (year !== end.slice(0, 4)) return `${long(start)}–${long(end)}`;
  const month = (d: string) => formatShowDate(d, { month: 'long' });
  const day = (d: string) => formatShowDate(d, { day: 'numeric' });
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${month(start)} ${day(start)}–${day(end)}, ${year}`
    : `${month(start)} ${day(start)}–${month(end)} ${day(end)}, ${year}`;
}

/** The one-pager sheet. Purely presentational. */
const TourOnePagerSheet = forwardRef<HTMLElement, Props>(function TourOnePagerSheet({ onePager }, ref) {
  const range = dateRange(onePager.startDate, onePager.endDate);
  const subline = [onePager.states.join(' · '), range].filter(Boolean).join('  |  ');
  const hasRows = onePager.rows.length > 0;

  return (
    <article ref={ref} className="one-pager-sheet" aria-label={`${onePager.tourName} one-pager`}>
      <header className="one-pager-hero">
        <HighwayScene className="one-pager-hero-art" />
        <div className="one-pager-hero-text">
          {onePager.bandName && <p className="one-pager-band">{onePager.bandName}</p>}
          <h1 className="one-pager-title">{onePager.tourName}</h1>
          {subline && <p className="one-pager-sub">{subline}</p>}
        </div>
      </header>

      <section className="one-pager-section" aria-labelledby="one-pager-route">
        <h2 id="one-pager-route" className="one-pager-heading">The <span>Route</span></h2>
        {hasRows ? (
          <ol className="one-pager-route">
            {onePager.rows.map((row, i) => row.kind === 'show'
              ? <ShowCard key={`s-${i}-${row.date ?? 'tbd'}`} row={row} />
              : <OpenCard key={`o-${row.startDate}`} row={row} />)}
          </ol>
        ) : (
          <p className="one-pager-empty">No shows yet. Add shows or set the tour dates to fill the route.</p>
        )}
        {onePager.stillWorkingOn.length > 0 && (
          <p className="one-pager-working">
            <strong>Still working on:</strong> {onePager.stillWorkingOn.join(' · ')}
            {onePager.stillWorkingOnMore > 0 && ` · +${onePager.stillWorkingOnMore} more`}
          </p>
        )}
      </section>

      {onePager.planLines.length > 0 && (
        <section className="one-pager-section" aria-labelledby="one-pager-plan">
          <h2 id="one-pager-plan" className="one-pager-heading">The <span>Plan</span></h2>
          <ul className="one-pager-plan">
            {onePager.planLines.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        </section>
      )}

      <footer className="one-pager-footer">
        <span className="one-pager-brand">Camel Ranch Booking</span>
        <span>
          Tour plan as of {formatShowDate(onePager.asOf, { month: 'short', day: 'numeric', year: 'numeric' })}
          {onePager.includesMoney ? ' · Admin copy, includes pay' : ' · Open nights are still being booked'}
        </span>
      </footer>
    </article>
  );
});

export default TourOnePagerSheet;
