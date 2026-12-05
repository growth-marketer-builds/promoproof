# Results

How FairPromo is tested, what the tests show today, and what they changed. Every number here comes
from the rules engine alone, with the optional AI second read turned off.

Every set on this page is a regression set: the rules were built and tuned against it. The scores
show that the rules still catch what they were tuned to catch, and still leave the clean lines alone.
They are not a blind measure of accuracy on copy nobody has seen.

## How it is tested

Two kinds of regression set run on every change.

1. **Market sets, one for every market.** Each set is about 20 ads, posts, emails and scripts originally
   written by an AI reviewer who had not seen the rules, in the way marketers really write: paraphrase, slang,
   numbers written in words, emojis, claims split across sentences, and lines that look risky but
   are fine. Each set has problems planted in it, with the exact words and the rule behind each, and
   about six clean ads that must not get a must-fix or should-fix flag. The sets are in
   [bench/reviewer-sets](../bench/reviewer-sets).
2. **The persona set.** 57 documents written for the personas in [personas.md](personas.md), with
   an answer key for every planted problem, and 54 clean lines that look risky but are fine
   (denials, disclaimers, defined terms such as the guaranteed minimum pension, and sourced awards),
   each in its own market. All are in [bench/cases](../bench/cases). `npm run bench` runs them.

Each market set was run once before the rules were changed for it. Every gap it found was fixed
with rules for the wording found and close variants of it, and each fix got its own tests with new
wording and a close line that must stay clean. A fix does not cover every way of saying the same
thing: the seventh review below shows how much fresh wording can still slip past. The sets then became permanent tests, so a later
change cannot lose what the rules catch today. Because the rules were tuned against them, these sets
are not blind. Only a set written after the rules are frozen, and never used to change them, would
measure accuracy on new wording.

## Current results, 5 December 2026

### Market sets: caught on the tuning set

| Market | Rules | Documents in the tuning set | Planted in the tuning set | Caught on the tuning set | Clean tuning ads with a must-fix or should-fix flag |
| --- | --- | --- | --- | --- | --- |
| UK investments and crypto (FCA) | 37 | 20 | 35 | 35 | 0 of 5 |
| UK and US credit, four sets | 19 UK, 6 US | 76 | 140 | 140 | 0 of 23 |
| US investments and crypto (SEC, FINRA) | 26 | 20 | 37 | 37 | 0 of 6 |
| EU crypto (MiCA) | 28 | 20 | 37 | 37 | 0 of 6 |
| UAE (VARA, DFSA, FSRA) | 28 | 20 | 36 | 36 | 0 of 6 |
| Singapore (MAS) | 21 | 20 | 35 | 35 | 0 of 6 |
| Hong Kong (SFC) | 23 | 20 | 36 | 36 | 0 of 6 |
| Australia (ASIC) | 23 | 20 | 36 | 36 | 0 of 6 |
| Canada (CIRO, CSA) | 32 | 20 | 35 | 35 | 0 of 6 |
| Saudi Arabia (CMA) | 25 | 20 | 35 | 35 | 0 of 6 |

Low "check" flags can still appear on clean ads. They are reminders, such as a reminder to confirm a
licence statement, not findings.

### Persona set and clean lines: caught on the tuning set

111 documents the rules were tuned on, `npm run bench`. A flag not in the answer key counts at any level.

| Pack | Planted in the tuning set | Caught on the tuning set | Findings on the tuning set | Flags not in the answer key | Clean tuning docs with a must-fix flag |
| --- | --- | --- | --- | --- | --- |
| ai-and-advertising-claims | 5 | 5 | 5 | 0 | 0 of 67 |
| au-asic | 6 | 6 | 6 | 0 | 0 of 11 |
| ca-ciro | 8 | 8 | 8 | 0 | 0 of 1 |
| eu-mica | 8 | 8 | 8 | 0 | 0 of 4 |
| hk-sfc | 5 | 5 | 5 | 0 | 0 of 1 |
| saudi-cma | 8 | 8 | 8 | 0 | 0 of 1 |
| sg-mas | 7 | 7 | 7 | 0 | 0 of 3 |
| uae | 8 | 8 | 8 | 0 | 0 of 1 |
| uk-fca | 53 | 53 | 53 | 0 | 0 of 26 |
| uk-fca-credit | 8 | 8 | 8 | 0 | 0 of 26 |
| us-credit | 4 | 4 | 4 | 0 | 0 of 19 |
| us-finra | 32 | 32 | 32 | 0 | 0 of 19 |
| us-sec | 13 | 13 | 13 | 0 | 0 of 19 |

