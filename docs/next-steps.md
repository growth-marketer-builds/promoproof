# Next steps

What is planned, in order, and what was cut.

## Validate with real people first

The personas and walkthroughs so far were played by AI reviewers. The regression documents were written
alongside the rules, and the market sets, originally written by AI reviewers who had not seen the rules,
were then used to tune them, so all of them are regression sets, not blind tests. None of that
replaces real buyers, so the next step is to test with the people it is for:

1. **Five sessions each** with financial content marketers and compliance reviewers, using their own
   anonymised copy. Measure how many of their reviewer's real comments FairPromo flagged first.
2. **An independent benchmark:** published enforcement notices and regulator case studies turned into
   test documents by someone who has not seen the rules, scored the same way as today.
3. **One question after each check:** "Did this save you a round with compliance?" Kept on the
   user's machine and shared only if they choose to.

A rule that real reviewers find noisy gets tuned or cut, and the results get published with the rest.

## How it would spread, and what counts as working

1. **Who starts:** one content marketer in a fintech or crypto team, on their own, because it is
   free, private and needs no sign-up or approval from IT.
2. **How it spreads:** they send compliance the Word file with tracked changes and the approval
   record. Compliance sees cleaner first drafts and the sources behind each flag, and asks the rest
   of the team to run copy through it first. Teams that keep copy in a repository add the GitHub
   Action.
3. **The number that matters:** rounds of review per piece, counted from the team's own approval
   record: the sign-off record FairPromo keeps, or the approval tool the team already uses. The first
   target is one round fewer on average across a team's first ten pieces, against the same team's ten
   before. It is an untested target: no team has tried it yet, so there is no result to report.

## Planned

1. **Local review of the newer packs:** a compliance professional in each of Canada, Singapore, Hong
   Kong, Australia, the UAE and Saudi Arabia reads the rules for their market, and the findings are
   published here. Then the gaps the demo already names: Canadian investment dealer rules, onshore
   UAE rules, Saudi crypto rules and Japan.
2. **Re-review only what changed:** show compliance and legal the lines that changed since they last
   looked, with earlier findings marked fixed, open or new.
3. **Weekly rule watch:** a scheduled workflow that checks regulators' publication pages and opens a
   pull request marking any rule whose source changed, for a person to review.
4. **Team playbook:** approved wording and dismissed patterns saved for a team and applied on the
   next check, kept on the team's own machine.
5. **More formats:** app store listings and event slides, each with its own example and benchmark
   documents.
6. **Plug-ins:** an MCP server so AI assistants can call FairPromo, and a small local service for
   internal tools. The GitHub Action already exists.

## Cut, and why

- **A hosted version with accounts.** It would mean storing other people's confidential drafts. The
  browser-only design keeps those drafts off any server, which is the point.
- **A "compliant" badge or score.** Only a qualified person can approve a promotion. A score would
  invite people to skip that step.
- **Reading text inside images and video.** Not reliable enough to trust yet. The report says when a
  file contains images so a person checks them.
