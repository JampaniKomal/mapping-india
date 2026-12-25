# The plan

*25 December 2026.* What comes next for Mapping India. Why things are the way they are stands in [DECISIONS.md](DECISIONS.md).

## Where we are

- **The whole timeline is drawn,** 1 to 1947 CE. Every border is still a draft: no person has checked it against its sources yet.
- **The site is complete for a first version:** the map, the tape, search, a place through time, the border editor, and a page to share for every decade.
- **The repository is private** until Komal decides to open it.

## Before the map goes public

While the repository is still private:

1. ~~Two-factor sign-in on the owner's GitHub account.~~ On.
2. ~~The seven labels, which the forms and the robots use.~~ Made on 25 December 2026.
3. ~~*Settings → Actions → General:* Actions on, the default permission read-only, Actions may create pull requests.~~ Done.
4. ~~A rehearsal of one suggestion from the issue to the merge, and of **Publish site**.~~ Done on 25 December 2026; [DECISIONS.md](DECISIONS.md) says what it showed.
5. The push trigger back in `publish.yml`, so that every merge rebuilds the site. It goes in on the day itself: before that, every merge would start a run that must fail.

Then, in this order:

6. Make the repository public.
7. *Settings → Pages → Source:* GitHub Actions. Run **Publish site** by hand. Open the address, one decade page, and the map again without a network.
8. A rule for `main`: no force push, no deletion, and a pull request with green checks. The owner may pass it.
9. Turn on private vulnerability reporting ([SECURITY.md](../SECURITY.md) points to it), and the Dependabot alerts.
10. The site's address, topics and a preview picture in the repository's settings.
11. One test suggestion from the editor on the live map, and a look on a real phone.
12. Connect Zenodo, and only then make release v1.0.0, so that the release gets a DOI. The DOI goes into `CITATION.cff` and the README.

## After that

The map gets better one border at a time.

- **Checking drafts against their sources** is the work that counts most. [WEAK_SPOTS.md](WEAK_SPOTS.md) says where to begin.
- **Newer books.** Most borders rest on works from before 1940. One page number from a modern history helps more than ten new states.
- **Reviewers** who know a region or a period ([GOVERNANCE.md](../GOVERNANCE.md)).
- **Sharper hills** at the two closest zoom levels. The data (GMTED2010) is in the public domain; it adds an estimated 40 to 80 MB of tiles.
