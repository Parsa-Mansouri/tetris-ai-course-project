# FAKE fixtures (development only)

Everything in this folder is **FAKE**. The numbers are made up by `generate.mjs`
so the website can be built before the real results exist.

- Never copy these numbers into the README or the report.
- `npm run fixtures` copies them into `public/data/`.
- The real pipeline (`scripts/make_report_assets.py`) overwrites `public/data/`.
- Fake data is marked: `summary.json -> generated_at` starts with `FAKE`,
  and the page shows a red "FAKE DATA" bar when it sees that.

Regenerate: `node fixtures/generate.mjs`
