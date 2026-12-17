# One-off converter (architecture §6.8): draft Alpine Technical Manual PDF -> reference-pending/*.md.
#   pip install pdfminer.six ; python3 scripts/atm-draft-to-md.py <manual.pdf> reference-pending/<name>.md
# pdfminer keeps unmapped ligature glyphs as (cid:N); this PDF's are ft/tf/ti/tt/tti (pdftotext drops them silently).
# A new draft may map different cids: the assert below stops the run rather than ingest split words.
import re, sys, json
from pdfminer.high_level import extract_text
src, out = sys.argv[1], sys.argv[2]
t = extract_text(src)
for a, b in [('(cid:332)','ft'),('(cid:414)','tf'),('(cid:415)','ti'),('(cid:425)','tt'),('(cid:427)','tti'),
             ('ﬁ','fi'),('ﬂ','fl'),('ﬀ','ff'),('ﬃ','ffi'),('ﬄ','ffl'),('\u00a0',' '),('\uf0b7','-'),('\uf0a7','-'),('\uf0d8','-'),('\uf0fc','-'),('•','-')]:
    t = t.replace(a, b)
assert '(cid:' not in t, set(re.findall(r'\(cid:\d+\)', t))
pages = t.split('\f')
CHAPTERS = [  # (first page, last page, id, title, include)
    (1, 13, '0', 'Front matter', False),
    (14, 17, '1a', 'Technical Foundation › Balance and Movement', True),
    (18, 21, '1b', 'Technical Foundation › The Skills Concept – The Skills', True),
    (22, 31, '1c', 'Technical Foundation › The Skills Concept – Alpine Fundamentals', True),
    (32, 43, '2a', 'Skier Zones › Beginner Zone', True),
    (44, 52, '2b', 'Skier Zones › Intermediate Zone', True),
    (53, 66, '2c', 'Skier Zones › Advanced Zone', True),
    (67, 88, '3a', 'The Science of Skiing › Biomechanics of Skiing', True),
    (89, 103, '3b', 'The Science of Skiing › Mechanics of Skiing', True),
    (104, 112, '4a', 'Application of Technique › Teaching Technical Content', False),
    (113, 118, '4b', 'Application of Technique › Skiing Analysis', True),
    (119, 122, '5a', 'Ski Equipment › Boots and Skis', True),
    (123, 125, '5b', 'Ski Equipment › Bindings, Poles, and Helmets', True),
]
EDITORIAL = re.compile(r'\[(?:[^\[\]]*\b(?:photo|picture|link|show|add|use|replace|video|visual|graph|color|make sure|to be written|need|sidebar|template|filmed|handle|insert|figure|image|graphic)\b[^\[\]]*)\]', re.I)
HEAD = re.compile(r"[A-Z0-9][A-Z0-9 ,&/\-–’'()?:.]{3,}")
def clean_page(p):
    p = re.sub(r'©\s*PSIA-AASI.*$', '', p.rstrip(), flags=re.S)   # footer: © PSIA-AASI  N  SECTION
    p = EDITORIAL.sub('', p)
    p = re.sub(r'\[[^\[\]]*\]', '', p)   # every remaining [note] is editorial too (one carried a phone number)
    p = re.sub(r'^\s*Figure:.*?(?=\n\s*\n|\Z)', '', p, flags=re.S | re.M)   # figure captions describe missing art
    return p
md = ['# PSIA Alpine Technical Manual — DRAFT (MASTER, 2026-10-31)', '',
      'Unpublished working draft (placeholders and editorial notes stripped). Ingested PENDING: nothing here is',
      'retrievable until Chris approves it (architecture §6.8). Front matter and Teaching Technical Content excluded.', '']
stats = []
for first, last, cid, title, inc in CHAPTERS:
    if not inc: continue
    sec, buf, sec_page = None, [], first
    def flush():
        body = re.sub(r'\n{3,}', '\n\n', '\n'.join(buf)).strip()
        if sec and len(body) > 60 and not sec.endswith('Certification'):   # link lists only
            md.extend([f'## {cid} {title} › {sec} (p. {sec_page})', '', body, ''])
            stats.append((cid, sec, sec_page, len(body.split())))
    for pn in range(first, last + 1):
        if pn - 1 >= len(pages): break
        lines = clean_page(pages[pn - 1]).splitlines()
        skip_outline = False
        for raw in lines:
            l = raw.strip()
            if l == 'Content Outline': skip_outline = True; continue
            is_head = bool(HEAD.fullmatch(l)) and len(l.split()) <= 10 and not l.isdigit()
            if skip_outline:
                # the outline is short bullet lines; it ends at the first heading or the first prose line
                if is_head or len(l) > 70: skip_outline = False
                else: continue
            if is_head:
                if sec is None or l != sec:
                    if sec is None and buf: pass
                    flush(); buf = []; sec = l.title() if l.isupper() else l; sec_page = pn
                continue
            if sec is None: sec = title.split(' › ')[-1]; sec_page = pn
            buf.append(raw.rstrip())
    flush()
open(out, 'w').write('\n'.join(md) + '\n')
json.dump(stats, sys.stdout); print()
print(len(stats), 'sections', sum(s[3] for s in stats), 'words', file=sys.stderr)
