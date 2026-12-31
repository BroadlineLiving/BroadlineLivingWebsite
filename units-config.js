/* ============================================================
   BROADLINE LIVING — UNIT CONFIG
   ============================================================
   NO WEEKLY EDIT NEEDED ANY MORE. Rates used to live here as
   `baseRent` and had to be hand-updated every week. They don't:
   the Revenue Engine publishes final nightly rates to Supabase
   (`published_rates`) and the site reads them live. Publishing
   from the engine updates this website and Rentals United at the
   same time, from the same numbers.

   NEVER put baseRent, markup, floors or any pricing config in
   this file. It is served to every visitor. Anything here is
   public and would expose what Broadline pays and earns.

   Only units synced through Rentals United belong here. The
   long-lease units (136 William St, 30 Morningside Drive) are
   intentionally excluded — no live calendar, no instant quote.

   FIELDS
     name / unitLabel      building and original label for staff inquiries
     publicId              verified Broadline U-number for public display
     ruPropertyId          Rentals United PropertyID. Only used as the key
                           for looking up published rates.
     icalId                Id of the home's Andora "Export-only" calendar link
                           (master sheet, Units tab). Availability comes from
                           here. Never use Andora's two-way sync link: it omits
                           imported stays and carries guests' first names.
                           Turning a link off and on in Andora makes a new id.
     rooms                 bedrooms + 1 (the living room counts;
                           a studio is 1). Drives the $2/room/night
                           portion of NYC occupancy tax.
     inquiryOnly           Optional. true = never show a calendar on the unit
                           page; show "Inquiry only" and an inquiry form
                           instead. Use for homes that are let through us
                           rather than booked online. The page also falls
                           back to this on its own when a home is fully
                           booked, has no published rates, or its calendar
                           feed is down.
     directLet             Optional. Set for a home that is NOT on Rentals
                           United and so has no live calendar and no published
                           rates — see the DIRECT LETS note below. Mutually
                           exclusive with ruPropertyId.
     applicationPropertyId Property id in the rental-application app.
                           Guests are sent to
                           <APP>/?property=<applicationPropertyId>.
                           null = not wired up yet; the unit shows
                           "Inquire" instead of an apply button.

   DIRECT LETS (no Rentals United)
   A `directLet` block is the one place a rate may appear in this file, and
   only ever the FINAL GUEST-FACING NIGHTLY. That number is on the page
   anyway; it reveals nothing. What must never appear here is how it was
   built — the owner's figure, the split, the margin. Those stay out of the
   browser exactly as they do for every other home.

   Fields:
     nightly            final guest-facing nightly, before any LOS discount
     minNights          minimum stay
     availableFrom      ISO date; everything before it is blocked out
     coverThroughMonths how far past availableFrom we will quote (default 24)
     noOccupancyTax     true for homes outside New York City, where the NYC
                        hotel room occupancy tax simply does not apply
     gapRate            fraction of the nightly charged for each empty night
                        between the home opening and the move-in. Overrides
                        the site's usual two-tier 50%/85% split with one flat
                        rate, because a home we are trialling for an owner is
                        not carrying the same cost of an empty night as one we
                        hold a lease on. Omit to use the site default.
     bookWindowDays     how far past the opening date a guest may still apply
                        instantly. Omit to use the site default (5).
     blocked            [{start,end}] ISO ranges to block by hand. THERE IS NO
                        LIVE CALENDAR for these homes — if one gets booked,
                        add the range here or the site will keep selling it.

   Any home with a live calendar can also carry a top-level
   `blocked: [{start,end}]` (start = check-in, end = checkout day, which stays
   free). It is merged on top of the feed, for dates the feed doesn't show.
   ============================================================ */

/* Rental application app. The apply link is a PUBLIC route — no token, no
   invite needed — so nothing privileged is embedded here. Do NOT ever put the
   app's ADMIN_PASSWORD in this repo: it can read every applicant's SSN and
   financial documents. Invite-based links stay a staff-side action. */
const APPLICATION_APP_URL = 'https://rental-application-app-production.up.railway.app';

