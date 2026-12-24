# Content policy

Mapping India draws history, not present-day politics. Contributions are judged by their sources, never by the contributor's nationality, religion or politics.

## 1. Sources are required

Every new or changed border, name or date cites at least one source in `data/sources.json`, with page or plate. The first version does not meet this everywhere yet: 604 of 2,203 borders have no page for the whole border, and the captions of events and the capitals do not carry a source of their own. [WEAK_SPOTS.md](docs/WEAK_SPOTS.md) has the numbers.

- *Counts:* peer-reviewed books and articles; university-press histories; scholarly atlases (Schwartzberg, Habib); standard references (Cambridge History, Imperial Gazetteer); published inscriptions and their editions.
- *Supporting only:* Wikipedia, encyclopedias, museum pages (must be checked against a scholarly source where possible). Some drafts still rest on Wikipedia where no read scholarly source covered a state; those stay marked `low` confidence until a scholarly source is added, and the data check enforces this.
- *Does not count:* blogs, social media, YouTube, political party or government publicity, religious tracts, self-published books, AI-generated text, other unsourced maps.

**Public-domain maps.** We trace only maps that are in the public domain in both India and the United States (our reading of the rules, not legal advice; see [docs/POLICY.md](docs/POLICY.md#reading-and-tracing)). From copyrighted maps we take facts only (which places a state held), never the drawn line.

## 2. Show what the sources show

Where scholars disagree, draw the mainstream view and set `confidence: low`; name the alternative in the `note` with its source. Don't pick a side by editing the shape back and forth.

## 3. No present-day claims

No modern borders, no present-day country outlines, no wording that claims territory for any present-day state or group. The map ends on the eve of independence and partition in August 1947. Changes in disputed Himalayan frontier zones (1800–1947) need a maintainer's review under the [frontier rule](docs/POLICY.md#the-frontier-rule).

## 4. Neutral wording

Follow the [rules for names and words](docs/POLICY.md#names-and-words). Notes describe; they don't praise or condemn.

## 5. Disputes

Discuss on the pull request, with sources. The maintainer decides by weight of scholarly sources. If the sources don't settle it, the change gets the `contested` label and the shape stays at the more cautious version (smaller, `low` confidence, both views in the note) until better sources come. Decisions are written in the PR so they can be cited later.

## 6. Vandalism and nationalist edits

PRs that remove sources, inflate a state without a source, insert present-day claims or use abusive language are closed without debate. Repeat offenders are blocked under the Code of Conduct. A change from somebody else reaches the map only after the checks have passed and the maintainer has approved it. (The first version was drawn before there was anyone to review it. Every border in it is marked as a draft for that reason.)

## 7. Takedown or legal concerns

For copyright, use GitHub's own DMCA process (https://github.com/contact/dmca); GitHub then contacts the maintainer. For any other legal or sensitive concern, use the "Report a concern" issue form. Because this repository is under a personal account and has no email address, issues are public and nobody can reach the maintainer privately about a non-security matter; describe concerns in general terms without private details. Anything that must stay private, or that breaks GitHub's rules, can be reported to GitHub from the "..." menu on the content. We may temporarily hide a frame or shape while a concern is reviewed.
