import re, json, glob, html, subprocess, sys
from urllib.parse import quote
B = "https://broadlineliving.com/"
root = sys.argv[1]
import os; os.chdir(root)
def g(p, s, d=None):
    m = re.search(p, s, re.S); return m.group(1).strip() if m else d
out = []
for f in sorted(glob.glob("*.html")):
    s = open(f).read()
    if 'class="ladr"' not in s: continue
    bld = html.unescape(g(r'<h1>([^<]*)', s))
    unit = html.unescape(g(r'class="unit">([^<]*)', s))
    unitno = unit.split('·')[0].strip()
    if not re.fullmatch(r'U-[1-9][0-9]*', unitno):
        raise ValueError(f'{f} needs a verified Broadline U-number')
    hood = html.unescape(g(r'class="hood">([^<]*)', s))
    meta = re.sub(r'<[^>]+>', ' ', g(r'class="meta">(.*?)</div>', s)).split()
    meta = " ".join(meta)
    addr = html.unescape(g(r'class="ladr">([^<]*)', s))
    desc = html.unescape(g(r'name="description" content="([^"]*)"', s))
    photos = re.findall(r"'([^']+\.(?:jpe?g|png|webp)(?:\?[^']*)?)'", g(r'const photos = \[(.*?)\];', s, ''), re.I)
    photos = [p for p in photos if 'floorplan' not in p.lower()]
    mb = re.search(r'(\d+) Beds?', meta); studio = 'Studio' in meta
    mba = re.search(r'([\d.]+) Baths?', meta)
    beds = 0 if studio else int(mb.group(1))
    bedtxt = "Studio" if studio else f"{beds} Bedroom"
    title = f"Furnished {bedtxt} in {hood} | {bld} {unitno} | Broadline Living"
    st, cty, rest = [x.strip() for x in addr.split(',', 2)]
    state, zipc = rest.split()
    imgs = [B + quote(p, safe='/?=&') for p in photos]
    url = B + f
    ld = [{
      "@context": "https://schema.org", "@type": "Apartment",
      "name": f"{bld}, {unitno}", "description": desc, "url": url,
      "image": imgs,
      "numberOfRooms": max(beds, 1), "numberOfBedrooms": beds,
      "numberOfBathroomsTotal": float(mba.group(1)) if mba else 1,
      "address": {"@type": "PostalAddress", "streetAddress": st,
                  "addressLocality": cty, "addressRegion": state, "postalCode": zipc, "addressCountry": "US"},
      "containedInPlace": {"@type": "Residence", "name": bld, "address": {"@type": "PostalAddress",
                  "streetAddress": st, "addressLocality": cty, "addressRegion": state, "postalCode": zipc, "addressCountry": "US"}},
      "provider": {"@type": "Organization", "name": "Broadline Living", "url": B}
    }, {
      "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": B},
        {"@type": "ListItem", "position": 2, "name": "Availability", "item": B + "availability.html"},
        {"@type": "ListItem", "position": 3, "name": f"{bld}, {unitno}", "item": url}]}]
    block = "".join(f'<script type="application/ld+json">\n{json.dumps(x, indent=2, ensure_ascii=False)}\n</script>\n' for x in ld)
    t = html.escape(title, quote=True)
    s = re.sub(r'<title>[^<]*</title>', f'<title>{t}</title>', s, 1)
    s = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1)+t, s, 1)
    s = re.sub(r'(<meta name="twitter:title" content=")[^"]*', lambda m: m.group(1)+t, s, 1)
    if imgs:
        s = re.sub(r'(<meta property="og:image" content=")[^"]*', lambda m: m.group(1)+imgs[0], s, 1)
        s = re.sub(r'(<meta name="twitter:image" content=")[^"]*', lambda m: m.group(1)+imgs[0], s, 1)
    s = re.sub(r'<script type="application/ld\+json">.*?</script>\n', '', s, flags=re.S)
    anchor = '<link rel="stylesheet" href="living.css' if 'href="living.css' in s else '</head>'
    s = s.replace(anchor, block + anchor, 1)
    open(f, 'w').write(s)
    out.append((f, title, len(imgs)))
for o in out: print(*o, sep=" | ")
