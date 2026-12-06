"""Builds the SQL that puts the UFC video game fighters into the fighter rosters community (supabase/seed-ufc-rosters.sql).
Source: data/ufc-games.json (every fighter of the UFC games, with the games they are in).
Photos: put one picture per fighter in images/mma/ named <slug>.png (.jpg, .jpeg or .webp also work). The list of slugs is written to data/ufc-photo-names.txt.
Run `python make-ufc-seed.py` again after adding photos: every fighter with a picture gets its path in the roster.
Records are not in the data: every fighter starts at 0-0-0 and the person who starts a universe fills them in."""
import json, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)
GAMES = json.load(open('data/ufc-games.json', encoding='utf-8'))
CLASSES = [("Flyweight", "125 lb", "man"), ("Bantamweight", "135 lb", "man"), ("Featherweight", "145 lb", "man"), ("Lightweight", "155 lb", "man"),
           ("Welterweight", "170 lb", "man"), ("Middleweight", "185 lb", "man"), ("Light Heavyweight", "205 lb", "man"), ("Heavyweight", "265 lb", "man"),
           ("Women's Strawweight", "115 lb", "woman"), ("Women's Flyweight", "125 lb", "woman"), ("Women's Bantamweight", "135 lb", "woman"), ("Women's Featherweight", "145 lb", "woman")]
# a roster holds at most 300 fighters, so the games are shared in three rosters
PARTS = [
    ("UFC games 1/3: Women, Fly to Feather", ["Flyweight", "Bantamweight", "Featherweight", "Women's Strawweight", "Women's Flyweight", "Women's Bantamweight", "Women's Featherweight"]),
    ("UFC games 2/3: Light to Middleweight", ["Lightweight", "Welterweight", "Middleweight"]),
    ("UFC games 3/3: Light Heavy and Heavy", ["Light Heavyweight", "Heavyweight"]),
]
DESC = "Fighters of the UFC video games (UFC Undisputed and EA Sports UFC 1 to 6). Skill follows how many games they are in. Records are not included: fill them in when you start your universe."

def slug(n): return re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')
def photo(n):
    for e in ('png', 'jpg', 'jpeg', 'webp'):
        p = 'images/mma/%s.%s' % (slug(n), e)
        if os.path.exists(p): return p
    return ''
def skill(f):
    g = f['games']; s = 55 + 3 * min(len(g), 8) + (8 if 'e6' in g else 0)
    return max(55, min(95, s))

names = []
sql = ["-- UFC video game fighters for the fighter rosters community (MMA / Boxing tracker), made by make-ufc-seed.py from data/ufc-games.json.",
       "-- Run supabase/fighters.sql first and push images/mma/ to the site. Replace PASTE-OWNER-ID below (3 times) with the user id of the account that should own the rosters",
       "-- (Supabase > Authentication > Users > the user UID, it must have a profile). Run it once: running it again adds second copies.",
       "-- The database allows one share a minute and 5 a day per account, so select and run ONE insert at a time, with a minute between them (the second one fails if it runs in the same minute as the first).",
       ""]
total = photos = 0
for title, cls in PARTS:
    classes = [dict(name=n, weight=w, sex=s) for n, w, s in CLASSES if n in cls]
    idx = {c['name']: i for i, c in enumerate(classes)}
    fighters = []
    for f in sorted(GAMES['fighters'], key=lambda x: (idx.get(x['cls'], 99), -skill(x), x['name'])):
        if f['cls'] not in idx: continue
        p = photo(f['name']); photos += bool(p)
        fighters.append(dict(name=f['name'], cls=idx[f['cls']], skill=skill(f), w=0, l=0, d=0, img=p))
        names.append('%s\t%s' % (slug(f['name']), f['name']))
    assert 2 <= len(fighters) <= 300 and len(title) <= 40, (title, len(fighters))
    total += len(fighters)
    prev = [f['img'] for f in fighters if f['img']][:5]
    data = json.dumps(dict(classes=classes, fighters=fighters), ensure_ascii=False, separators=(',', ':'))
    sql += ["-- %s: %d fighters" % (title, len(fighters)),
            "insert into public.fighter_rosters (owner, name, description, data, preview)",
            "values ('PASTE-OWNER-ID'::uuid, '%s', '%s', $json$%s$json$::jsonb, '%s'::jsonb);" % (title.replace("'", "''"), DESC.replace("'", "''"), data, json.dumps(prev)), ""]
open('supabase/seed-ufc-rosters.sql', 'w', encoding='utf-8', newline='\n').write('\n'.join(sql))
open('data/ufc-photo-names.txt', 'w', encoding='utf-8', newline='\n').write('# file name (without the extension) <tab> fighter. Put the picture in images/mma/\n' + '\n'.join(names) + '\n')
print('fighters', total, 'with a photo', photos)
