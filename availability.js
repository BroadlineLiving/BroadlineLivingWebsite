/* ============================================================
   BROADLINE LIVING — LIVE AVAILABILITY (Andora iCal)
   Fetches each unit's public iCal feed directly (CORS-open) and
   exposes booked date ranges + earliest-available date. No backend,
   no build step — just a client-side fetch + a tiny VEVENT parser.
   ============================================================ */

function icalUrlFor(icalId) {
  return `https://api.rovetravel.com/v2/ical/${icalId}.ics`;
}

/* Parses DTSTART/DTEND (VALUE=DATE, all-day) pairs out of a VEVENT block.
   Andora's feed uses whole-day blocks tagged Reserved or Not available. */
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

/* Fetches and parses a unit's live busy ranges. Returns null on any
   fetch failure so a feed hiccup does not show a home as open or risk
   crashing the calendar — caller should still treat that cautiously.

   `extraBlocked` is the unit's hand-entered `blocked` list from units-config,
   merged on top of the feed. */
async function fetchBusyRanges(icalId, extraBlocked) {
  if (!icalId) return null; // no calendar yet: unknown, not open
  try {
    const res = await fetch(icalUrlFor(icalId),{signal:AbortSignal.timeout(16000),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
    if (!res.ok) throw new Error('iCal fetch failed: ' + res.status);
    const text = await res.text();
    if(!text.includes('BEGIN:VCALENDAR') || !text.includes('END:VCALENDAR'))return null;
    const events=parseICalBusyRanges(text);
    if(events.length!==text.split('BEGIN:VEVENT').length-1 || events.some(b=>b.start>=b.end))return null;
    const manual = (extraBlocked || []).filter(b => b && b.start && b.end)
      .map(b => ({ start: b.start, end: b.end }));
    return events.concat(manual);
  } catch (err) {
    console.warn('Availability temporarily unavailable');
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

'use strict'
function calendarSnapshot(entries, now = new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]))
  const day=86400000
  const today=Date.UTC(+parts.year,+parts.month-1,+parts.day)
  const first=today+(+parts.hour>=15?day:0)
  const iso=ms=>new Date(ms).toISOString().slice(0,10)
  const valid=s=>typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && iso(Date.parse(s))===s
  const picks=[],units=Object.create(null)
  for(const {key,ranges,inquiryOnly} of entries){
    if(inquiryOnly || !/^[a-z0-9-]+$/.test(key) || !Array.isArray(ranges) || Object.hasOwn(units,key))continue
    if(!ranges.every(b=>b&&valid(b.start)&&valid(b.end)&&b.end>b.start))continue
    const merged=[]
    for(const b of [...ranges].sort((a,b)=>a.start.localeCompare(b.start))){
      const last=merged[merged.length-1]
      if(last && b.start<=last.end){ if(b.end>last.end)last.end=b.end }
      else merged.push({start:b.start,end:b.end})
    }
    let start=first,lastEnd=null
    for(const b of merged){
      const a=Date.parse(b.start),z=Date.parse(b.end)
      if(z<=first){lastEnd=z;continue}
      if(a>=start+30*day)break
      if(z>start)start=z
    }
    units[key]=merged.filter(b=>b.end>iso(today)).map(b=>({start:b.start<iso(today)?iso(today):b.start,end:b.end}))
    if(start>=first+1095*day)continue
    // A gap is measured only from an observed release. Missing history
    // provides no evidence of a long vacancy. Never publish this value.
    const since=start===first && lastEnd!==null?lastEnd:start
    picks.push({key,start,since})
  }
  picks.sort((a,b)=>a.start-b.start || a.since-b.since || a.key.localeCompare(b.key))
  return {generatedAt:now.toISOString(),units,featured:picks.slice(0,3).map(x=>x.key)}
}

let liveWindows=new Map();
let topHomes=[];
async function loadCurrent(){
  const units=window.BROADLINE_UNITS;
  const rows=await Promise.all(Object.entries(units).map(async([key,u])=>{
    if(u.inquiryOnly)return {key};
    const ranges=u.directLet?directBusyRanges(u.directLet):await fetchBusyRanges(u.icalId,u.blocked);
    return {key,ranges};
  }));
  const result=calendarSnapshot(rows);
  liveWindows=new Map(Object.entries(result.units));
  topHomes=result.featured;
}
function selectedHomes(){return topHomes}
function currentRanges(key){return liveWindows.get(key)||null}
if (typeof window !== 'undefined') {
  window.BroadlineAvailability = {
    loadCurrent, selectedHomes, currentRanges, fetchBusyRanges,
    directBusyRanges,
    isDateBusy,
    earliestAvailable,
    firstMoveInDay,
    dateFromISO
  };
}
