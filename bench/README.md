# Benchmarks

Each file in `cases/` holds sample documents for one persona. Every document lists the problems
planted in it (the answer key) by rule id and line number. Clean documents list none.

`npm run bench` runs the rules engine over every document and reports, per rule pack:

- **Caught on the tuning set:** planted problems FairPromo found on the right line.
- **Flags not in the answer key:** findings that are not in the answer key.
- **Clean tuning docs with a must-fix flag:** clean documents that still got a high-severity finding.

It reports counts, not rates. The rules were tuned on these documents, so a rate would read as
accuracy on new copy, which this set cannot measure.

Two honest caveats. The answer keys were written by the same maintainer who wrote the rules, so the
numbers are likely better than an independent test would show. And a finding that names the right
rule on the right line counts as a catch even if a human would word the fix differently. Independent
test documents are very welcome.

All companies in the samples are invented, with made-up names checked against web searches, so no real firm is shown making these claims.