These are counts, not rates, on purpose: the rules were tuned on these documents, so a percentage
would read as accuracy on new copy, which this set cannot show.

## What the market sets taught it

Writing rules from the rulebook catches the rulebook's own words. Real copy says the same thing a
dozen other ways. The market sets found these families, and each is now caught with tests:

1. **Promises in everyday words.** "No way to lose", "basically can't go wrong", "only picks
   winners", "your coins are protected from anything", "you can bank on more of the same".
2. **Numbers in words and slang.** "Two fifty" for a bitcoin price, "a hundred and twenty thousand"
   for a protection limit, ticker symbols and "stacking SOL" read as crypto.
3. **Claims split across sentences.** A forecast in one line and "you could profit" in the next, a
   guarantee after the figure ("5% APY, guaranteed"), a warning that sits only in a link.
4. **Approval in other words.** "Signed off by", "okayed by" and "blessed by" a regulator, not only
   "approved by".
5. **Past results presented as a guide.** Best trades and best accounts shown alone, results from a
   previous firm, hypothetical results without their assumptions.
6. **Required wording that is missing.** The set risk warnings in each market, the statements that
   a regulator has not reviewed the ad, and where they must sit.
7. **Fine copy that looked risky.** "Your rate is guaranteed for the full term" on a fixed-rate
   saver, "free investing course", "we expect to keep paying our partners", a correct deposit
   protection sentence. These pass, and tests keep them passing.
8. **Lines that deny a promise.** "Nobody can guarantee returns" and "there is no such thing as a
   risk-free investment" are the right thing to say, so every claim rule (promises, incentives,
   comparisons, approvals, "free") now reads the words before it and stays quiet on a denial, such as
   "we do not offer a welcome bonus" or "no sign-up bonus, no referral rewards", while "no safer
   place for your money" still flags. The few rules a denial cannot reverse, such as the crypto risk
   warning's own wording or "not an ad", are marked in their packs.
9. **Boasts in everyday words.** "Crushed the S&P", "up 23% since January", "5x on our last drop",
   "as secure as a GIC", "SEC registered, so you know we're legit", "even beginners can profit" and
   "refer a mate and you both get 20 quid". A final review wrote these across every market; each
   family now has its own tests.

## What reviewers changed

Five AI reviewers played real buyers: a social lead at a crypto exchange, a content marketer at an asset
manager, a compliance reviewer at a bank, a marketing director at a US fintech and a first-time
visitor with ADHD. Their main findings, all fixed:

1. **The wrong rules could run.** FairPromo now works out what the copy promotes (investments,
   crypto, savings, payments or credit), shows its guess on the questions page, and runs only the
   rules written for that.
2. **A silent pass.** Copy for a country with no rules, such as Japan, now says plainly what
   was not checked, and the command line exits with code 1.
3. **The Word file had to match the signed text.** It adds only what the writer added, and a test
   checks that accepting every tracked change gives exactly the text that was signed off.
4. **One list of changes.** Writers get one numbered list of every change to make, with the rule and
   its link, to paste into an email or ticket instead of a different set of amends from each reviewer.

A later round of five readers on 5 December 2026 (a recruiter, a head of growth, a revenue leader, an
engineer and a sceptic) tried to slip promises past the rules. What they found, all fixed and each
now a test in `tests/review-round4.test.ts`:

1. **A denial in one sentence hid a claim in the next.** "Our fund is 100% safe. Nothing is
   guaranteed." found nothing in the UK. A denial is now read only in its own sentence, while a
   qualifier such as "Other fees apply" still counts on the same line.
2. **Footnote marks and digits for letters hid a word.** "GUARANTEED*", "returns¹" and
   "gu4ranteed" are now read as the word, and the quote still points at what was written.
3. **Nine promise phrasings went through,** such as "your capital is not at risk", "profit is
   certain", "pays 8% whatever happens", "right 95% of the time" and "get rich quick" in the US.
4. **A promise about privacy was read as a product guarantee.** "We guarantee we will never sell
   your data" is no longer a must-fix.

A fifth round the same day pushed on the shared promise words. What it found, all fixed and each now a
test in `tests/review-round5.test.ts`:

