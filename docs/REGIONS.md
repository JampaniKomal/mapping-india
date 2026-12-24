# The pieces of land

Every border on Mapping India is a list of **pieces of land**, like the pieces of a jigsaw. There are 951 of them, in 143 regions. The land is cut once, and all 1,947 years use the same pieces. Only the holder of a piece changes: Peshawar passes from the Mughals to Nadir Shah, the Durranis, the Sikhs and then the British.

This guide also calls them *districts*, for short. They are not the districts of any government, then or now. They are the smallest areas this map can tell apart.

```json
"regions": "malwa nimar -burhanpur dhar"
```

This is every district of the regions Malwa and Nimar, except Burhanpur. (Dhar is in Malwa already; the formatter drops such repeats.)

## Why districts

- **Neighbours always meet.** Two states that share a border share exactly the same line. No gaps, no overlaps, no slivers to clean up.
- **A change can be read.** "+ Ujjain, − Mandu" says what a pull request does. A thousand coordinates would not.
- **Nobody needs drawing skills.** The editor on the map lets you click districts; the data file is a line of words.
- **It is honest about precision.** Before surveys, sources say which towns and countries a king held, not where a line ran. A list of districts says the same.

## Where their edges come from

Each district grows from its historical centre: a town, a fort, a valley. Every spot on the map belongs to the centre that is easiest to reach on foot, where steep ground is slow and a big river costs a crossing. So the edges settle on ridges, rivers and watersheds, as old frontiers often did. For districts that match a princely state or a British district, the 1909 Imperial Gazetteer's area is given (`a=5100`, in km²), and the edge is moved until the size fits. The very smallest states and ports (`r=8`, in km) are round spots at their town: the books give their size, not their outline. The notes give the area of 164 princely states around 1909; about five in six are drawn within 5% of it, and nearly all within 12%. The worst are Kutch, drawn with its salt desert, and Sangli, whose land lay scattered.

**No modern boundary is used anywhere**, neither as a source nor as a check. An edge that runs near one follows the same river or ridge.

The edges are approximate, usually to within 10 to 20 km. That is finer than most of the evidence, and coarse for the last 150 years.

## The files

| File | What it is |
|---|---|
| `data/regions/regions.txt` | the list, written by hand: regions, districts, the places they grow from |
| `data/regions/regions.topo.json` | the edges, made from it by a script. Never edit it by hand |

A district's id is its name in lowercase with dashes (`dera-ghazi-khan`). Ids are used in every border, so they never change.

## When a district is too coarse

Say so in an issue, with the place and the source. Splitting a district is better than bending a border: add a line to `regions.txt` for the new centre, then run

```
python scripts/regions/make.py
```

It needs Python with numpy, scipy and Pillow, and Natural Earth's shaded relief (the script says where), and takes about two minutes. Afterwards, add the new district to every border that held the old one, unless a source says otherwise. `node scripts/diff.mjs <old copy of the repo>` lists what moved.

## The frontier rule

Some high Himalayan land had no agreed frontier in the 19th and 20th centuries and is disputed today. `regions.txt` marks it: `empty=1800` (no state is shown there from 1800 on) and `not-tibet=1800` or `not-nepal=1800` (that state is not shown there). The data check enforces this. The whole rule, and the reason for it, is in [POLICY.md](POLICY.md#the-frontier-rule).
