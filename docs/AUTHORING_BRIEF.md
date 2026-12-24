# The drawing standard

How a border gets onto Mapping India: what to draw, how sure to be, and what every field means. [CONTRIBUTING.md](../CONTRIBUTING.md) is the short version; [REGIONS.md](REGIONS.md) explains the pieces of land, called districts here.

## What the map is

Mapping India shows, year by year from 1 to 1947 CE, which states held which land in the Indian subcontinent: the lands that are today India, Pakistan, Bangladesh, Nepal, Bhutan and Sri Lanka, and parts of Afghanistan, the Tibetan plateau and Burma where their histories meet. It is for everyone, not only historians. It draws no present-day border.

## One state, one file

`data/polities/<id>.json`; the file name is the id.

```jsonc
{
  "id": "rashtrakuta",                        // lowercase-with-dashes, for ever
  "name": "Rashtrakuta Dynasty",              // the usual English name
  "short_name": "Rashtrakuta",                // the label on the map: 20 letters at most; no "Empire" or "Dynasty", unless the name is unclear without it ("Sikh Empire")
  "color": "#8a62b5",
  "wikipedia": "https://en.wikipedia.org/wiki/Rashtrakuta_Empire",
  "wikidata": "Q856691",                      // the Wikidata item of that article (leave both out if there is no article)
  "summary": "Dynasty of the Deccan that …",         // one neutral sentence, 160 characters at most
  "overlords": [ … ],                         // optional: years as a vassal or tributary (below)
  "capitals": [ { "name": "Manyakheta (Malkhed)", "coordinates": [77.16, 17.2], "from": 818, "to": 973 } ],
  "territories": [
    {
      "from": 753, "to": 757,                 // shown when from <= year < to
      "date_precision": { "from": "exact", "to": "circa" }, // optional: exact, circa, decade or century; one word for both ends, or for one end only
      "begin_change": "independence",         // optional: why it begins and ends (below)
      "end_change": "conquest",
      "name": "Rashtrakuta Dynasty (…)",      // optional: another name for these years, e.g. a new dynasty
      "short_name": "Rashtrakuta",            // optional: another map label for these years ("Amber" before Jaipur was built)
      "confidence": "medium",                 // high, medium or low
      "note": "Dantidurga defeats his Chalukya overlord. … (Oxford History 1923 p.210)", // with the page
      "method": "drawn from the sources' descriptions",
      "sources": ["oxford1923", "wikipedia"], // keys in data/sources.json
      "status": "draft",                      // "reviewed" only after a person has checked it against the source
      "regions": "rajpipla lata burhanpur khandesh berar nagpur-region -aheri -sironcha …"
    }
  ]
}
```

`npm run format` puts a file in this order and layout, and `npm run validate` checks it. Coordinates (only capitals have them) are `[longitude, latitude]`.

- **One id per state**, through all its dynasties: `kashmir`, `nepal`, `mewar`, `delhi-sultanate`. The dynasty goes in the border's `name`.
- **Overlords.** A vassal or tributary is drawn as its own state, with a strip of its overlord's colour. One overlord at a time, each with a source; the note can be left out:
  `{ "overlord": "pushyabhuti", "relation": "vassal", "from": 633, "to": 647, "note": "Feudatory of Harsha.", "sources": ["smith1914"] }`.
  `vassal`: a subordinate ruler who owed service. `tributary`: paid tribute but ran his own affairs.
- **`begin_change`, `end_change`:** `founding`, `conquest`, `treaty`, `succession` (a new ruler or dynasty), `annexation` (without a war), `independence`, `collapse`, `unknown`.

## What to draw

- **Land a state governed.** Not raids, not claims, not every king who once sent gifts. Put those in the note or an event.
- **A new border whenever a real region changes hands,** in the true year. A large state in eventful times needs one every 5 to 30 years. Don't let a state jump over two centuries if it grew over decades.
- **Who held it, not who should have.** If two states fought over a district for years, give it to the one that held it longer in that span, and say so in the note.
- **Leave land empty** where no state is known, or where forest and hill peoples lived outside any state. The note or the About page explains it; never fill a gap for looks.
- **Vassals of the British** (the princely states) keep their own shape and colour, with the British strip.
- **The frontier rule:** some Himalayan land stays empty from 1800 on ([POLICY.md](POLICY.md#the-frontier-rule)).
- **The end:** the last map is August 1947, before partition. A state that lasted until then has `"to": 1948`. Partition is a caption, never a line.

## How sure to be

| Value | When |
|---|---|
| `high` | the limits are documented: Mughal provinces, treaties, surveyed borders of the British period |
| `medium` | the core and the rough limits are known from inscriptions, chronicles or coins |
| `low` | sparse evidence, competing reconstructions, or a frontier that moved a lot within the span |

Lower confidence is drawn paler. If good sources disagree, say what each says in the note. A border that rests on Wikipedia alone is always `low`, and a book named in the note must also be in `sources`; the data check enforces both.

## Sources

- Cite only what was read for this border, with the page in the note: "(Smith 1914 p.279)", or "(for Multan: Imperial Gazetteer vol. 18 p.25)" when the book speaks of one place only. A famous atlas nobody opened is not a source.
- Best: scholarly histories and atlases, inscriptions in print, the *Imperial Gazetteer of India* (1909) for the British period.
- The key `wikipedia` means the state's own English article was read for facts and dates. It is a start, not proof: a better source is always welcome.
- Never copy a sentence or trace a map that is under copyright.

## Names and words

- The standard English name as scholars use it, without accents: "Delhi Sultanate", "Vijayanagara Empire", "Kingdom of Mysore".
- Each note stands alone, because the reader sees one year at a time: name the person ("Bahadur Shah takes Raisen", not "He takes Raisen"), and say what is new in these years. The data check asks for both.
- `high` needs a page for the border itself in the note. A border that stays the same for 250 years or more is `low`, or is cut where the sources begin.
- Plain, neutral notes for people who don't know the subject: who, where, when. No "invaders", "glorious", "liberated", "foreign yoke"; no religious labels unless they are part of the standard name. Modern countries only to locate a place: "in present-day Bihar".
- All rules for names and words are in [POLICY.md](POLICY.md#names-and-words).

## Colours

Clearly different from the neighbours in the same years. Fixed ones: Mughal `#2e7d4f`, British-ruled land `#e07b84`, Portuguese `#3d7cc9`, French `#6a5acd`, Dutch `#e08a3c`, Danish `#b5524a`; princely states of the British period in sand and ochre.

## Checking your work

`npm run validate` names every district two states both hold, with the years, and every capital outside its state. Then look: `npm run build`, `npm run build:web`, and

```
node scripts/snapshot.mjs --years 1300,1320,1340 --map-only
```

puts pictures in `out/snapshots/`. Ask of each: are there holes inside a state, stray pieces far away, neighbours that should touch but don't, a state that jumps from one year to the next?
