# The plan

*24 December 2026.* What comes next for Mapping India. Why things are the way they are stands in [DECISIONS.md](DECISIONS.md).

## Where we are

- **The whole timeline is drawn,** 1 to 1947 CE. Every border is still a draft: no person has checked it against its sources yet.
- **The site is complete for a first version:** the map, the tape, search, a place through time, the border editor, and a page to share for every decade.
- **The repository is private** until Komal decides to open it.

## Before the map goes public

While the repository is still private:

1. Two-factor sign-in on the owner's GitHub account.
2. Seven labels, which the forms and the robots use: `mistake`, `border`, `new-state`, `event`, `concern`, `contested`, `approved`.
3. *Settings → Actions → General:* turn Actions on, keep the default permission read-only, and allow Actions to create pull requests.
4. A rehearsal: one suggestion sent as an issue, the label `approved`, the pull request it makes, the **Checks** page with the words and the attached pictures, the merge. Then **Publish site** once by hand: while the repository is private its last job fails, because there is no address yet, but the job before it shows whether everything builds on GitHub's own machine.
5. The push trigger back in `publish.yml`, so that every merge rebuilds the site. The pictures for the screenshot test, made on GitHub's own machine.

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