1. **Plain promises with no flag in some markets,** such as "Double your money in 90 days" in
   Australia and Singapore, "locked in at 9% a year", "12% a year, every year, like clockwork",
   "Bitcoin is going to 500k by June", "pays you 8% on your USDC", "put in £1,000 and take out
   £1,500", "investors always come out ahead", a money-back promise if a fund falls, and "our AI picks
   stocks that go up. Every time." These now sit in the promise words every market shares.
2. **A hyphen or a look-alike letter hid a word.** "Guaran-teed" and "guaranteеd" with a Cyrillic
   "е" are now read as "guaranteed".
3. **A reminder hid a must-fix.** In the UAE, the low reminder to state the firm's status made the
   general promise check stand aside. A reminder that something is missing no longer counts.
4. **Three harmless lines got a must-fix:** "Risk-free trial: try the Moorvane budgeting app", "The
   safest way to learn about investing is to start by reading" and "a guaranteed minimum of ten years
   of experience". They are now clean lines in the persona set, with two more.

A sixth round the same day tried 47 fresh promise lines and 30 harmless ones in all nine markets. What
it found, all fixed and each now a test in `tests/review-round6.test.ts`:

1. **Promises in new words went through in some markets,** such as "We guarantee your investment will
   grow" in Australia, Singapore, Hong Kong and Canada, "Make 2,000 a week trading forex", "Our trading
   bot wins 100% of its trades", "You'll never see a loss", "cannot go down", "guaranteed by the fund",
   "Ethereum will hit 10,000", "Our investors made 40% last year. You will too." and "completely safe"
   in Germany. These now sit in the promise words every market shares, and the tests build them from
   templates (who, verb, thing and outcome), so those combinations are tested in every market.
2. **Three harmless lines got a must-fix:** "what 'risk-free' really means, and why nothing is", "our
   new office only goes one way: up, to the 14th floor", and "you will need photo ID to open an
   account" in Hong Kong.
3. **A missing warning was must fix on copy that sells nothing,** such as "Join our webinar to learn
   how bonds work", or that already warns in its own words, such as "the fund fell 8% last year and may
   fall again". These are now should fix: the market's exact wording is still asked for.

A seventh round the same day showed those fixes were narrower than the docs then said: many fresh
promise lines got no must-fix, so the docs no longer say a fix covers "the whole family" of wording.
What changed, each now a test in `tests/review-round7.test.ts`:

1. **Promises of a new life and a sure thing,** such as "replace your salary", "retire in three
   years", "quit your job and live off your crypto earnings", "become a crypto millionaire", "95% win
   rate, month after month", "always pays out, rain or shine", "can only grow", "none of the
   downside", "secured by the government", "outperform every index, every quarter" and a past return
   followed by a push ("22% last year. Imagine what it will do for you this year."), now sit in the
   promise words every market shares.
2. **The rules were then tried on three more sets written afterwards in other words** (75 promise
   lines and 44 harmless ones), each run before the rules were changed for it, and each found more
   wording that slipped past. Every miss was then fixed, so all three are tuning sets now and no rate
   is claimed from them. What they show is the honest limit: rules catch the wording they were written
   for and close variants, and new wording can still slip past. The optional AI second read is there
   for that.
3. **Four harmless lines got a must-fix:** "Guaranteed returns do not exist", "Is any investment ever
   risk-free? Our new blog says no.", "The fire door is guaranteed to hold for 30 minutes" in the UK,
   and, in the UAE, "a 4.8 star rating from 10,000 reviews" read as an age. A claim said not to exist
   or answered "no" is now read as a denial. Copy that names no product, has no money word at all and
   is about an everyday thing (a door, a lift, a shop) is no longer read by the promise and safety
   checks. A short line with no subject, such as "Your approval is guaranteed", still is.
