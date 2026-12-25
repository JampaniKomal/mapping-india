# How decisions are made

Mapping India is a small project with one maintainer, **Jampani Komal** (`JampaniKomal`), who decides what goes on the map and answers for it. Many choices of detail in the first version were delegated to Claude, an AI model; the [decisions log](docs/DECISIONS.md) marks each one. This page says how that works, so nobody has to guess.

## Who does what

- **Contributors** propose changes: with the editor on the map, an issue, or a pull request. No permission is needed.
- **Reviewers** know a region or a period well. They check proposals against the sources and approve pull requests for their part. Their names stand in `.github/CODEOWNERS`.
- **The maintainer** merges, settles disputes, and keeps the rules.

## How a change gets in

1. An issue or a pull request, with a published source.
2. The checks run by themselves (for somebody's first pull request, and for one that the robot made, once a maintainer lets them start): the data is valid, no two states hold the same land, the site builds. The pull request says in words what changes on the map.
3. A reviewer, or the maintainer, checks the source and the wording. For a proposal made as an issue, the label `approved` turns it into a pull request: the border keeps its note and its sources, and gets the new land and the new source. After an edit of the issue, or if another change got in the way, taking the label off and putting it on again makes the pull request anew.
4. The maintainer merges it. The contributor is credited in the commit.

A border stays `draft` until a person has checked it against its source; only then does it become `reviewed`. The first version was drawn by AI assistants under the maintainer's direction, before these steps were in use, and all of it is still `draft`.

## When people disagree

Sources decide, not votes and not volume. The discussion stays on the issue or pull request. If the sources do not settle it, the map keeps the more cautious version: less land, `low` confidence, both views in the note, and the label `contested`. Decisions are written down where they were made, so they can be found again. The rules for sources and wording are in [CONTENT_POLICY.md](CONTENT_POLICY.md).

## Becoming a reviewer

After a few good, well-sourced contributions, ask on an issue, or the maintainer will ask you. Reviewers follow the same content policy and code of conduct as everyone, and step down whenever they like.

## If the maintainer is away

Nothing is merged, and the site stays up as it is. If that lasts longer than six months, reviewers may agree on a new maintainer among themselves. The code and data are openly licensed, so anyone can also carry on with a copy.
