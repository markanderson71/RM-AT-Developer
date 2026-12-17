# reference-pending/

Unpublished PSIA drafts waiting for a reviewer (architecture §6.8). **Nothing in this folder except this README is
committed — the repository is public and the drafts are not.** Put the converted markdown here on the machine that
runs `npm run ingest:manual`; it is read from here and nowhere else (bootstrap never looks in this folder).

Produce it from the PDF:

    pip install pdfminer.six
    python3 scripts/atm-draft-to-md.py <manual.pdf> reference-pending/alpine-technical-manual-draft-2026-10-31.md