4. **A missing warning on a course** ("Earn a badge when you finish all five lessons in our investing
   course") was must fix in the UK. Copy whose only product words sit inside a course, a webinar or a
   guide now gets it as should fix, since it sells the course, not an investment.

One line stays should fix outside the UK and the UAE: "Last chance: buy FNK tokens before midnight and
get a 20% bonus." Those two markets ban bonuses for buying crypto outright. Elsewhere the deadline and
the bonus are flagged as pressure to act, which a person should still review.

## Eighth review: more shared promise wording

The eighth reviewer wrote 50 fresh promise lines and 32 harmless ones and ran each in all nine markets.
Many promises still got no must-fix, and in most of those checks FairPromo said nothing at all. The
reviewer's point was that adding each round's reported phrases does not keep up with new wording. What
changed, each now a test in `tests/review-round8.test.ts`:

1. **Five kinds of promise wording, shared by every market.** A sum in and a bigger sum out ("hand us
   £10,000 and we will hand you back £20,000"); a rate by the day or week ("1% a day", "2% weekly
   payouts"); "will" with a price, a multiple or a date ("ten times higher by next year"); an absolute
   next to a gain or a loss ("never lost a penny", "certain to come out on top"); and a life outcome paid
   for by the product ("clear your mortgage in two years", "collect a paycheck every Friday"). They sit in
   one rule that runs in every market, whatever the product. This round called them "shapes", but the
   ninth review showed they are about 30 more phrase patterns, and fresh wording of the same five kinds
   still slipped past. The ninth review's changes below answer that.
2. **A second set in other words.** 45 promise lines and 30 harmless ones were then written in new
   wording and run before any change for them. Most of the promises were already caught by the shape
   rules; the rest were fixed, so this is a tuning set too and no rate is claimed from it.
3. **What the rules cannot read is not called clean.** When copy offers the reader a figure next to a
   word about gain and no rule matched it, FairPromo now says so as a should-fix ("A figure no rule
   read") and asks for a person or the AI second read, instead of "No issues found".
4. **The everyday test, the other way round.** Copy with no money word and no product is skipped by the
   promise and safety checks when its subject is not a money thing ("our gardener guarantees the roses
   will bloom by June"), read from the subject instead of a list of everyday nouns.
5. **A video, podcast or article about investing** is treated like a course: a missing warning is
   should fix, unless the copy also pushes the reader to buy or sign up.

## Ninth review: never called clean

The ninth reviewer wrote 48 fresh promise lines and 35 harmless ones and ran each in all nine markets.
Most promises in new words got no must-fix, and in 169 of those checks the summary still said "No issues
found". The reviewer's advice was to stop chasing each round's wording and widen what is handed to a
person instead. What changed, each now a test in `tests/review-round9.test.ts`:

1. **A line about money that no rule read is "Not fully read".** When a line talks about money, a gain or
   safety (a sum, a rate, savings, a fund, a token, "earn", "never", "safe", "impossible") and no rule
   matched it, the result says "Not fully read" and lists the line for a person or the AI second read. It
   never says "No issues found" for that copy. A question, a line that denies a guarantee, a rate given
   with its basis ("4.1% AER"), a fee or a price, and news about the firm's own staff or giving are not
   handed back, and neither is copy that carries its own risk warning. On the reviewer's 40 missed
   promise lines, run in nine markets, none now says "No issues found".
2. **Two shapes read by their numbers, not their words.** A sum that grows: two sums about the reader's
   money on one line, the later one bigger ("your £5,000 becomes £9,000", "€200 a month makes you a
   millionaire"). A rate by the day, night or week paid to the reader, in digits or words ("half a
   percent every single day", "$40 into your account every night"). Each stands aside for prices,
   cashback, limits, cover, costs by the day, ranges and lines that already warn.
3. **The same words are must-fix in every market.** "Guarantees you will get back", "sure-fire",
   "bulletproof", "cannot go wrong", "a safe bet", "a safe haven that grows", "printing money", "only
   ever climbs" and "never been a safer time" were must-fix in some markets and not others. One rule
   now reads them the same way in all nine and stands aside when a market rule already flagged the line.
4. **Three false alarms fixed.** A promise the sentence before puts in a scammer's mouth ("How do scammers
   work? They promise you cannot go wrong"), "up 30%" said of hiring or other firm news, and "never
   missed" said of anything but a fund, a strategy or a payout are no longer read as performance claims.

Most of the reviewer's promise lines are now handed back, not caught: a person still has to read them.
That is the honest result for wording the rules were never written for.

## Why it can still miss things

Pattern rules match wording. A new way of saying something can still slip past, and a rule cannot
judge whether a claim is true or whether a firm may publish the promotion at all. That is why every
flag is a first pass for a person to review, and why there is an optional AI second read that reads
the copy for meaning and may only point at rules FairPromo already has. The most useful thing anyone
can send is real wording it missed or flagged by mistake, through
[Discussions](https://github.com/growth-marketer-builds/fairpromo/discussions).
