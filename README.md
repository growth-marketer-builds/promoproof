# FairPromo

[![Tests](https://github.com/growth-marketer-builds/fairpromo/actions/workflows/ci.yml/badge.svg)](https://github.com/growth-marketer-builds/fairpromo/actions/workflows/ci.yml) [![Licence: PolyForm Shield 1.0.0](https://img.shields.io/badge/licence-PolyForm%20Shield%201.0.0-1f3a8a)](LICENSE)

See what compliance would likely flag in your financial marketing copy, before you send it.

**Contents:** [The problem](#the-problem) · [How it spreads](#how-it-spreads) · [Try it](#try-it) · [Who it is for](#who-it-is-for) · [Made to be easy](#made-to-be-easy) · [What it checks](#what-it-checks) · [How it works](#how-it-works) · [Up to five readers push back](#up-to-five-readers-push-back) · [Sign-off record](#sign-off-record) · [Regression sets](#regression-sets) · [Command line](#command-line) · [In a GitHub workflow](#in-a-github-workflow) · [Privacy](#privacy) · [Disclaimer](#disclaimer) · [Licence](#licence) · [Roadmap](#roadmap) · [More about the project](#more-about-the-project) · [Built with Claude Code](#built-with-claude-code)

**In 30 seconds, with a made-up UK app email:**

1. **The copy.** "The new Growth Pot from Moorvane is here, with guaranteed returns of 7% a year."
2. **FairPromo.** Must fix: "guaranteed" describes an investment, a return is promised, and there is no capital at risk warning. Each flag links to the FCA rule it comes from.
3. **The fix.** Add the warning in one click, or take a rewrite such as "The new Growth Pot from Moorvane is here, built for long-term growth." Each rewrite is checked by the rules before you see it. The three examples show sample rewrites with no key; rewrites for your own copy use your own AI key.

Before sign-off, up to five readers (your compliance reviewer, the regulator, a first-time customer, your head of marketing and a consumer journalist) push on what is left. Every point quotes your copy or a rule, and the page labels which points came from the checks and which from the optional AI.

**[Try the live demo](https://growth-marketer-builds.github.io/fairpromo/)**. No sign-up, and nothing you paste leaves your browser unless you turn on the optional AI second read.

![The FairPromo front page cycling through a LinkedIn post, a newsletter, a video script, a blog for funds and banks, a token press release and a bank web page, each marked up with numbered problems, including dashed lines where a warning is missing. Beside it, the list of rules it checks lights up the ones each example was checked against](docs/images/showcase.gif)

**Rules it checks:** FCA (UK) · FCA consumer credit (UK) · SEC and FINRA (US) · Regulation Z (US loans) · MiCA (EU) · ASIC (Australia) · MAS
(Singapore) · SFC (Hong Kong) · CIRO and CSA (Canada) · CMA (Saudi Arabia) · VARA, DFSA and FSRA
(UAE) · AI claims (every market). [See every rule and its source](#what-it-checks).

- **Every rule traced to the regulator's text, not yet reviewed by a compliance professional:** 288 rules across the UK, the US, the EU, Canada, Singapore, Hong Kong, Australia, the UAE and Saudi Arabia, plus AI claims in every market. Each flag links to the official text and the date it was checked, and the page says plainly what it could not check.
- **Fixes, not just flags:** add a missing warning or swap in the right wording with one click, copy one numbered list of every change for the writer, export a Word file with tracked changes for legal, and keep a record of who signed off.
- **Regression-tested in every market, not a blind score:** 256 ads, posts, emails and scripts, a set for every market, originally written by AI reviewers who had not seen the rules, with 462 problems planted in them. The rules were then built and tuned against these sets, so the sets now run on every change as regression tests, alongside 76 clean ads that must stay free of must-fix and should-fix flags. They show the rules still catch what they were tuned to catch. They do not measure accuracy on copy nobody has seen. [How it was tested](docs/results.md).

It never says copy is "compliant". It says "no issues found by FairPromo", because the final call is
always a human's. When it has no rules for the market and product you chose, such as UK savings or US
payments, it says "Not fully checked" instead, before and after the check. It is free to use at work
under the [PolyForm Shield licence](LICENSE), which only rules out selling a competing product.

**What this is, and what it isn't.** A fast first pass that catches the common reasons copy gets
struck, before it reaches your compliance team. It is not a full compliance review and it will miss
things. For credit it checks UK loans, cards, car finance, buy now pay later and short-term loans, and US
loan ads. For loans secured on a home it only checks that the copy says so. It does not yet check the
other mortgage rules, US credit card ads or US state lending laws, and the page says so when copy
looks like one of those. If it misses something it should catch, or flags something it shouldn't, please
[say so in Discussions](https://github.com/growth-marketer-builds/fairpromo/discussions) with the wording.

## The problem

- The UK Financial Conduct Authority (FCA) says 19,766 financial promotions were amended or
  withdrawn in 2024 after it stepped in, a 97.5% increase on 2023.
  ([FCA press release, February 2025](https://www.fca.org.uk/news/press-releases/fca-steps-action-against-misleading-financial-adverts))
- In vendor research by Saifr, which sells compliance software, more than half of the US financial
  marketing and compliance leaders asked said a single piece of content takes their team four to
  five days to get approved.
  ([FinTech Global, June 2026](https://fintech.global/2026/06/25/why-compliance-teams-are-losing-the-content-race/))

Most of what gets bounced is the same handful of issues: a promise that sounds like a guarantee, a
missing risk warning, a past return with no warning beside it. Writers can fix those themselves if
they see them first, which leaves compliance free for the hard calls.

## How it spreads

1. **Who starts:** one marketer, on their own, because it is free, private and needs no sign-up or IT approval.
2. **How it spreads:** they send compliance the Word file with tracked changes and sources, and
   compliance asks the rest of the team to run copy through it first.
3. **The number that matters:** rounds of review per piece, counted from the team's own approval
   record: the sign-off record FairPromo keeps, or the approval tool the team already uses. The first
   target is one round fewer on average across a team's first ten pieces, against the same team's ten
   before. More in [next steps](docs/next-steps.md).

## Try it

It takes about two minutes, on a phone or a laptop. There is **nothing to install and no account**.

1. **Open the [live demo](https://growth-marketer-builds.github.io/fairpromo/).** Paste your copy, or
   pick one of the examples to see a finished check first.
2. **Answer a few quick questions:** what it is (an email, a social post, a web page), who will read it,
   and **which countries** it will run in.
3. **Press Check my copy.** Each problem is marked in your text, worst first, with why it matters and a
   link to the rule. Most have a **one-click fix**. When you are done, press **Download edits for Word**
   to send your compliance team a file with tracked changes.

Everything runs in your browser. **Nothing you paste or upload leaves the page**, unless you choose the optional AI second read with your own key. Your copy is kept in that browser tab until you clear it or close the tab, and **Clear my copy** takes it out straight away.

To run it on your own machine:

```sh
npm ci
npm run demo
```

Then open http://localhost:4173.

## Who it is for

Marketing, content, social and PR teams who want fewer rounds with compliance, at:

- hedge funds, asset managers and wealth managers
- banks, brokers and trading apps
- crypto exchanges, token issuers and stablecoin firms
- payments firms and fintechs
- the PR, content and social agencies that write for them

And the compliance and legal reviewers who want issues pre-flagged with citations and a clean record of
who approved what.

## Made to be easy

The demo is four steps: your copy, a few quick questions, fix what was found, sign-off. Each screen asks for
one thing. Problems are listed in the order to fix them, one open at a time with the fix first and the rule one click away, marked in the copy with a shape as well as a
colour (Must fix, Should fix, Check). A missing warning shows as a dashed line in the copy, at the spot where it belongs. Most can be fixed with one click: "Add it for me" puts in
the missing warning and "Swap it in for me" replaces the wording. Every fix is re-checked as you go,
with a progress count. A "Larger text" button gives bigger text and more space between lines, letters and words.
The page uses Lexend, a typeface designed and tested to make reading easier, with plain zeros and wide, open letters, and Newsreader for headlines.
Each problem leads with what to do in everyday words, then the exact words flagged; the formal rule and its source sit one click away.
It works with a keyboard, has labels and live updates for screen readers, and is checked with axe on desktop and phone, on the paper page and the optional dark page. It has not yet been tested by screen reader users.

![FairPromo on a crypto LinkedIn post: four things to fix, each marked in the copy, with what is wrong, how to fix it and the exact text to add](docs/images/demo-findings.png)

## What it checks

It reads any marketing copy you can paste: social and influencer posts, emails and newsletters, text
and app messages, ads, web pages, blog posts, press releases, video and podcast scripts, webinar and
event invites, decks and factsheets, and FAQs. You tell FairPromo what it is, the audience (retail,
professional or institutional), where it will run, where it must not reach and the channels. It runs
the rule packs for those places.

![The front page switching between a video script and a web page, each marked up, then picking an example press release, seeing three things to fix, and adding each one with a click until it reads All 3 fixed, ready for review](docs/images/demo.gif)

| Pack | Covers | Rules | Status |
| --- | --- | --- | --- |
| [`uk-fca`](packs/uk-fca.yaml) | FCA Handbook COBS 4 (fair, clear and not misleading; comparisons; tax; deposit protection claims; access to money; past and future performance; cryptoassets and other high-risk investments, including the 24-hour cooling-off period and incentives), COBS 22.6 (no crypto derivatives for retail) and FCA guidance FG24/1 on social media and influencers | 37 | Ready |
| [`uk-fca-credit`](packs/uk-fca-credit.yaml) | FCA Handbook CONC 3 for consumer credit: credit "regardless of status" (guaranteed, pre-approved, no credit checks), the representative example and representative APR, writing the APR as "%APR", the high-cost short-term credit warning, lower monthly repayments, buy now pay later risks, promotional rates, the security a loan needs, claims of FCA approval, "no fees" and "free" claims that don't hold, worry-free and debt-free promises, comparisons with other lenders, saying a loan is secured on a home, and a monthly cost or rate shown far from its representative example | 19 | Ready |
| [`us-credit`](packs/us-credit.yaml) | Regulation Z (12 CFR 1026.24) for loan ads: trigger terms such as a monthly payment, number of payments or down payment that need the full terms, rates stated as an "annual percentage rate", only terms actually offered, approval for everyone and "no fees" claims that don't hold. Not credit cards, mortgages or state laws | 6 | Ready |
| [`us-sec`](packs/us-sec.yaml) | SEC Marketing Rule (17 CFR 275.206(4)-1) and Investment Advisers Act section 208(a): guarantees and no-risk claims, benefits with no risks, one-, five- and ten-year performance, gross and hypothetical performance, cherry-picked picks, best accounts shown alone, track records from a previous firm, testimonials and endorsements, ratings without their date and source, and claims of SEC or government approval, and market calls stated as what will happen | 14 | Ready |
| [`us-finra`](packs/us-finra.yaml) | FINRA Rule 2210: promissory and exaggerated claims, predictions, tax-free claims, comparisons, testimonials, past picks that made money, fund performance without the expense ratio and sales charge, the BrokerCheck link, references to FINRA and the member firm's name | 12 | Ready |
| [`eu-mica`](packs/eu-mica.yaml) | EU Markets in Crypto-Assets Regulation (MiCA) and ESMA's statement on regulated and unregulated services: misleading gains, risk warnings, the set "not reviewed or approved" statement and where it sits, white paper and contact details, marketing before the white paper, claims of regulator approval, the licence used as a selling point, deposit guarantee claims, interest on stablecoins, redemption statements for e-money and asset-referenced tokens, privacy coins, influencer posts, urgency, referral rewards and "no fees" claims | 28 | Ready |
| [`ca-ciro`](packs/ca-ciro.yaml) | Canada: CIRO dealer rules (promises, no-risk claims, unlabelled forecasts, picked figures), National Instrument 81-102 for mutual funds (the set warnings, standard performance periods, ratings, comparisons, no-load and no-fee claims, deposit insurance and guarantee claims) and CSA staff notices on crypto trading platforms (claims of approval, calling a platform an exchange, bonuses and deadlines, the stablecoin statement, paid posts) | 32 | Ready |
| [`sg-mas`](packs/sg-mas.yaml) | Singapore: MAS rules on crypto marketing (no public ads or creator campaigns, risk played down, incentives, margin trading, crypto ATMs) and the advertising rules for capital markets products (the "not reviewed by MAS" statement, approval claims, guarantees, certain returns, rankings, principal at maturity, capital protected names, past performance, trading signals, free reports, risks left to a link, creator disclosures, deadlines and scarcity) | 21 | Ready |
| [`hk-sfc`](packs/hk-sfc.yaml) | Hong Kong: SFC Advertising Guidelines for funds (cannot-lose and guarantee wording, forecasts, yield and past performance warnings, awards, short periods, simulated returns, currency, deposit comparisons, the risk warning, SFC authorisation is not a recommendation) and its rules for virtual asset trading platforms (ads for a specific coin, approval claims, margin trading for retail clients, security claims, risk warnings, gifts for trading, past gains and price calls), and referral rewards for both | 23 | Ready |
| [`au-asic`](packs/au-asic.yaml) | Australia: ASIC Regulatory Guide 234 and Information Sheet 269 on finfluencers: "free", "guaranteed" and "safe", approval claims, "suits everyone", open-ended promises, "only one fee", returns before fees, past performance and forecasts, short periods, terms left to a link, "up to" headlines, comparisons, ratings, awards and testimonials, comparison rates and introductory rates on loans, credit claims, and creator posts | 23 | Ready |
| [`uae`](packs/uae.yaml) | UAE: VARA marketing regulations and guidance for virtual assets (safety and guarantee claims, denied risks, urgency, calls to buy, buying on credit, "easy" investing, past gains, the risk disclaimer and where it sits, privacy coins, airdrops, paid posts and their labels, incentives, marketing to under-18s, licence claims) and the DFSA and FSRA rules on financial promotions (firm status, professional-only material, past performance and forecasts) | 28 | Ready |
| [`saudi-cma`](packs/saudi-cma.yaml) | Saudi Arabia: CMA Capital Market Institutions Regulations, Investment Funds Regulations and Real Estate Investment Funds Regulations: the licence statement, forecasts and expected returns, guarantees and no-risk claims, past performance with its source, standard periods and benchmark, returns before fees, testimonials, the warnings for falling values, gearing, income, currency, illiquid and real estate investments, zakat and tax benefits, and paid promotions | 25 | Ready |
| [`ai-and-advertising-claims`](packs/ai-and-advertising-claims.yaml) | AI and advertising claims, runs for every market: AI forecasts, first or only AI claims, AI money promises, exaggerated capability, and AI claims that need proof. It also holds general checks for savings, payments and credit copy in markets with no FairPromo rules for those products: sure gains, approval for everyone, credit sold as free, credit amounts and monthly or flat rates without the yearly cost, "free" and "no limits" payment claims, deposit insurance claimed for a wallet or coins, savings rates without their basis, comparisons with every bank, and deadlines or scarcity. For markets with no local rule it also checks investments sold as safe, protected or paying a set return, past returns sold as a promise, a regulator or central bank said to approve the firm, and savings said to be guaranteed in full. Each general check stands aside when a market rule flags the same thing. It cites US and UK rules (SEC Marketing Rule, FTC Act and CAP Code) as examples of how regulators treat these claims, not as the law in every market | 20 | Ready |

Every rule names its source, links to it and records the date it was checked against the official
text. A rule that cannot be traced to a source does not build: `npm run build:packs` refuses it.
Every rule was read against the regulator's own text between 2 and 4 December 2026. A weekly rule watch that flags changes is on the
[next steps](docs/next-steps.md) list.

Findings are grouped into named checks so they can be compared line for line with paid tools:
promissory or exaggerated language, performance claims, comparisons and rankings, testimonials and
endorsements, tax-free or guaranteed income claims, missing disclosures or risk warnings, incentives,
audience and distribution legends, forward-looking statements, AI claims, and prominence.

Each document also gets a readability score (Flesch reading ease) with its longest sentences listed,
as a guide for the FCA Consumer Duty expectation that people can understand what they are sent. It is
a guide, not a rule.

## How it works

![How FairPromo works: 1, your copy goes in as pasted text or a Word, PDF, Markdown, text or HTML file. 2, three questions set the type of copy, audience, countries and channels. 3, only the rules for those countries run. 4, each finding shows the rule, its source, why it matters and how to fix it. From there you download edits for Word with tracked changes, or take it through sign-off by marketing, compliance and legal to a sign-off record as a PDF or spreadsheet.](docs/images/how-it-works.svg)

The rules engine is plain pattern matching against YAML rule packs. It is fast, free, works offline
and gives the same answer every time, which is what a reviewer needs to trust it.

Pattern rules can miss new wording, so there is an **optional AI second read**. It is off unless you
run it, and it uses your own key for Anthropic (Claude), OpenAI or Google (Gemini). The AI reads the
copy for meaning and may only point at rules FairPromo already has, quoting words that are really in
the copy. Anything else it says is dropped. Its findings are marked "AI read" and tell you to check
them, because an AI can be wrong. Your copy goes from your browser to that company and nowhere else,
and your key is not saved.

Each problem also gets **Suggest rewrites**. With no key, the rules offer the writer's own words with
the promise taken out ("guaranteed returns" loses "guaranteed", "you will make" becomes "you could
make"), where they can. With a key in, the AI writes a few ways to say the same thing in the brand's
voice. None of them is trusted on its own word:

1. Each option goes back through every rule. It is offered only when nothing is flagged in the new
   words and no rule fires anywhere that was quiet before, so a rewrite cannot quietly drop a risk
   warning the copy needed.
2. An option that brings in a number the copy does not have is held back, so the AI cannot make up a
   rate, a date or a figure.
3. When a fix needs a fact only you know, such as a time period or a source, the option has a
   placeholder like [period]. You fill it in, and it is checked again before it is saved.
4. Each option shows what changed word by word and how many of your numbers and main words it kept,
   so you can see whether the punch survived. The options that were held back are listed with the
   reason.

## Up to five readers push back

Before sign-off, up to five readers push on the copy: your compliance reviewer, the regulator, a first-time
customer, your head of marketing and a consumer journalist. With no key, their points are built from
the findings, so each one is tied to a flagged line, a missing warning, a long sentence or a number a
rewrite took out. With your own key an AI writes the points and you can answer back, and the same
check runs on every line it writes:

- **Checked** points match something on the page, and **Go to the fix** opens that problem.
- **Opinion** points quote your copy but no rule covers them, so they are one reader's view.
- **Dropped** points quote words or numbers your copy does not have, and are listed with the reason.

## Sign-off record

Three stages: marketing, then compliance, then legal. Each decision records the reviewer, role,
decision, time, comments, the audience and distribution settings, the findings at the time, and
optional first and last dates of use. Each entry stores a SHA-256 fingerprint of the exact text
reviewed and of the entry before it, so an edit after approval shows up straight away. The exported
PDF prints the fingerprint of the approved text, so anyone can check a copy against it later.

![An exported sign-off record PDF with marketing, compliance and legal approvals across one day, each with its fingerprint, then what FairPromo flagged and how each one was resolved, then the approved text](docs/images/approval-log.png)

Limits, plainly: the record lives in the browser it was made in, and each reviewer's name is typed
in, not a verified login. It is a working record of who approved what, not a secure audit trail.
Anyone who can edit the browser's storage could rebuild it, so keep the exported PDF with your files.

## Regression sets

Rules engine only, 4 December 2026. These are regression sets the rules were built and tuned
against, not a blind measure of accuracy. Each market has a set of about 20 ads originally written by a
reviewer who had not seen the rules, the way marketers really write: paraphrase, slang, numbers in
words and lines that look risky but are fine. Every gap a set found was then fixed, so the scores
below are what the tuned rules get on the copy they were tuned on.

| Market | Documents in the tuning set | Planted in the tuning set | Caught on the tuning set | Clean tuning ads with a must-fix or should-fix flag |
| --- | --- | --- | --- | --- |
| UK investments and crypto | 20 | 35 | 35 | 0 of 5 |
| UK and US credit, four sets | 76 | 140 | 140 | 0 of 23 |
| US investments and crypto | 20 | 37 | 37 | 0 of 6 |
| EU crypto | 20 | 37 | 37 | 0 of 6 |
| UAE | 20 | 36 | 36 | 0 of 6 |
| Singapore | 20 | 35 | 35 | 0 of 6 |
| Hong Kong | 20 | 36 | 36 | 0 of 6 |
| Australia | 20 | 36 | 36 | 0 of 6 |
| Canada | 20 | 35 | 35 | 0 of 6 |
| Saudi Arabia | 20 | 35 | 35 | 0 of 6 |

Every gap was fixed at its root with new tests, and the sets now run on every change so nothing is
lost later. Because the rules were tuned on them, they are not blind: only a set written after the
rules are frozen, and never used to change them, would measure accuracy on new wording. A second
regression set of 106 documents, 57 written for the [personas](docs/personas.md) and 49 clean lines
that look risky but are fine, runs with `npm run bench`. [docs/results.md](docs/results.md)
has both, and what each set taught the rules.

## Command line

```sh
npm ci && npm run build
node dist/cli.js check examples/crypto-app-retail.txt --country GB
node dist/cli.js check examples/crypto-app-retail.txt --country GB --type social-post --format docx
node dist/cli.js packs
```

It exits with code 1 when it finds anything at `--fail-on` level or above (high by default), so it
can run in a pipeline. Formats: `text`, `json`, `docx` and `github`. For US copy the command line
always adds a low-level reminder to check the FINRA member firm's name is prominent, because a
text match cannot judge prominence. The demo shows it only when you say you are a broker-dealer.

Add `--ai anthropic`, `--ai openai` or `--ai google` for the optional AI second read. It reads your key
from `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `GEMINI_API_KEY`.

## In a GitHub workflow

Teams that keep copy in a repository can check it on every pull request. Each finding shows as an
annotation on the exact line, with the rule and its source.

```yaml
- uses: actions/checkout@v4
- uses: growth-marketer-builds/fairpromo@v0.2.0
  with:
    files: copy/launch-email.md copy/landing.md
    type: email
    country: GB
```

## Privacy

The demo and the command line run entirely on your machine. There is no server, no account, no
analytics and no tracking. The page's content security policy stops it loading anything from
anywhere else, and lets it connect only to the three AI companies, only when you run the optional
AI second read. The sign-off record is kept in your browser's local storage until you delete it.

## Disclaimer

FairPromo is a pre-check, not legal advice. It can miss issues and can flag lines that are fine. A
qualified compliance or legal professional must review and approve every communication before it is
published. "No issues found by FairPromo" does not mean a communication is compliant. The software is
provided as is, without warranty, under the PolyForm Shield License 1.0.0.

## Licence

Source-available under the [PolyForm Shield License 1.0.0](LICENSE). You can use, change and share it
for free, including at work, for anything except building a product that competes with FairPromo.

Required Notice: Copyright (c) 2026 growth-marketer-builds (https://github.com/growth-marketer-builds)

## Roadmap

1. **Local review of the newer packs** by a compliance professional in each market, with the
   findings published here.
2. **More markets and products:** mortgages and US credit card ads, Canadian investment dealer rules, onshore UAE rules, Saudi crypto rules and Japan.
3. **More formats:** app store listings and event slides.
4. **Re-review only what changed,** so compliance sees just the lines edited since they last looked.
5. **Weekly rule watch** that flags when a regulator changes a rule or guidance note.

**Who would pay, and what it replaces.** A paid version would be for compliance and marketing teams at
banks, brokers, fintechs and crypto firms that review more copy than they have people for. It
replaces the first read of every draft, the one that marks the same promises and missing warnings
each time, not the sign-off. The free version stays free.

The full list, and what was cut, is in [next steps](docs/next-steps.md).

## More about the project

FairPromo was called PromoProof until December 2026. It was renamed so it is not confused with an unrelated product of that name. Links to the old repository redirect here, but the old demo page address no longer works, so use the demo link above.

- [Design decisions](docs/design-decisions.md): why it works the way it does
- [Personas](docs/personas.md): who it is for and what they need
- [Results](docs/results.md): how it was tested, the results today, and what each test set changed
- [Next steps](docs/next-steps.md): what is planned and what was cut
- [Contributing](CONTRIBUTING.md): how to add a rule or a test document

## Built with Claude Code

FairPromo was built with [Claude Code](https://claude.com/claude-code). The maintainer chose the
problem, the people it is for, the scope and the bar every rule source has to meet, and reviewed each
change. Claude Code wrote most of the code and first drafts. The commits show the work as it happened.

The first version was built from 2 to 4 December 2026, and fixes from later reviews have gone in since. Every rule's source was opened on the
regulator's own site and its wording checked against the rule. Repeated reviews by AI agents
playing compliance officers, marketers and first-time users found gaps that were then fixed,
as written up in [the results](docs/results.md). No qualified compliance professional has reviewed the
rules yet. That review is the next step, and its findings will be published here.