const BROADLINE_UNITS = {
  "thompson-b": {
    name: "59 Thompson Street",
    unitLabel: "Unit B",
    publicId: "U-19",
    ruPropertyId: "5204221",
    icalId: "uXnZaVuzWhJYmZc7cghxYx",
    rooms: 1,                    // studio
    applicationPropertyId: "01fc418d-ce98-460e-94d3-5f45458dd15f"
  },
  "waterside-30-22f": {
    name: "30 Waterside Plaza",
    unitLabel: "Unit 22F",
    publicId: "U-16",
    ruPropertyId: "5011089",
    icalId: "0PoMa1H5EijJisrnsmnBuB",
    rooms: 4,                    // 3BR
    // CANONICAL 22F record (6 applications, created 2026-08-03). A second,
    // older 22F record exists — 265c8807-5c41-45fe-9a68-4d041910c89a, with 5
    // applications — and is a known duplicate awaiting cleanup. Do not point
    // the site at that one or applicants land in the wrong pile.
    applicationPropertyId: "e2054e94-6bdb-4f1d-9f58-de53a1693758"
  },
  "waterside-10-31f": {
    name: "10 Waterside Plaza",
    unitLabel: "Unit 31F",
    publicId: "U-17",
    ruPropertyId: "5426310",
    icalId: "7iShVTRPtAL4wzXoXTF31L",
    rooms: 4,                    // 3BR
    applicationPropertyId: "e8143060-e2f7-4756-841a-529ad3174d0b"
  },
  "waterside-10-20b": {
    name: "10 Waterside Plaza",
    unitLabel: "Unit 20B",
    publicId: "U-49",
    ruPropertyId: "6965728",
    icalId: "DYo3usSVyCNx9bBuPO3Qxq",
    rooms: 3,                    // 2BR
    applicationPropertyId: null  // not created in the application app yet
  },
  "axel-24g": {
    name: "The Axel",
    unitLabel: "Unit 24G",
    publicId: "U-13",
    ruPropertyId: "5011093",
    icalId: "kCMnbHXJULRcQJWTPUWw6K",
    rooms: 2,                    // 1BR
    applicationPropertyId: "8f9234e0-2b9c-4df5-92d7-6dec88cb0500"
  },
  "axel-21b": {
    name: "The Axel",
    unitLabel: "Unit 21B",
    publicId: "U-14",
    ruPropertyId: "5011094",
    icalId: "yem3LE2SBfZrYdyqU3OdGl",
    rooms: 2,                    // 1BR
    applicationPropertyId: "b0f0c4e9-78f4-4802-9ba5-0c254f83e863"
  },
  "axel-27b": {
    name: "The Axel",
    unitLabel: "Unit 27B",
    publicId: "U-15",
    ruPropertyId: "5011097",
    icalId: "lgtgVIJUmnVbWFjOtKiy0o",
    rooms: 2,                    // 1BR
    applicationPropertyId: "495841cc-032e-4def-b257-1c1fb2cc3469"
  },
  "rivington-10": {
    name: "7 Rivington Street",
    unitLabel: "Unit 10",
    publicId: "U-18",
    ruPropertyId: "5011099",
    icalId: "6iTINZazmPAR4ywM2R9KeV",
    rooms: 3,                    // 2BR
    // The app's record has no unitInfo set ("7 rivington", unit blank). Fine
    // for routing — the id is what matters — but worth Jack filling in so
    // applications are identifiable if a second Rivington unit is ever added.
    applicationPropertyId: "cf9ddf91-a116-458b-b8e1-fdec541986d2"
  },
  "aurora-2301": {
    name: "The Aurora",
    unitLabel: "Unit 2301",
    publicId: "U-20",
    ruPropertyId: "5400606",
    icalId: "5vfdd5DS0U7bZqFtKwKpgy",
    rooms: 1,                    // studio
    applicationPropertyId: "53be119f-ef6c-49a7-8f60-84d297c23693"
  },
  "sheridan-10a": {
    name: "The Shenandoah",
    unitLabel: "Unit 10A",
    publicId: "U-22",
    ruPropertyId: "5777690",
    icalId: "wF8ZwQsrJbJgZlmT62MUlA",
    rooms: 2,                    // 1BR
    applicationPropertyId: "cdf4538f-645b-411e-ae13-19bbf73603e6"
  },
  "sheridan-9e": {
    name: "The Shenandoah",
    unitLabel: "Unit 9E",
    publicId: "U-34",
    ruPropertyId: "6533993",
    icalId: "NmZmMO4hzB6Yfl9e4GpKZI",
    rooms: 1,                    // studio
    applicationPropertyId: "22238ba0-d18f-4d68-8f25-376bb97506de",
    // Booked in the Bookings Log but open in the feed; end = checkout day
    blocked: [{ start: "2026-12-31", end: "2027-01-01" }]
  },
  "east-77th-2c": {
    name: "324 East 77th Street",
    unitLabel: "Unit 2C",
    publicId: "U-35",
    ruPropertyId: "6613993",
    icalId: "4KHVGy0vPyAKACrBqrtTqT",
    rooms: 2,                    // 1BR
    /* Not yet created in the rental-application app; Apply falls back to the
       inquiry form until it is. */
    applicationPropertyId: null
  },
  "battery-117": {
    name: "Riverwatch",
    unitLabel: "Unit 117",
    publicId: "U-36",
    ruPropertyId: "6632867",
    icalId: "DTfXy8hpotp2Dylce1cm3P",
    rooms: 1,                    // alcove studio
    applicationPropertyId: "046ac80b-cb07-403a-bad8-40b033ed1e4d"
  },
  "monterey-php": {
    name: "The Monterey",
    unitLabel: "Unit PHP",
    publicId: "U-50",
    ruPropertyId: "6972681",
    icalId: "ZCn1P6bLuyMQpIzRMPLOaE",
    rooms: 2,                    // 1BR (junior one-bedroom)
    applicationPropertyId: null  // not created in the application app yet
  },
  "monterey-28m": {
    name: "The Monterey",
    unitLabel: "Unit 28M",
    publicId: "U-52",
    ruPropertyId: "6973902",
    icalId: "dw2qtmmVQo5LMtRlI18LQO",
    rooms: 2,                    // 1BR
    applicationPropertyId: null  // not created in the application app yet
  },
  "knox-4b": {
    name: "The Knox",
    unitLabel: "Unit 4B",
    publicId: "U-51",
    ruPropertyId: "6973738",
    icalId: "PSF9UQMmc3ayKSQTspWwVF",
    rooms: 2,                    // 1BR
    applicationPropertyId: null // not created in the application app yet
  },
  "knox-6b": {
    name: "The Knox",
    unitLabel: "Unit 6B",
    publicId: "U-38",
    ruPropertyId: "6715561",
    icalId: "YDEQtz8VID9A78nXEmvpnu",
    rooms: 2,                    // 1BR
    applicationPropertyId: "563756a6-e3ce-4364-a5cf-4fc1d2add9d6"
  },
  "knox-7b": {
    name: "The Knox",
    unitLabel: "Unit 7B",
    publicId: "U-39",
    ruPropertyId: "6740065",
    icalId: "G6YcROKFdTCfKfKRiqJwv5",
    rooms: 2,                    // 1BR
    applicationPropertyId: "5216451d-513b-4b7d-96c8-92dec4b91b86"
  },
  "pacific-504": {
    name: "Pacific House",
    unitLabel: "Unit 504",
    publicId: "U-37",
    ruPropertyId: "6667272",
    icalId: "TAAWwA7Q3uXSRWTaYJofS7",
    rooms: 2,                    // 1BR
    applicationPropertyId: "43bcbc65-9349-42cc-bdf7-c3597fd38a1c"
  },
  "sheridan-10f": {
    name: "The Shenandoah",
    unitLabel: "Unit 10F",
    publicId: "U-33",
    ruPropertyId: "6494950",
    icalId: "2JaXe9OZdPtJKI76jYAFQa",
    rooms: 3,                    // 2BR
    applicationPropertyId: "5b93324f-1276-4bf2-8e40-c0214602525f"
  },
  "atlas-34h": {
    name: "Atlas New York",
    unitLabel: "Unit 34H",
    publicId: "U-23",
    ruPropertyId: "5957043",
    icalId: "JGa1S5w4dJGWAj8mesiT73",
    rooms: 3,                    // flex 2BR — living room + 2 bedrooms
    applicationPropertyId: "ec4cab02-87b3-4627-99b7-66c1dc63e44e"
  },
  "atlas-39h": {
    name: "Atlas New York",
    unitLabel: "Unit 39H",
    publicId: "U-24",
    ruPropertyId: "5957163",
    icalId: "aFYJ35lYewlHzQXfAlTKW9",
    rooms: 3,                    // flex 2BR — living room + 2 bedrooms
    applicationPropertyId: "7b2dbc85-c78f-4f43-9ae6-20cb437c80cf"
  },
  "atlas-12e": {
    name: "Atlas New York",
    unitLabel: "Unit 12E",
    publicId: "U-30",
    ruPropertyId: "6442281",
    icalId: "jCu31jjbqsvQwFgbRUVNiO",
    rooms: 2,                   // 1BR
    applicationPropertyId: "c52539ae-3d56-4209-a82c-54f2c7fd9f96"
  },
  "atlas-12b": {
    name: "Atlas New York",
    unitLabel: "Unit 12B",
    publicId: "U-31",
    ruPropertyId: "6442498",
    icalId: "9qRRXtSECqPmiXVxHG1XaA",
    rooms: 3,                   // 2BR
    applicationPropertyId: "077b0ea4-a827-4307-916a-7f4cb2b156c3"
  },
  "atlas-34b": {
    name: "Atlas New York",
    unitLabel: "Unit 34B",
    publicId: "U-32",
    ruPropertyId: "6442620",
    icalId: "FgmOiha7vkU2n81Cpgu8eP",
    rooms: 3,                   // 2BR
    applicationPropertyId: "681301fd-d7a0-49c3-ba99-edd03f16eff3"
  },
  "mott-4": {
    name: "223 Mott Street",
    unitLabel: "Unit 4",
    publicId: "U-25",
    ruPropertyId: "6066885",
    icalId: "4k4FOSOv0CEhZbBfwyXqcS",
    rooms: 2,                    // 1BR
    applicationPropertyId: "5c6021c0-80db-4e8d-b6a2-f2fd8901dcd9"
  },
  "mott-7": {
    name: "223 Mott Street",
    unitLabel: "Unit 7",
    publicId: "U-40",
    ruPropertyId: "6780697",
    icalId: "FxozvMHyXQKLBV3JuDd0FP",
    rooms: 2,                    // 1BR
    applicationPropertyId: "21f1df93-08b3-4ebc-a285-2a184277cc0f"
  },
  "park-row-8e": {
    name: "15 Park Row",
    unitLabel: "Unit 8E",
    publicId: "U-26",
    ruPropertyId: "6198979",
    icalId: "GcebQJOxd0A3ocG1lJCIom",
    rooms: 2,                    // 1BR
    applicationPropertyId: "65339e39-9ba6-4add-a3c4-ba369bfaa1fa"
  },
  "park-row-17g": {
    name: "15 Park Row",
    unitLabel: "Unit 17G",
    publicId: "U-27",
    ruPropertyId: "6240263",
    icalId: "oo390yN6oSsRyuXmPKExJX",
    rooms: 1,                    // studio
    applicationPropertyId: "4c3e9377-42ad-482c-8ace-c5a6ff5933cc"
  },
  "park-row-17f": {
    name: "15 Park Row",
    unitLabel: "Unit 17F",
    publicId: "U-28",
    ruPropertyId: "6278876",
    icalId: "0SG3Qc80WMbEORX6moMfzW",
    rooms: 2,                    // 1BR
    applicationPropertyId: "aeb0385f-589c-4085-b328-bec433564e13"
  },
  "park-row-5c": {
    name: "15 Park Row",
    unitLabel: "Unit 5C",
    publicId: "U-41",
    ruPropertyId: "6834092",
    icalId: "yfE0GjZlC1VhsZ5dauvTjf",
    rooms: 2,                    // 1BR
    applicationPropertyId: "cb69ad10-ca92-4671-bde5-6c8f941b8db0"
  },
  "park-row-6a": {
    name: "15 Park Row",
    unitLabel: "Unit 6A",
    publicId: "U-53",
    ruPropertyId: null,          // not on Rentals United
    inquiryOnly: true,           // no published rates or calendar feed yet
    rooms: 2,                    // 1BR
    applicationPropertyId: null  // not created in the application app yet
  },
  "park-row-14g": {
    name: "15 Park Row",
    unitLabel: "Unit 14G",
    publicId: "U-42",
    ruPropertyId: "6834227",
    icalId: "Sr6vbCuoNCIzsXMgr0ed4e",
    rooms: 1,                    // studio
    applicationPropertyId: "54eaa5e3-de58-429c-9206-6134202a1cbc"
  },
  "park-ave-7o": {
    name: "Monterey at Park",
    unitLabel: "Unit 7O",
    publicId: "U-43",
    ruPropertyId: "6876305",
    icalId: "K32DxoSik7TJcxBaVjZ1Bj",
    rooms: 1,                    // studio
    applicationPropertyId: "e0698c2c-b4f9-4a8e-b4bd-d90bd9cab5bd"
  },
  "park-ave-11j": {
    name: "Monterey at Park",
    unitLabel: "Unit 11J",
    publicId: "U-44",
    ruPropertyId: "6877864",
    icalId: "HoEb4eOf2RQsbNkYpqSpOJ",
    rooms: 1,                    // studio
    applicationPropertyId: "bfa8b33d-d05a-4bdc-8d72-e668d9986339"
  },
  "park-ave-10a": {
    name: "Monterey at Park",
    unitLabel: "Unit 10A",
    publicId: "U-45",
    ruPropertyId: "6922364",
    icalId: "ry5jERrPOx0pGYEfzG4Clp",
    rooms: 1,                    // studio
    applicationPropertyId: "8c8b4115-4a52-4beb-9556-f11b5289c739"
  },
  "tribeca-1622": {
    name: "Tribeca House",
    unitLabel: "Unit 1622",
    publicId: "U-47",
    ruPropertyId: "6950063",
    icalId: "HmNL95FpJgZEXfZAxGPB7T",
    rooms: 1,                    // studio
    applicationPropertyId: "3f1a6364-9646-466e-a82b-551d050d249a"
  },
  "spring-6": {
    name: "51 Spring Street",
    unitLabel: "Unit 6",
    publicId: "U-46",
    ruPropertyId: "6951277",
    icalId: "zHYCgdzV68NMxznj6W4QGV",
    rooms: 2,                    // 1BR
    applicationPropertyId: "2a48a86c-6188-499f-9924-602af4557136"
  },
  "hollingsworth-518": {
    name: "Hollingsworth",
    unitLabel: "Unit 518",
    publicId: "U-48",
    ruPropertyId: "6954975",
    icalId: "Wwo3MlIwiUXxGpQLLeyVWC",
    rooms: 2,                    // 1BR
    applicationPropertyId: "024815d2-f81b-4932-a4d7-c69292b8239a"
  },
  "lawrence-2404": {
    name: "Lawrence Tower",
    unitLabel: "Unit 2404",
    publicId: "U-29",
    ruPropertyId: "6339688",
    icalId: "JOCDF9gDS4UsNo4QqwqRnK",
    rooms: 2,                    // 1BR
    applicationPropertyId: "f40489be-53d8-4714-b2d4-7d112ab2e21b"
  },
  "lawrence-2401": {
    name: "Lawrence Tower",
    unitLabel: "Unit 2401",
    publicId: "U-21",
    ruPropertyId: "5676646",
    icalId: "a4YlwL7xMCMqq5DWaYF2wu",
    rooms: 2,                    // 1BR
    applicationPropertyId: "45b02598-f048-40ba-a62c-24411f0d9dc7"
  }
};

/* Back-compat: booking.js historically read `ruApartmentId`. Keep both names
   pointing at the same value so nothing silently reads undefined. */
Object.keys(BROADLINE_UNITS).forEach(function (k) {
  BROADLINE_UNITS[k].ruApartmentId = BROADLINE_UNITS[k].ruPropertyId;
});

if (typeof window !== 'undefined') {
  window.BROADLINE_UNITS = BROADLINE_UNITS;
  window.APPLICATION_APP_URL = APPLICATION_APP_URL;
}
