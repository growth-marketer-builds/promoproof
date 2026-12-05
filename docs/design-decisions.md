# Design decisions

Why FairPromo works the way it does. Each choice is here so a reviewer can disagree with it.

## Rules first, and no AI in version one

Compliance reviewers need to trust a flag before they act on it. A pattern rule gives the same answer
every time, runs offline in under a second, costs nothing and points to the exact rule it came from.
A language model can catch things patterns miss, such as an implied promise or a misleading picture,
but it can also be wrong in ways that are hard to see. So the rules engine always runs first and
alone. The optional AI second read, added in December 2026, is off unless the user runs it and only
uses their own key. It adds to the rules, never replaces them: it may only name a rule FairPromo
already has and quote words that are really in the copy, and anything else it says is dropped.

## Every rule shows its source

Each rule names its citation, links to the official text and records the date it was checked. The
build refuses any rule without them (`npm run build:packs`). Where a regulator's site blocks automated
reading, the rule says which official copy was read and when. Fewer rules that are right beat many
that might be.

## It never says "compliant"

Only a qualified person can approve a financial promotion. FairPromo says "no issues found by
FairPromo" and carries the disclaimer on every report, export and page. A tool that told a
marketer their copy was "compliant" would be the most dangerous thing it could do.

## Everything stays on your machine

Marketing drafts are often confidential until launch. The demo is a static page with a strict content
security policy: no server, no account, no analytics, no fonts or scripts from anywhere else. Files
are read in the browser. The approval record lives in the browser's local storage. Nothing is uploaded.

## Fixes, not only flags

Every simulated persona walkthrough hit the same wall: a red mark without a fix just moves the
queue. So most findings come with the exact wording to add or swap in, and a fix is re-checked straight away.
If a fix creates a new problem, such as a warning that is now too far down a social post, FairPromo
says so.

## Order and calm over alarm

Findings are listed in the order to fix them, most serious first. Severity is shown by word and shape
as well as colour (Must fix, Should fix, Check), so it reads the same for colour-blind users and in
print. The page avoids red walls of errors: one open item at a time, a progress count, and plain
headings. Each item leads with the fix, and the reason and the rule sit one click away.

## Built for every reader

The demo uses Lexend, a typeface designed and tested to make reading easier, with wide, open letters
and plain zeros, and left-aligned text with generous spacing. An earlier version used Atkinson
Hyperlegible Next, whose slashed zero made figures such as 2026 look like code in a marketing tool. A "Larger text" button makes text bigger and adds space between lines,
letters and words. Each step asks one question. Everything works with a keyboard, controls have
labels and live updates for screen readers, and the demo is checked with axe on desktop and phone,
on the paper page and the optional dark page, before each release. It has not yet been tested by screen reader users. These choices
came from writing for people with ADHD, autism and dyslexia, and they make it faster for everyone.

## A sign-off record that shows when the copy changed

Compliance needs to know who approved which version. Each approval stores a SHA-256 fingerprint of the
exact text and of the entry before it. If the copy changes after approval, the record says so. It
lives in the browser it was made in and names are typed in, not verified logins, so it is a working
record rather than a secure audit trail, and the README says that plainly.

## One pack per regulator, picked by country

A campaign that runs in the UK and the US is checked against both. The user picks countries, not
rulebooks, because marketers know where an ad will run, not which handbook applies. The AI claims
pack runs everywhere because regulators on both sides of the Atlantic have acted on overstated AI.

One known trade-off: US copy runs both the SEC pack (investment advisers) and the FINRA pack
(broker-dealers), so a line such as "guaranteed returns" can be flagged once by each. That is right
for a firm that is both and noisy for a firm that is one, so the demo asks which kind of firm it is
and runs only the rules that apply.

## Source-available, not open source

FairPromo is free to use, change and share, including at work, under the PolyForm Shield License.
The one thing it does not allow is building a competing product from it. Contributions are licensed
under Apache 2.0, so the project can move to an open source licence later without asking each
contributor again.

## The name and the mark

"Redline" was dropped because a direct competitor is called Red Marker, RedLine is a known malware
family and REDLINE is a registered software trademark. "PreLegal" was dropped because hundreds of
student projects use it. The logo is a plum tile with a white price tag and gold bars: readable at favicon size, and
deliberately not a seal or stamp, because FairPromo does not approve anything.

## A proofreading desk, not a dashboard

The page looks like a draft on a desk: warm paper, plum ink, a red pen for what must change, amber
for what should, green for what is fixed. There is one page colour, and the draft is the only white
sheet on it, so the eye knows where the copy is. The first screen shows the tool at work instead of
describing it: a sheet that rotates through a social post, a newsletter, a blog, a press release and a
web page, each already marked up. Each problem has a numbered pin in the text and a matching note
below in everyday words, with its severity. The tabs name the copy types, so a visitor knows in
seconds what they can check. The rotation pauses on hover or focus, has a pause button, and does not
move at all for anyone who has asked their device to reduce motion. Headlines are set in Newsreader,
a serif made for reading on screens, which gives the page the feel of an edited document; everything
else stays in Lexend. The examples are a plain list rather than a grid of matching cards, and the logo is the
same plum tile, white price tag and gold bars on every page, light or dark, because a mark that changes
colour is not a mark. Everyone sees the paper page first, even on a
device set to dark, because the desk is the design; a labelled "Dark mode" button beside "Larger text" switches to a dark page
and is remembered on that device.
