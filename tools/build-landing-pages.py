import re, glob, html, json, os, sys
os.chdir(sys.argv[1])
B="https://broadlineliving.com/"
def g(p,s,d=None):
    m=re.search(p,s,re.S); return m.group(1).strip() if m else d
av=open("availability.html").read()
cardimg=dict(re.findall(r'href="([a-z0-9-]+\.html)"><div class="img" data-bg="([^"]+)"',av))
units=[]
for f in sorted(glob.glob("*.html")):
    s=open(f).read()
    if 'class="ladr"' not in s: continue
    meta=" ".join(re.sub(r'<[^>]+>',' ',g(r'class="meta">(.*?)</div>',s)).split()).replace(" Fully Furnished","")
    hood=html.unescape(g(r'class="hood">([^<]*)',s))
    mb=re.search(r'(\d+) Beds?',meta); beds=0 if 'Studio' in meta else int(mb.group(1))
    photos=re.findall(r"'([^']+\.(?:jpe?g|png|webp)(?:\?[^']*)?)'",g(r'const photos = \[(.*?)\];',s,''),re.I)
    if not re.match(r'U-[1-9][0-9]*(?:$|\s+·)',html.unescape(g(r'class="unit">([^<]*)',s,''))):
        raise ValueError(f'{f} needs a verified Broadline U-number')
    units.append(dict(f=f,bld=html.unescape(g(r'<h1>([^<]*)',s)),unit=html.unescape(g(r'class="unit">([^<]*)',s)),
        hood=hood,area=hood.split(",")[0].strip(),boro="Brooklyn" if "Brooklyn" in hood else "Manhattan",
        meta=meta,beds=beds,img=cardimg.get(f,photos[0])))
def slug(x): return re.sub(r'[^a-z0-9]+','-',x.lower()).strip('-')
pages=[]
from collections import Counter
for area,n in sorted(Counter(u["area"] for u in units).items()):
    if n<2: continue
    us=[u for u in units if u["area"]==area]
    place=us[0]["hood"] if "," in us[0]["hood"] else area
    pages.append(dict(slug=f"furnished-apartments-{slug(area)}.html",h1=f"Furnished Apartments in {area}",
      label=area,group="hood",place=place,units=us))
for boro in ["Manhattan","Brooklyn"]:
    us=[u for u in units if u["boro"]==boro]
    pages.append(dict(slug=f"furnished-apartments-{slug(boro)}.html",h1=f"Furnished Apartments in {boro}",label=boro,group="boro",place=f"{boro}, New York City",units=us))
for key,lab,fn in [("studios","Studios",lambda b:b==0),("1-bedroom","1 Bedroom",lambda b:b==1),("2-bedroom","2 Bedroom",lambda b:b==2),("3-bedroom","3+ Bedroom",lambda b:b>=3)]:
    us=[u for u in units if fn(u["beds"])]
    h1=f"Furnished Studios in NYC" if key=="studios" else f"Furnished {lab} Apartments in NYC"
    pages.append(dict(slug=f"furnished-{key}-nyc.html",h1=h1,label=h1.replace(" in NYC","").replace("Furnished ",""),group="type",place="New York City",units=us))
# Keep the listing layout and its security policy when regenerating category pages.
template=open("furnished-studios-nyc.html").read()
template=re.sub(r'<script type="application/ld\+json">.*?</script>\n', '', template, flags=re.S)
head_end=template.index("<section class=\"page-hero wrap\">")
foot_start=template.index("<footer>")
headpart=template[:head_end]; footpart=template[foot_start:]
headpart=headpart.replace(' class="active"','')
def nav_links(cur):
    out=[]
    for grp,title in [("hood","By neighborhood"),("boro","By borough"),("type","By size")]:
        ls=" ".join(f'<a href="{p["slug"]}"{" class=cur" if p["slug"]==cur else ""}>{html.escape(p["label"])}</a>' for p in pages if p["group"]==grp)
        out.append(f'<div class="lp-links"><h3>{title}</h3><div>{ls}</div></div>')
    return "\n".join(out)
