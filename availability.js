/* ============================================================
   BROADLINE LIVING — LIVE AVAILABILITY (Rentals United iCal)
   Fetches each unit's public iCal feed directly (CORS-open) and
   exposes booked date ranges + earliest-available date. No backend,
   no build step — just a client-side fetch + a tiny VEVENT parser.
   ============================================================ */

function icalUrlFor(ruApartmentId) {
  return `https://new.rentalsunited.com/iCal/iCal.ashx?apa=${ruApartmentId}&google=1`;
}

/* Parses DTSTART/DTEND (VALUE=DATE, all-day) pairs out of a VEVENT block.
   RU's feed uses whole-day blocks tagged SUMMARY:Unavailable. */
function parseICalBusyRanges(icalText) {
  const ranges = [];
  const events = icalText.split('BEGIN:VEVENT').slice(1);
  for (const block of events) {
    const startMatch = block.match(/DTSTART[^:]*:(\d{8})/);
    const endMatch = block.match(/DTEND[^:]*:(\d{8})/);
    if (!startMatch || !endMatch) continue;
    ranges.push({
      start: isoFromICalDate(startMatch[1]),
      end: isoFromICalDate(endMatch[1])
    });
  }
  return ranges;
}

function isoFromICalDate(d) {
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
}

function dateFromISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function todayMidnight() {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
}

/* The first day a stay can start. Same-day move-ins close at 3pm New York
   time: past that the home can't be readied and handed over today, so an
   open home starts tomorrow. New York's clock, not the visitor's, because
   that is where the keys are — a guest browsing from London at 9pm their
   time is still before 3pm here. Returned as local midnight, like every
   other date on the site. */
const SAME_DAY_CUTOFF_HOUR = 15;
function firstMoveInDay(now = new Date()) {
  const p = {};
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', hourCycle: 'h23'
  }).formatToParts(now).forEach(x => { p[x.type] = x.value; });
  const d = new Date(+p.year, +p.month - 1, +p.day);
  if (+p.hour >= SAME_DAY_CUTOFF_HOUR) d.setDate(d.getDate() + 1);
  return d;
}

/* Fetches and parses a unit's live busy ranges. Returns [] on any
   fetch failure so a feed hiccup shows "fully open" rather than
   crashing the calendar — caller should still treat that cautiously.

   `extraBlocked` is the unit's hand-entered `blocked` list from units-config,
   merged on top of the feed. Since Airbnb moved to Andora (Dec 2026), Airbnb
   bookings no longer reach the Rentals United feed, so a booking can be
   blocked here by hand until the new feeds are in.

   `ignoreFeed` is the opposite: ranges the feed still carries for a stay that
   was cancelled after Airbnb left Rentals United, which RU will not release.
   Only an exact start and end match is dropped, so anything else in the feed
   still blocks. */
async function fetchBusyRanges(ruApartmentId, extraBlocked, ignoreFeed) {
  try {
    const res = await fetch(icalUrlFor(ruApartmentId));
    if (!res.ok) throw new Error('iCal fetch failed: ' + res.status);
    const text = await res.text();
    const manual = (extraBlocked || []).filter(b => b && b.start && b.end)
      .map(b => ({ start: b.start, end: b.end }));
    const stale = ignoreFeed || [];
    return parseICalBusyRanges(text)
      .filter(r => !stale.some(s => s && s.start === r.start && s.end === r.end))
      .concat(manual);
  } catch (err) {
    console.error('Availability fetch failed for', ruApartmentId, err);
    return null; // null = unknown/failed, distinct from [] = confirmed open
  }
}

/* Busy ranges for a home that has no iCal feed — a direct let we hold for an
   owner outside Rentals United. There is no live calendar to read, so the only
   two things that can block a date are the opening date and whatever has been
   blocked by hand in units-config.

   Everything before `availableFrom` is one long busy range, which means
   earliestAvailable() lands on the opening date by itself and the calendar
   greys out the run-up without any special-casing further up the stack. */
function directBusyRanges(directLet) {
  if (!directLet) return [];
  const out = [];
  if (directLet.availableFrom) {
    out.push({ start: '2000-01-01', end: directLet.availableFrom });
  }
  (directLet.blocked || []).forEach(b => {
    if (b && b.start && b.end) out.push({ start: b.start, end: b.end });
  });
  return out;
}

function isDateBusy(date, busyRanges) {
  const t = date.getTime();
  return busyRanges.some(r => t >= dateFromISO(r.start).getTime() && t < dateFromISO(r.end).getTime());
}

/* Earliest date, starting from the first move-in day (today, or tomorrow
   once it's past 3pm in New York), that begins a continuous open
   stretch of at least `minNights` (default 30, matching the 1-month
   minimum stay). Scans up to 3 years out as a sane bound. */
function earliestAvailable(busyRanges, minNights = 30) {
  if (!busyRanges) return null;
  let cursor = firstMoveInDay();
  const horizon = new Date(cursor.getFullYear() + 3, cursor.getMonth(), cursor.getDate());
  while (cursor < horizon) {
    if (!isDateBusy(cursor, busyRanges)) {
      // check the run from here is long enough
      let ok = true;
      for (let n = 1; n < minNights; n++) {
        const d = new Date(cursor);
        d.setDate(d.getDate() + n);
        if (isDateBusy(d, busyRanges)) { ok = false; cursor = d; break; }
      }
      if (ok) return cursor;
    } else {
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return null; // nothing open in the scan window
}

if (typeof window !== 'undefined') {
  window.BroadlineAvailability = {
    fetchBusyRanges,
    directBusyRanges,
    isDateBusy,
    earliestAvailable,
    firstMoveInDay,
    dateFromISO
  };
}
