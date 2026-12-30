# Helping with the map

The map is only as good as its sources. Anyone can improve it, and most changes need no code at all.

## The easy way: the editor on the map

1. Open the map, go to the year, and select the state.
2. Choose **Suggest a border change**. The map now shows the pieces of land it is made of. Click the ones the state held, or didn't. For a state the map doesn't have, click land where no state is drawn and choose **Add a missing state**. It also stands at the end of the list of states.
3. Name your source, with the page, and choose **Send on GitHub**. A filled-in form opens; read it and send it. If something is wrong, change it on the map and open the form again: GitHub's page forgets what you change in a large box that came filled in. You need a free GitHub account.

If a maintainer approves it, a pull request is made for you, with your name in the commit.

For a wrong date, name or sentence, use **Report a mistake** in the state's panel.

## Ground rules

1. **Cite it.** A new or changed border names a published source, with the page. (Of the 2,247 borders of the first version, 55 have no page for the whole border yet: a good place to start.) Cite only what you have read yourself. Blogs, videos, unsourced maps and AI-generated text are not sources. Wikipedia helps to find facts, but look for what it cites.
2. **Be honest about doubt.** Use `low` confidence when historians disagree or the evidence is thin. The map shows it paler; that is a feature.
3. **Show control, not claims.** Draw the land a state governed, not every king who once paid it tribute. A vassal keeps its own shape and gets its overlord's colour as a strip.
4. **Neutral words.** Notes say what happened. No praise, no blame, no present-day claims. See [CONTENT_POLICY.md](CONTENT_POLICY.md).
5. **Never trace a copyrighted map.** Which places a state held is a fact and free to use; the drawing is not.

## Editing the files yourself

Each state is one file, `data/polities/<id>.json`. A border is a list of [pieces of land](docs/REGIONS.md), so you edit words, not coordinates:

```json
{
  "from": 401,
  "to": 455,
  "confidence": "medium",
  "note": "Peak: the Western Satraps conquered; Gujarat, Malwa and Bengal held. (Smith 1914 p.279-313)",
  "sources": ["smith1914", "wikipedia"],
  "status": "draft",
  "regions": "malwa kathiawar north-gujarat upper-doab -dehra-dun …"
}
```

- It shows from the year `from` until the year before `to`. When land changes hands, end one border and start the next in the same year. A state that lasted to the end of the map has `"to": 1948`.
- `regions` takes single pieces and whole regions; `-name` leaves a piece out. The names are in [`data/regions/regions.txt`](data/regions/regions.txt), or hover over the map in the editor.
- New sources go in `data/sources.json`; events in `data/events.json`: `{ "year": 528, "text": "…", "polities": ["alchon"] }`, about 90 characters at most, and `"date_precision": "circa"` if the year is only roughly known.
- The page goes at the end of the note, in brackets: "(Smith 1914 p.279)".
- Every field is explained in [the drawing standard](docs/AUTHORING_BRIEF.md).

**Without installing anything:** open `data/polities/<id>.json` on GitHub, press the pencil, change the line, press **Propose changes** and open the pull request. If only the layout check complains, leave it: a maintainer puts it right.

**On your own computer:**

```powershell
npm install
npm run format       # puts the file in the one layout
npm run validate     # says exactly what is wrong, if anything
npm run build
npm run build:web
npm run serve        # http://localhost:5173
```

Look at the years you changed, then open a pull request. The checks run by themselves (for your first pull request, once a maintainer lets them start), and the **Checks** page says in words what your change does to the map.

## Working on the site

See [Run it locally](README.md#run-it-locally). Please open an issue before a large change, so nobody works for nothing.
