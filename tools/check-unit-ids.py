"""Check public IDs across listing pages, maps, and the booking widget. No network calls."""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
def require(condition, reason):
    if not condition:
        raise SystemExit(reason)

def labels(rows, source):
    result = {}
    for key, value in rows:
        require(key not in result, f'{source}: duplicate listing {key}')
        require(re.fullmatch(r'U-[1-9][0-9]*', value), f'{source}: check ID for {key}')
        result[key] = value
    return result

def compare(actual, expected, source):
    wrong = sorted(k for k in actual.keys() | expected.keys() if actual.get(k) != expected.get(k))
    require(not wrong, f'{source}: check public IDs for {wrong}')

pages, widgets = {}, {}
for path in root.glob('*.html'):
    s = path.read_text()
    if 'class="ladr"' not in s:
        continue
    m = re.search(r'class="unit">(U-[1-9][0-9]*)(?: (?:&middot;|·) [^<]+)?<',s)
    require(m, f'{path}: missing public ID')
    uid = m[1]
    require(uid not in pages.values(), f'{path}: duplicate {uid}')
    pages[path.stem] = uid
    if 'id="booking-widget"' in s:
        require(f'data-unit-key="{path.stem}"' in s, f'{path}: booking key mismatch')
        widgets[path.stem] = uid
    require(uid in re.search('<title>(.*?)</title>',s)[1], f'{path}: update title')
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        item = json.loads(block)
        if item.get('@type') == 'Apartment':
            require(uid in item['name'] and uid not in item['address']['streetAddress'], f'{path}: check schema')
require(pages, 'No listing pages found')
config = (root/'units-config.js').read_text()
pairs = []
for key, fields in re.findall(r'^  "([a-z0-9-]+)": \{(.*?)^  \}',config,re.M|re.S):
    match = re.search(r'publicId:\s*"(.*?)"',fields)
    require(match, f'{key}: missing publicId')
    pairs.append((key,match[1]))
compare(labels(pairs,'units-config.js'), widgets, 'booking widgets')
for name in ['index.html','availability.html']:
    s = (root/name).read_text()
    cards = re.findall(r'<a class="(?:pcard-a|pcard)" href="([^"]+)\.html"[^\n]*?class="unit">([^ <]+)', s)
    pins = re.findall(r"\{unit:'([^ ']+)[^']*', meta:'[^']*', url:'([^']+)\.html'",s)
    compare(labels(cards,name), pages, name+' cards')
    compare(labels([(key,val) for val,key in pins],name),pages,name+' map')
    for body in re.findall(r'<script>(.*?)</script>',s,re.S):
        digest = base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
        require(f"'sha256-{digest}'" in s, f'{name}: refresh the changed inline script hash')
for p in root.glob('furnished-*.html'):
    s = p.read_text()
    cards = re.findall(r'<a class="lp-card" href="([^"]+)\.html"[^\n]*?class="unit">([^ <]+)', s)
    require(len(cards)==s.count('class="lp-card"')>0, f'{p}: check card labels')
    for key, uid in cards:
        require(pages.get(key)==uid, f'{p}: check {key}')
print(f'Checked {len(pages)} unique public IDs and {len(widgets)} booking widgets.')
