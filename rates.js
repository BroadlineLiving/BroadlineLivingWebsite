/* ============================================================
   BROADLINE LIVING — PUBLISHED RATES
   ============================================================
   Reads the final guest-facing nightly rates that the Revenue
   Engine publishes to Supabase. This REPLACES pricing.js.

   WHY THIS EXISTS
   pricing.js computed prices in the browser, which meant shipping
   the entire pricing model to every visitor: base rent per unit,
   the seasonal markup curve, floors, decay parameters, LOS
   discounts and the host fee. Anyone could derive exactly what
   Broadline pays in rent and what margin it makes on each home.

   This file ships none of that. It reads only the final nightly
   number per date range — the same table the Rentals United push
   reads — so the website and RU can never quietly disagree, and
   there is nothing here worth reverse-engineering.

   NEVER reintroduce base rent, markup, floors or config values to
   this file or to units-config.js.

   NO PUBLISHED RATE = NO QUOTE
   If a date in the requested range has no published rate, this
   returns ok:false. The caller must fall back to "Inquire" rather
   than inventing a number. A wrong public price is worse than no
   price. Units are only quotable once the engine has published
   them, which is deliberate.
   ============================================================ */

(function () {
  'use strict';

  var SUPABASE_URL = 'https://gtjlnuoqwnjxramexnmn.supabase.co';
  // Public anon key. published_rates is world-readable by design and holds
  // only final rates — see published_rates.sql for why that is safe.
  var SUPABASE_ANON = 'sb_publishable_1kRz8k_lW6lRUISa5DxZjg_86XXawLE';

  var DAY = 86400000;

  /* Date-only strings must be parsed as LOCAL midnight. `new Date("2026-08-10")`
     parses as UTC midnight, which is the previous day in New York and shifts
     every rate block by one day. This bug has bitten this codebase before. */
  function parseDate(iso) {
    if (!iso) return null;
    var p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return null;
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function toISO(d) {
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }
  function addDays(d, n) { var r = new Date(d); r.setDate(r.getDate() + n); return r; }
  function nightsBetween(a, b) { return Math.round((b - a) / DAY); }

  /* ---- NYC Hotel Room Occupancy Tax --------------------------------------
     CPA-confirmed (Aug 2026): NYS/NYC *sales* tax does NOT apply to this
     furnished-apartment model (20 NYCRR 527.9 — a furnished living unit is
     outside the "hotel" definition when no housekeeping/food/hotel services
     are provided). Only the occupancy tax applies:

         5.875% of rent  +  $2.00 per room per night

     Exempt entirely at 180+ consecutive nights. Rooms = bedrooms + 1, since
     the living room counts; a studio is 1 room. */
  var OCCUPANCY_PCT = 0.05875;
  var PER_ROOM_NIGHT = 2.00;
  var TAX_EXEMPT_NIGHTS = 180;

  /* `noTax` is for homes outside New York City — a New Jersey direct let has
     no NYC occupancy tax to charge, and `exempt` is deliberately NOT reused
     for it: exempt means "this stay crossed 180 nights and saved the tax",
     which the UI advertises. There is no saving to advertise when the tax
     never applied. `none` says that instead, and the UI drops the line. */
  function taxFor(rentTotal, nights, rooms, noTax) {
    if (noTax) {
      return { pct: 0, perRoom: 0, total: 0, exempt: false, none: true, wouldHaveBeen: 0 };
    }
    var pct = rentTotal * OCCUPANCY_PCT;
    var perRoom = PER_ROOM_NIGHT * (rooms || 1) * nights;
    var full = pct + perRoom;
    if (nights >= TAX_EXEMPT_NIGHTS) {
      /* `wouldHaveBeen` is the tax this stay avoids by crossing 180 nights.
         That is the number worth showing: comparing against the guest's
         current shorter stay understates it badly — a one-month selection
         carries one month of tax, so the "saving" looked like a single
         month's worth rather than the whole exempt term. */
      return { pct: 0, perRoom: 0, total: 0, exempt: true, wouldHaveBeen: full };
    }
    return { pct: pct, perRoom: perRoom, total: full, exempt: false, wouldHaveBeen: full };
  }

  /* ---- fetching ----------------------------------------------------------
     Keyed on ru_property_id because that is what units-config.js already
     carries per unit. Returns [] for "no rates published", null for "the
     lookup failed" — the caller must not treat those the same. */
  var _cache = {};

  /* Direct price is the published rate plus 2%. published_rates.nightly is
     what is typed on the Publish tab and what Rentals United grosses up for
     Airbnb's host fee; Airbnb is untouched by this. The website (and the
     engine's Quote tab, which must match it) charges 2% more than that rate.

     Applied here, at the single point a published rate enters the site, so
     everything downstream builds on the higher figure: the length-of-stay
     discount, the vacancy-gap charge, NYC tax, and the 5% pay-monthly uplift,
     which therefore stacks on top (published x 1.02 x 1.05). It is never
     shown to guests as a separate line; they just see the price.

     Direct lets (units-config directLet) set their own nightly and are not
     uplifted. The engine's Quote tab holds the same constant as
     PQ.DIRECT_UPLIFT: change both together. */
  var DIRECT_UPLIFT = 0.02;

  function fetchRates(ruPropertyId) {
    if (!ruPropertyId) return Promise.resolve([]);
    if (_cache[ruPropertyId]) return Promise.resolve(_cache[ruPropertyId]);

    var url = SUPABASE_URL + '/rest/v1/published_rates' +
      '?select=date_from,date_to,nightly,min_nights' +
      '&ru_property_id=eq.' + encodeURIComponent(ruPropertyId) +
      '&order=date_from';

    return fetch(url, {
      headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON }
    }).then(function (r) {
      if (!r.ok) throw new Error('rates ' + r.status);
      return r.json();
    }).then(function (rows) {
      var parsed = (rows || []).map(function (x) {
        return {
          from: parseDate(x.date_from),
          to: parseDate(x.date_to),          // inclusive last night
          nightly: parseFloat(x.nightly) * (1 + DIRECT_UPLIFT),
          minNights: parseInt(x.min_nights, 10) || 30
        };
      }).filter(function (x) { return x.from && x.to && isFinite(x.nightly); });
      _cache[ruPropertyId] = parsed;
      return parsed;
    }).catch(function (e) {
      console.error('Published rates unavailable for', ruPropertyId, e);
      return null;
    });
  }

  /* ---- Direct lets (not on Rentals United) -------------------------------
     A home we let for an owner directly has no engine-published curve and no
     iCal feed. Its rate is one flat nightly declared in units-config, which
     this turns into the same row shape the published table produces, so every
     downstream path — quoting, the LOS discount, the minimum stay, coverage
     bounds — is the ordinary one rather than a parallel code path.

     Nothing here is fetched, so it resolves synchronously. */
  function directRates(d) {
    if (!d || !isFinite(parseFloat(d.nightly))) return [];
    var from = parseDate(d.availableFrom);
    if (!from) return [];
    var to = parseDate(d.through);
    if (!to) {
      to = new Date(from);
      to.setMonth(to.getMonth() + (d.coverThroughMonths || 24));
    }
    return [{
      from: from,
      to: to,
      nightly: parseFloat(d.nightly),
      minNights: parseInt(d.minNights, 10) || 30
    }];
  }

  /* The one entry point callers should use: hands back whichever source this
     unit prices from. */
  function ratesFor(unit) {
    if (!unit) return Promise.resolve([]);
    if (unit.directLet) return Promise.resolve(directRates(unit.directLet));
    return fetchRates(unit.ruPropertyId);
  }

  function rateOn(rates, date) {
    for (var i = 0; i < rates.length; i++) {
      if (date >= rates[i].from && date <= rates[i].to) return rates[i];
    }
    return null;
  }

  /* Earliest and latest dates we have any published rate for. Used to bound
     the calendar so guests can't pick into a stretch we can't price. */
  function coverage(rates) {
    if (!rates || !rates.length) return null;
    var from = rates[0].from, to = rates[0].to;
    for (var i = 1; i < rates.length; i++) {
      if (rates[i].from < from) from = rates[i].from;
      if (rates[i].to > to) to = rates[i].to;
    }
    return { from: from, to: to };
  }

  /* ---- quoting -----------------------------------------------------------
     Sums the published nightly rate for every night of the stay. Nightly is
     the source of truth; the monthly figure shown to a guest is 30 nights of
     it (NOT 30.4375 — that constant measures elapsed time, never converts a
     rate, and mixing the two made the old site's monthly disagree with its
     own stay total by ~1.5%). */
  var RATE_NIGHTS_PER_MONTH = 30;

  /* ---- Refundable security deposit ---------------------------------------
     $1,000 for every month booked, never more than one month's rent. So a
     three-month stay holds $3,000; anything from roughly five months up is
     capped at the monthly rate.

     Months are ROUNDED to the nearest whole month rather than taken as a
     fraction: a deposit is a round figure, and billing $1,167 because a stay
     ran 35 nights instead of 30 would be strange. A 35-night stay therefore
     holds $1,000, and 46 nights (1.53 months) holds $2,000.

     This is refundable, so it is deliberately NOT part of the quoted total --
     it is held, not spent. The UI must present it separately or it reads as a
     price rise. */
  var DEPOSIT_PER_MONTH = 1000;

  function depositFor(nights, monthlyRate) {
    var wholeMonths = Math.max(1, Math.round(nights / RATE_NIGHTS_PER_MONTH));
    return Math.min(DEPOSIT_PER_MONTH * wholeMonths, Math.round(monthlyRate));
  }

  /* ---- Vacancy gap ("burn days") -----------------------------------------
     Nights between a home opening up and the guest actually moving in earn
     nothing. Previously nothing recovered them: the engine publishes block
     rates and never passes a move-in date, so published_rates carries no gap
     charge at all, and the website's old copy of that math went with
     pricing.js. This restores it on the published-rate side.

     GAP_LIMIT_DAYS also bounds what we will quote at all. Past it the empty
     stretch is long enough that the rate is a conversation, not a formula —
     the UI shows an inquiry prompt instead of a number. It matches the
     instant-apply window on purpose, so "can I get a price" and "can I apply"
     are the same question rather than two different cutoffs.

     BURN_RECOVERY_PCT is the dial. The old model charged 85% of BASE RENT per
     burn night — i.e. recover the landlord cost, not the margin. Base rent is
     deliberately not available in the browser any more, so this is expressed
     against the published nightly instead. Across the markup range actually
     in use (~20-110%), 85% of base lands near 0.45-0.57 of the published
     nightly, so 0.5 approximates the old behaviour. Tune this one number if
     you want gaps to hurt more or less. */
  /* ---- Length-of-stay discount -------------------------------------------
     published_rates carries ONE rate per month per unit, and the engine builds
     each of those blocks by pricing a 30-night stay — so every published
     nightly is a one-month rate with the one-month LOS tier (0%) already in it.
     Without this, a twelve-month booking paid the one-month rate on every
     night: ~9% above what the engine would actually sign, and the longer the
     stay the worse it got.

     Anchors and the log interpolation between them are a copy of
     losDiscountPct() in the revenue engine and MUST match CFG.losDiscount
     there. They are two copies of one rule, which is the same arrangement that
     let the discount go missing here in the first place — the fix is to publish
     these alongside the rates so both sides read one source. Until then, if you
     change them in the engine, change them here in the same commit.

     Applied to rent only. The vacancy-gap charge is added afterwards and is NOT
     discounted, matching the engine's order of operations. */
  /* 30 Nov 2026: 6-month 5% -> 6%, 12-month 8% -> 9%, to match the engine's
     saved config (Supabase config row, losDiscount). */
  var LOS_DISCOUNT = { 1: 0, 3: 4, 6: 6, 12: 9 };

  function losDiscountPct(months) {
    var m = Math.max(1, months);
    if (m >= 12) return LOS_DISCOUNT[12];
    /* No discount at all under 3 months (90 nights). The 1-to-3-month taper
       was removed on 26 Oct 2026: a 60-night stay used to get ~2.5% off. From
       3 months up the curve is unchanged, so a stay steps from 0% to the
       3-month tier at 90 nights. */
    if (m < 3) return LOS_DISCOUNT[1];
    var anchors = [[1, LOS_DISCOUNT[1]], [3, LOS_DISCOUNT[3]], [6, LOS_DISCOUNT[6]], [12, LOS_DISCOUNT[12]]];
    for (var i = 0; i < anchors.length - 1; i++) {
      var m1 = anchors[i][0], d1 = anchors[i][1];
      var m2 = anchors[i + 1][0], d2 = anchors[i + 1][1];
      if (m >= m1 && m <= m2) {
        var t = (Math.log(m) - Math.log(m1)) / (Math.log(m2) - Math.log(m1));
        return d1 + t * (d2 - d1);
      }
    }
    return LOS_DISCOUNT[12];
  }

  /* Two tiers, because the two kinds of empty night are not the same thing.

     The first few nights after a checkout are turnover — cleaning, inspection,
     the slack between any two bookings. You would lose most of them whoever
     moved in, so the guest carries half.

     Past that it is inventory you are holding for this guest specifically, and
     the minimum stay is 30 nights, so you cannot sell a 9-day hole to anybody.
     That is close to a total loss and the guest carries 85% of it.

     This is the dial for how hard a late move-in is pushed. Raising
     GAP_RATE_HARD steers guests to the open date harder; lowering it books more
     late starts at a worse yield. */
  var GAP_SOFT_NIGHTS  = 5;
  var GAP_RATE_SOFT    = 0.50;
  var GAP_RATE_HARD    = 0.85;

  /* How far past a home's opening date we will show a price. Past it the UI
     hands the guest to the inquiry form instead of a number.

     It is the SAME window as instant apply (BOOK_WINDOW_DAYS in booking.js):
     a guest sees a price exactly when they can act on it, so "can I get a
     price" and "can I apply" are one question. booking.js passes each home's
     own apply window as opts.limitDays, so a home that widens its window
     (the Union City direct let takes 10) widens its price window with it;
     this default covers any caller that does not pass one.

     This was raised to 30 on 1 Oct 2026, which let a price show for dates a
     guest could not book, and put it back to 5 on 21 Oct 2026. The quote tool
     in the Revenue Engine has no such limit: an operator can see any number. */
  var GAP_LIMIT_DAYS = 5;

  /* ---- Payment options ----------------------------------------------------
     Pay the whole stay at signing, or pay monthly for 5% more on the rate.
     The uplift applies to RENT, and tax is then recalculated on that higher
     rent — tax is a percentage of what's actually charged, so applying the
     uplift after tax would quietly under-collect it.

     The first installment is due at signing alongside the deposit, so the
     guest hands over one month plus the deposit rather than the full term. */
  var INSTALLMENT_UPLIFT = 0.05;

  /* `flatRate` collapses the two tiers into one rate for every empty night.
     A home we let directly for an owner does not cost us a lease payment while
     it sits, so the hard tier — which exists to recover rent we are paying
     anyway — would be charging for a loss we are not taking. Pass null to use
     the normal 50%/85% split. */
  function burnCostFor(rates, availableDate, moveIn, flatRate) {
    if (!availableDate || moveIn <= availableDate) return { days: 0, cost: 0 };
    var days = nightsBetween(availableDate, moveIn);
    var cost = 0, i = 0;
    for (var d = new Date(availableDate); d < moveIn; d = addDays(d, 1), i++) {
      var r = rateOn(rates, d);
      // No published rate for a burn night: skip it rather than guess. Under-
      // charging is better than inventing a number for a date we can't price.
      if (!r) continue;
      var pct = (flatRate != null) ? flatRate
                                   : (i < GAP_SOFT_NIGHTS ? GAP_RATE_SOFT : GAP_RATE_HARD);
      cost += r.nightly * pct;
    }
    return { days: days, cost: cost };
  }

  /* opts.availableDate — the date the home actually frees up. Supplying it
     enables the vacancy-gap charge and the too-large-gap cutoff. Omitting it
     quotes with no gap logic at all, which is right for hypothetical ranges
     (e.g. costing a recommendation that starts on the open date). */
  function quote(rates, moveIn, moveOut, rooms, opts) {
    opts = opts || {};
    if (!rates) return { ok: false, reason: 'unavailable' };
    if (!rates.length) return { ok: false, reason: 'not-published' };

    var nights = nightsBetween(moveIn, moveOut);
    if (nights < 1) return { ok: false, reason: 'bad-range' };

    var minNights = rates[0].minNights || 30;
    if (nights < minNights) return { ok: false, reason: 'min-stay', minNights: minNights };

    /* Too long a gap between the home opening and the move-in: refuse to
       quote. Checked before pricing anything so no number is ever computed
       for a range we won't stand behind. */
    var avail = opts.availableDate || null;
    var limit = (opts.limitDays != null) ? opts.limitDays : GAP_LIMIT_DAYS;
    if (avail && nightsBetween(avail, moveIn) > limit) {
      return {
        ok: false, reason: 'gap-too-large',
        gapDays: nightsBetween(avail, moveIn),
        limitDays: limit,
        availableDate: avail
      };
    }

    var rentTotal = 0;
    for (var d = new Date(moveIn); d < moveOut; d = addDays(d, 1)) {
      var r = rateOn(rates, d);
      // A single unpriced night invalidates the whole quote. Do not
      // interpolate or carry a neighbouring rate across the gap.
      if (!r) return { ok: false, reason: 'no-rate-for-date', missing: toISO(d) };
      rentTotal += r.nightly;
    }

    /* Vacancy gap. Treated as rent — it is money paid to hold the home — so
       it sits inside the taxable base and lifts the effective nightly, which
       is what makes "move in when it opens" genuinely cheaper. */
    /* Long-stay discount, before the gap charge so the gap is never discounted
       — same order the engine applies them in. */
    var losPct = losDiscountPct(nights / RATE_NIGHTS_PER_MONTH);
    var rentBeforeLos = rentTotal;
    rentTotal = rentTotal * (1 - losPct / 100);

    var burn = burnCostFor(rates, avail, moveIn, opts.gapRate != null ? opts.gapRate : null);
    var rentPlusBurn = rentTotal + burn.cost;

    var avgNightly = rentPlusBurn / nights;
    var tax = taxFor(rentPlusBurn, nights, rooms, opts.noTax);
    var monthlyRate = Math.round(avgNightly * RATE_NIGHTS_PER_MONTH);
    var deposit = depositFor(nights, monthlyRate);
    var total = Math.round(rentPlusBurn + tax.total);
    var months = nights / RATE_NIGHTS_PER_MONTH;

    return {
      ok: true,
      nights: nights,
      months: Math.round(months * 100) / 100,
      nightlyRate: Math.round(avgNightly * 100) / 100,
      monthlyRate: monthlyRate,
      /* Rent AND tax, per month. This is the number to compare stays on:
         comparing rent-only monthlies hides the 180-night tax exemption, so a
         longer stay that is cheaper purely because tax drops off would look
         like no saving at all. */
      monthlyAllIn: Math.round((rentPlusBurn + tax.total) / months),
      rentTotal: Math.round(rentTotal),
      /* What the stay would have cost at the one-month rate, and what the long
         stay saves off it. Exposed so the UI can show the discount rather than
         just quietly charging less. */
      rentBeforeLos: Math.round(rentBeforeLos),
      losPct: Math.round(losPct * 100) / 100,
      losSaving: Math.round(rentBeforeLos - (rentBeforeLos * (1 - losPct / 100))),
      burnDays: burn.days,
      burnCost: Math.round(burn.cost),
      tax: {
        occupancyPct: Math.round(tax.pct),
        perRoomNight: Math.round(tax.perRoom),
        total: Math.round(tax.total),
        exempt: tax.exempt,
        /* true = this home is not in a taxing jurisdiction at all, so the UI
           shows no tax line rather than a $0 one. */
        none: tax.none === true,
        wouldHaveBeen: Math.round(tax.wouldHaveBeen),
        // Per month, so it can sit next to a per-month rent saving.
        perMonth: Math.round(tax.total / months),
        wouldHaveBeenPerMonth: Math.round(tax.wouldHaveBeen / months)
      },
      total: total,
      /* Refundable — held, not charged. Kept out of `total` on purpose; the
         caller shows it as a separate line and as part of "due at signing". */
      deposit: deposit,
      dueAtSigning: total + deposit,

      /* Two ways to pay the same stay. `payFull` is the figures above; the
         installment plan re-prices rent with the uplift and recomputes tax on
         top of it. Both carry the same refundable deposit. */
      /* Both plans expose the SAME shape so the UI can swap between them
         wholesale. Previously only the payment card knew about the uplift and
         every other figure kept showing the upfront price, so choosing
         "monthly" appeared to change nothing. */
      /* Two plans, same shape. Rent and the headline rate are the BASE
         figures on both — the installment uplift is a separate component, not
         folded into the rate, so the advertised monthly never changes based on
         how you choose to pay. Tax is a stay-level charge collected in full at
         signing on both plans; only rent is ever spread. */
      payFull: (function () {
        /* Totals are summed from the ROUNDED components, not rounded from the
           unrounded sum. Otherwise the lines on screen add to one thing and
           the total prints another — an off-by-one the guest can see. */
        var rent = Math.round(rentPlusBurn), tx = Math.round(tax.total);
        return {
        available: true,
        rentForStay: rent,
        surcharge: 0,
        taxTotal: tx,
        exempt: tax.exempt,
        none: tax.none === true,
        deposit: deposit,
        total: rent + tx,
        atSigning: rent + tx + deposit,
        monthlyRate: monthlyRate,
        nightlyRate: Math.round(avgNightly * 100) / 100
        };
      })(),
      payMonthly: (function () {
        var surcharge = rentPlusBurn * INSTALLMENT_UPLIFT;
        var chargeableRent = rentPlusBurn + surcharge;
        var upTax = taxFor(chargeableRent, nights, rooms, opts.noTax);
        var installments = Math.max(1, Math.round(months));
        // Rent + surcharge is what gets spread. Tax never is.
        var rentR = Math.round(rentPlusBurn);
        var surR = Math.round(surcharge);
        var taxR = Math.round(upTax.total);
        // Spread the rounded chargeable rent so installments reconcile too.
        var rentPer = Math.round((rentR + surR) / installments);
        var upTotal = rentR + surR + taxR;
        return {
          /* A single-installment "plan" is not a plan — it's the whole stay
             with a surcharge bolted on, and it would price ABOVE paying
             upfront. Offer the choice only when there is something to spread. */
          available: installments >= 2,
          upliftPct: INSTALLMENT_UPLIFT * 100,
          // Base rent, same as payFull — the surcharge stands on its own line.
          rentForStay: rentR,
          surcharge: surR,
          taxTotal: taxR,
          exempt: upTax.exempt,
          none: upTax.none === true,
          deposit: deposit,
          total: upTotal,
          installments: installments,
          rentPerInstallment: rentPer,
          /* First rent installment + ALL the tax + the deposit. */
          atSigning: rentPer + taxR + deposit,
          premium: upTotal - (Math.round(rentPlusBurn) + Math.round(tax.total)),
          // Headline stays the BASE rate regardless of plan.
          monthlyRate: monthlyRate,
          nightlyRate: Math.round(avgNightly * 100) / 100
        };
      })(),
      // Utilities are billed separately on stays of ~6 months or longer.
      utilitiesSeparate: months >= 5.95
    };
  }

  if (typeof window !== 'undefined') {
    window.BroadlineRates = {
      fetchRates: fetchRates,
      ratesFor: ratesFor,
      directRates: directRates,
      quote: quote,
      coverage: coverage,
      rateOn: rateOn,
      parseDate: parseDate,
      toISO: toISO,
      TAX_EXEMPT_NIGHTS: TAX_EXEMPT_NIGHTS,
      GAP_LIMIT_DAYS: GAP_LIMIT_DAYS,
      DIRECT_UPLIFT: DIRECT_UPLIFT
    };
  }
})();
