// lib/server/emailLinks.ts
//
// The records a sent email is filed against (show, venue, tour target, contact)
// arrive from callers — including IDs the AI agent supplies — and email_log has
// a foreign key on each. One stale or invented ID used to make the log insert
// fail *after* the email had already gone out, so the user saw "Failed" for an
// email the venue had received, and could send it twice (Oct 27 2026,
// Dan's SilverLeaf: the agent attached a booking id that did not exist).
//
// resolveEmailLinks runs before sending and keeps only links that exist and
// belong to the sending band; anything else is dropped (and reported) so the
// email is still sent and logged, just not filed against that record. This also
// stops a log row being tied to another band's records.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface EmailLinks {
  bookingId?: string | null;
  venueId?: string | null;
  tourVenueId?: string | null;
  contactId?: string | null;
}

export type EmailLinkKey = keyof EmailLinks;

export interface ResolvedEmailLinks {
  bookingId: string | null;
  venueId: string | null;
  tourVenueId: string | null;
  contactId: string | null;
}

/** The slice of the Supabase client used here (service role on the server). */
type LinkClient = { from: (table: string) => any };

type Check = { key: EmailLinkKey; id: string; run: () => PromiseLike<{ data: unknown; error: { message: string } | null }> };

/**
 * Returns the links that point at the band's own records; the rest come back
 * as null and are listed in `dropped`. A lookup error drops that link too —
 * sending still matters more than filing — and is logged.
 */
export async function resolveEmailLinks(
  client: LinkClient,
  actId: string,
  links: EmailLinks,
): Promise<{ links: ResolvedEmailLinks; dropped: EmailLinkKey[] }> {
  const resolved: ResolvedEmailLinks = { bookingId: null, venueId: null, tourVenueId: null, contactId: null };
  const dropped: EmailLinkKey[] = [];
  const checks: Check[] = [];

  const want = (key: EmailLinkKey, run: (id: string) => Check['run']) => {
    const id = links[key];
    if (!id) return;
    if (typeof id !== 'string' || !UUID_RE.test(id)) { dropped.push(key); return; }
    checks.push({ key, id, run: run(id) });
  };

  want('bookingId', id => () => client.from('bookings').select('id').eq('id', id).eq('act_id', actId).maybeSingle());
  want('venueId', id => () => client.from('venues').select('id').eq('id', id).eq('act_id', actId).maybeSingle());
  want('contactId', id => () => client.from('contacts').select('id').eq('id', id).eq('act_id', actId).maybeSingle());
  // tour_venues has no act_id; it belongs to the band through its tour.
  want('tourVenueId', id => () =>
    client.from('tour_venues').select('id, tour:tours!inner(act_id)').eq('id', id).eq('tour.act_id', actId).maybeSingle());

  const outcomes = await Promise.all(checks.map(async c => {
    try {
      const { data, error } = await c.run();
      if (error) {
        console.error('[emailLinks] lookup failed; sending without this link', { key: c.key, message: error.message });
        return { c, ok: false };
      }
      return { c, ok: Boolean(data) };
    } catch (err) {
      console.error('[emailLinks] lookup threw; sending without this link', { key: c.key, err });
      return { c, ok: false };
    }
  }));

  for (const { c, ok } of outcomes) {
    if (ok) resolved[c.key] = c.id;
    else dropped.push(c.key);
  }
  return { links: resolved, dropped };
}

/**
 * The band's tour targets for a venue on tours that aren't cancelled.
 *
 * An email to a venue is contact with it on every live tour it's targeted on,
 * whether or not the sender knew the tour target id: replies from the inbox
 * and emails the agent sends carry only the venue. Without this the outreach
 * list's "days since last contact" never moved for those sends (Oct 27 2026,
 * Rustic Pine and Dan's SilverLeaf). Lookup failures return [] (logged).
 */
export async function findVenueTargets(client: LinkClient, actId: string, venueId: string): Promise<string[]> {
  try {
    const { data, error } = await client
      .from('tour_venues')
      .select('id, tour:tours!inner(act_id, status)')
      .eq('venue_id', venueId)
      .eq('tour.act_id', actId)
      .neq('tour.status', 'cancelled');
    if (error) {
      console.error('[emailLinks] tour target lookup failed', { venueId, message: error.message });
      return [];
    }
    return ((data ?? []) as Array<{ id: string }>).map(r => r.id);
  } catch (err) {
    console.error('[emailLinks] tour target lookup threw', { venueId, err });
    return [];
  }
}

/** The bare address out of a recipient such as `"Dan" <dan@venue.com>`; null when there is none. */
export function plainAddress(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const angled = raw.match(/<([^<>\s]+@[^<>\s]+)>/);
  const bare = angled ? angled[1] : raw.trim();
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(bare) ? bare.toLowerCase() : null;
}

/** An address as an exact, case-insensitive ILIKE pattern: `%`, `_` and `\` are matched literally. */
export function exactIlike(address: string): string {
  return address.replace(/[\\%_]/g, ch => `\\${ch}`);
}

export interface AddressMatch {
  /** The band's tour targets (live tours) whose venue has this address. */
  targetIds: string[];
  /** The band's venues with this address, on its own record or a saved contact's. */
  venueIds: string[];
}

/**
 * Finds the band's tour targets and venues for a recipient address.
 *
 * Used when an email names no venue (a reply to an unmatched inbox email) or
 * names a venue copy that isn't on any tour. Bands collect duplicate venue rows
 * (several "The Mishawaka" records, Dec 16 2026), so the address is what ties
 * an email to the target the band is actually working. Lookup failures return
 * empty lists (logged): sending matters more than filing.
 */
export async function findAddressTargets(client: LinkClient, actId: string, recipient: string): Promise<AddressMatch> {
  const none: AddressMatch = { targetIds: [], venueIds: [] };
  const address = plainAddress(recipient);
  if (!address) return none;
  const pattern = exactIlike(address);
  try {
    const [targets, venues, contacts] = await Promise.all([
      client.from('tour_venues')
        .select('id, venue_id, venue:venues!inner(email), tour:tours!inner(act_id, status)')
        .ilike('venue.email', pattern)
        .eq('tour.act_id', actId)
        .neq('tour.status', 'cancelled'),
      client.from('venues').select('id').eq('act_id', actId).ilike('email', pattern),
      client.from('contacts').select('venue_id').eq('act_id', actId).ilike('email', pattern).not('venue_id', 'is', null),
    ]);
    const failed = [targets, venues, contacts].find(r => r.error);
    if (failed) {
      console.error('[emailLinks] address lookup failed', { message: failed.error.message });
      return none;
    }
    const targetRows = (targets.data ?? []) as Array<{ id: string; venue_id: string | null }>;
    const venueIds = new Set<string>();
    for (const t of targetRows) if (t.venue_id) venueIds.add(t.venue_id);
    for (const v of (venues.data ?? []) as Array<{ id: string }>) venueIds.add(v.id);
    for (const c of (contacts.data ?? []) as Array<{ venue_id: string | null }>) if (c.venue_id) venueIds.add(c.venue_id);
    return { targetIds: targetRows.map(t => t.id), venueIds: [...venueIds] };
  } catch (err) {
    console.error('[emailLinks] address lookup threw', { err });
    return none;
  }
}
