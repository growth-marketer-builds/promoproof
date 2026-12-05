# Contributing

Thank you for helping. The most useful contributions are new rules with solid sources, and test
documents written by someone other than the maintainer.

## Adding or changing a rule

1. Find the rule in the regulator's own text: a handbook, statute, regulation or published guidance.
   Secondary summaries are not enough.
2. Add it to the right file in `packs/`. Every rule needs an `id`, `title`, `check`, `severity`,
   `explanation`, `fix` and a `source` with `citation`, `url`, `checked` (the date you read it, as
   YYYY-MM-DD) and `basis` (the words from the source the rule rests on).
3. Add a test in `tests/` that shows it firing on bad copy and staying quiet on good copy, including a
   warning that uses the same words ("returns are not guaranteed").
4. Run `npm test`, `npm run lint` and `npm run bench`. The build refuses a rule with no source.

If a rule cannot be traced to an official source, it does not ship.

## Adding test documents

Add a case to a file in `bench/cases/` with the settings, the text and the answer key: every planted
problem by rule id and line number. Use made-up company names, and check each one has no match on Companies House or a web search. Clean documents with
nothing planted are just as useful, because they measure false alarms.

## House style

Plain, warm and specific. No em dashes, no hype words, and never call copy "compliant": FairPromo
says "no issues found by FairPromo". `npm run lint` checks this.

## Before you push

Run `npm run scan`. It blocks keys, tokens, personal emails and phone numbers. Never put real names,
contact details or anyone's private information in a rule, a test or a sample.

## Licence of contributions

FairPromo is released under the PolyForm Shield License 1.0.0. By contributing, you agree that your
contribution is licensed under the Apache License 2.0, so the maintainer can move the whole project to
an open source licence later without asking each contributor again.
