#!/usr/bin/env python3
"""Regenerates the endpoint tables in API.md and the table list in DATABASE.md from the source.
Run from the repo root: python3 scripts/gen-docs.py"""
import re

files = {'auth.ts': 'Account', 'catalog.ts': 'Catalog and discovery', 'social.ts': 'Social, profiles, safety',
         'rooms.ts': 'Rooms, invitations, chat, results', 'creator.ts': 'Creator studio', 'admin.ts': 'Administration'}
api = open('API.md').read()
head = api.split('## Account')[0]
out = [head.rstrip(), '']
for f, title in files.items():
    src = open(f'packages/server/src/routes/{f}').read()
    rows = re.findall(r"app\.(get|post|put|patch|delete)\(\s*(?:`|')([^`']+)(?:`|')", src)
    out += [f'## {title}', '', '| Method | Path |', '|---|---|']
    out += [f"| {m.upper()} | `{re.sub(r'\\$\\{[^}]+\\}', '{x}', p)}` |" for m, p in rows] + ['']
out.append('Also: `GET /api/health`, `GET /og/:slug.svg` (share art), and, when the web build is served, `GET /g/:slug` and `GET /join/:code` return the app shell with Open Graph and canonical tags.')
open('API.md', 'w').write('\n'.join(out) + '\n')

import glob
sql = '\n'.join(open(f).read() for f in sorted(glob.glob('packages/server/migrations/*.sql')))
tables = re.findall(r'CREATE TABLE (\w+) \(', sql)
db = open('DATABASE.md').read()
db = re.sub(r'## Tables \(\d+\)\n\n.*?\n\n', f"## Tables ({len(tables)})\n\n{', '.join(f'`{t}`' for t in tables)}\n\n", db, flags=re.S, count=1)
open('DATABASE.md', 'w').write(db)
print('docs regenerated:', len(tables), 'tables')
