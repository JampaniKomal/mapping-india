# What the map shows, and what it does not

These rules hold for every border, name and note. [CONTENT_POLICY.md](../CONTENT_POLICY.md) says how a change is judged, and [AUTHORING_BRIEF.md](AUTHORING_BRIEF.md) how a border is made.

## History, not present-day politics

- No present-day border is drawn, and no outline of a present-day country.
- A line that was a border in its own year is drawn in that year, even where a border still runs today. It looks like every other line on the map.
- The last map is the eve of 15 August 1947: British India and the princely states. Partition is a caption, never a line.
- The title box always says: "Historical borders are approximate and drawn from cited sources. Not official boundaries. No present-day claim."

## The frontier rule

Some high Himalayan land had no agreed frontier in the 19th and 20th centuries and is disputed between states today. Whatever the map drew there would be read as a claim. So nobody decides case by case; from 1800 on, one rule holds:

| Land | From 1800 on |
|---|---|
| Aksai Chin and the Shaksgam valley | Stay empty |
| Tawang to the Lohit valley | Not shown as Tibet. No state is shown before 1914; then British India, with a note that the land was claimed but hardly administered |
| Darma, at the head of the Kali valley | Not shown as Nepal, which took the rest of Kumaon in 1790. Empty from then until 1815, then British |

**This is a caution, not a finding.** It keeps land from being shown under a state whose successor does not hold it today, and it says nothing about who was right, then or now. Everywhere else the map follows the sources.

**Tibet** lies outside this map. It is drawn only while its empire reached the lands of the map, until 842, and in the west as Guge, until 1630. After that, land that was Tibet's is empty, and so is Chumbi from 1792. Empty land there does not mean that nobody ruled it.

The marks are in `data/regions/regions.txt` (`empty=1800`, `not-tibet=1800`, `not-nepal=1800`), and the data check enforces them.

## Reading and tracing

- **Facts are free, drawings are not.** Which towns and countries a state held can be taken from any book or atlas. A map under copyright is read. It is never traced, copied, or laid under our own.
- **Nothing on the map today was traced.** A border is a list of pieces of land, chosen from what the sources say ([REGIONS.md](REGIONS.md)).
- **What may be traced,** should that ever help: maps in the public domain in both India and the United States. In 2026 we take that to mean government maps published by 1935, and maps by a person who died before 1966, published before 1931. This is our reading of the law, not legal advice.
- **No text is copied** from Wikipedia or from other map projects. Facts are looked up there, and said in our own words.

## Names and words

1. **The usual English name,** as scholars write it: "Gupta Empire", "Delhi Sultanate", "Kingdom of Mysore". When in doubt, the title of the English Wikipedia article. One spelling everywhere; an older one may stand once in brackets. The names of today (Mumbai, Dhaka) are not on the map, but the search finds them.
2. **No accents** in names. A note may give the accented form once.
3. **No promotions.** The Chola dynasty stays a dynasty, however far it ruled. Where one state had several dynasties, the border's name says which: "Kashmir (Karkota dynasty)".
4. **Own names** only where they are the usual English ones, such as Vijayanagara and Ahom. No "Bharat", "Hindustan" or "Al-Hind" as a label.
5. **Years** are CE and BCE.
6. **Present-day countries** only to say where a place is, and always with "present-day": "in present-day Sindh, Pakistan". A region or a river is better still.
7. **Verbs that say what happened:** conquers, annexes, takes, loses, raids, pays tribute to. Not: invader, barbarian, glorious, golden age, liberated, reconquered, foreign yoke, tyranny, rightful, lost territory. Religious labels only where they are part of the usual name, or where the source needs them.
8. **Names that are charged today** take their neutral historical form: "Mughal Empire", "British Raj", "Jammu and Kashmir (princely state)", "Tibetan Empire", "North-East Frontier Tracts". Never "Akhand Bharat", "Greater Bangladesh", "Eelam" or "Zangnan", and no "Arunachal" before 1972.
9. **Rulers** by the name the source uses, without honours.
10. **European powers** by name: "Portuguese India", "Dutch Ceylon", "French India", "East India Company".