CSS="""<style>
  .lp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin:10px 0 70px}
  .lp-card{background:var(--surface);border:1px solid var(--line);border-radius:4px;overflow:hidden;text-decoration:none;color:inherit;display:flex;flex-direction:column;transition:transform .25s,box-shadow .25s}
  .lp-card:hover{transform:translateY(-3px);box-shadow:0 14px 32px rgba(16,32,46,.10)}
  .lp-card img{width:100%;aspect-ratio:5/3;object-fit:cover;display:block;background:var(--bg-2)}
  .lp-card .body{padding:18px 20px 22px}
  .lp-card .name{font-family:var(--display);font-size:22px;font-weight:500;line-height:1.15}
  .lp-card .unit{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink-soft);margin-top:4px}
  .lp-card .hood{font-size:13px;color:var(--ink-soft);margin-top:8px}
  .lp-card .meta{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--cyan);margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
  .lp-cta{text-align:center;margin:-30px 0 60px}
  .lp-more{border-top:1px solid var(--line);padding:50px 0 80px;display:grid;grid-template-columns:repeat(3,1fr);gap:30px}
  .lp-links h3{font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:500;margin-bottom:14px}
  .lp-links div{display:flex;flex-wrap:wrap;gap:8px 16px}
  .lp-links a{font-size:14px;color:var(--ink-soft);text-decoration:none}
  .lp-links a:hover,.lp-links a.cur{color:var(--ink);text-decoration:underline}
  @media(max-width:860px){.lp-grid{grid-template-columns:1fr 1fr}.lp-more{grid-template-columns:1fr}}
  @media(max-width:560px){.lp-grid{grid-template-columns:1fr}}
</style>
"""
for p in pages:
    n=len(p["units"]); url=B+p["slug"]
    title=f'{p["h1"]} | Broadline Living'
    desc=f'Fully furnished, move-in-ready apartments in {p["place"]}. Flexible leases, premium finishes and personal service from Broadline Living.'
    h=headpart
    h=re.sub(r'<title>[^<]*</title>',f'<title>{html.escape(title)}</title>',h)
    for prop in ['name="description"','property="og:description"','name="twitter:description"']:
        h=re.sub(rf'(<meta {prop} content=")[^"]*',lambda m:m.group(1)+html.escape(desc),h)
    for prop in ['property="og:title"','name="twitter:title"']:
        h=re.sub(rf'(<meta {prop} content=")[^"]*',lambda m:m.group(1)+html.escape(title),h)
    h=re.sub(r'(<meta property="og:url" content=")[^"]*',lambda m:m.group(1)+url,h)
    h=re.sub(r'(<link rel="canonical" href=")[^"]*',lambda m:m.group(1)+url,h)
    for prop in ['property="og:image"','name="twitter:image"']:
        h=re.sub(rf'(<meta {prop} content=")[^"]*',lambda m:m.group(1)+B+p["units"][0]["img"],h)
    h=re.sub(r'<style>.*?</style>\n?','',h,flags=re.S)
    ld=[{"@context":"https://schema.org","@type":"ItemList","name":p["h1"],
         "itemListElement":[{"@type":"ListItem","position":i+1,"url":B+u["f"],"name":f'{u["bld"]}, {u["unit"]}'} for i,u in enumerate(p["units"])]},
        {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
         {"@type":"ListItem","position":1,"name":"Home","item":B},
         {"@type":"ListItem","position":2,"name":"Availability","item":B+"availability.html"},
         {"@type":"ListItem","position":3,"name":p["h1"],"item":url}]}]
    h=h.replace('<link rel="stylesheet" href="living.css',CSS+"".join(f'<script type="application/ld+json">\n{json.dumps(x,indent=2)}\n</script>\n' for x in ld)+'<link rel="stylesheet" href="living.css',1)
    cards="\n".join(f'''    <a class="lp-card" href="{u["f"]}"><img src="{u["img"]}" alt="Furnished {('studio' if u['beds']==0 else str(u['beds'])+' bedroom')} apartment at {html.escape(u["bld"])}, {html.escape(u["hood"])}" loading="lazy" width="600" height="360"><div class="body"><div class="name">{html.escape(u["bld"])}</div><div class="unit">{u["unit"]}</div><div class="hood">{html.escape(u["hood"])}</div><div class="meta">{u["meta"]}</div></div></a>''' for u in p["units"])
    body=f'''<section class="page-hero wrap">
  <p class="eyebrow">Furnished Rentals &middot; New York City</p>
  <h1>{html.escape(p["h1"])}</h1>
  <p>{html.escape(desc)}</p>
</section>
<div class="wrap">
  <div class="lp-grid">
{cards}
  </div>
  <div class="lp-cta"><a href="availability.html" class="btn btn-primary">Check Dates and Availability</a></div>
  <section class="lp-more">
{nav_links(p["slug"])}
  </section>
</div>
'''
    open(p["slug"],"w").write(h+body+footpart)
    print(p["slug"],n)
json.dump([dict(slug=p["slug"],label=p["label"],group=p["group"]) for p in pages],open(os.environ.get("OUT","/dev/null"),"w"))
