# Spike 4: border cleanup report (e0 drafts, gap width 10 km)

Made by `node spikes/cleanup/run.mjs` on 2026-12-17. It reads `data/staging/e0` and changes nothing there.

**The rule.** Where two states claim the same land, a reviewed border beats a draft, then higher confidence wins, then the smaller state wins. Gaps narrower than 10 km between states are filled; the neighbour with the longest shared edge gets the gap. Cracks are filled too: unclaimed strips under 10 km wide and at least 20 km long. Each is split between the states along it, so that they meet halfway across. Shorter ones are corners, where borders meet at an angle wider than about 28°; they are the shape of the unclaimed land and are left as they are.

## Checks

| Check | Result | Detail |
|---|---|---|
| overlap-rule=max-id follows the sorted order | PASS | a ranked higher: a and a won (both input orders); b ranked higher: b and b won (both input orders) |
| every overlap goes to the state the rule picks | PASS | 37 overlap pieces in 37 slices; 0 went elsewhere |
| chalukya × vishnukundina goes to chalukya (medium confidence beats low) | PASS | 610..624: 14,198 km² to chalukya (100.0%) |
| no overlaps left (checked with turf) | PASS | largest total overlap left in a slice: 0.000 km² |
| no cracks left: unclaimed strips under 10 km wide and 20+ km long | PASS | summed over slices: 16,568 km² before cleanup, 9,223 km² after mapshaper, 9,245 km² filled by our crack fill (55 pieces); left: 0 pieces, 0 km². Corners left open as they are (shorter than 20 km): 308 pieces, 3,774 km² |
| every state is still on the map | PASS | none vanished |
| the report explains every change | PASS | 0 state-slices changed by more than the report explains; 0 pieces of land lost |
| fast enough for every build | PASS | mapshaper 1,307 ms + crack fill 19,165 ms for 37 slices (553 ms each) |

## For a person to fix in the data

The cleanup decides these for now, but they are too big to be drawing noise. Each needs a border redrawn (the authoring brief allows no overlap above 1,500 km²).

| Years | States | Size (km²) | Around (lon, lat) | Given to | Why |
|---|---|---|---|---|---|
| 405–467 | gupta × kamarupa | 2,561 | 90.1, 25.7 | gupta | medium confidence beats low |
| 467–500 | gupta × kamarupa | 2,561 | 90.1, 25.7 | kamarupa | same confidence; the smaller state wins |
| 610–650 | chalukya × maitraka | 3,730 | 73.2, 20.8 | maitraka | same confidence; the smaller state wins |
| 610–624 | chalukya × vishnukundina | 14,198 | 78.6, 17.4 | chalukya | medium confidence beats low |

## Every overlap (8, repeats over consecutive slices shown once)

"Nearer capital" is a second opinion: the claimant whose capital is closest to the overlap. It agrees with the rule in 4 of 8 cases.

| Years | States | Size (km²) | Around (lon, lat) | Given to | Why | Nearer capital |
|---|---|---|---|---|---|---|
| 35–110 | indo-parthian × western-satraps | 130 | 68.9, 24.3 | western-satraps | same confidence; the smaller state wins | western-satraps |
| 275–325 | ikshvaku × pallava | 1,372 | 80.0, 15.3 | pallava | same confidence; the smaller state wins | ikshvaku |
| 300–575 | anuradhapura × kalabhra | 39 | 79.7, 9.5 | anuradhapura | medium confidence beats low | anuradhapura |
| 405–467 | gupta × kamarupa | 2,561 | 90.1, 25.7 | gupta | medium confidence beats low | kamarupa |
| 405–467 | gupta × vakataka | 128 | 78.9, 22.8 | gupta | medium confidence beats low | vakataka |
| 467–500 | gupta × kamarupa | 2,561 | 90.1, 25.7 | kamarupa | same confidence; the smaller state wins | kamarupa |
| 610–650 | chalukya × maitraka | 3,730 | 73.2, 20.8 | maitraka | same confidence; the smaller state wins | maitraka |
| 610–624 | chalukya × vishnukundina | 14,198 | 78.6, 17.4 | chalukya | medium confidence beats low | vishnukundina |

## Every gap filled by mapshaper (14, repeats shown once)

| Years | Size (km²) | Around (lon, lat) | Given to |
|---|---|---|---|
| 35–125 | 391 | 73.6, 18.0 | satavahana 94%, western-satraps 6% |
| 35–125 | 224 | 74.9, 20.7 | satavahana 90%, western-satraps 10% |
| 125–225 | 41 | 72.8, 20.1 | satavahana 86%, western-satraps 14% |
| 125–225 | 345 | 74.9, 21.7 | satavahana 93%, western-satraps 7% |
| 275–300 | 20 | 79.5, 12.1 | pallava |
| 275–300 | 18 | 79.5, 12.0 | chola |
| 405–467 | 303 | 78.3, 22.7 | gupta 92%, vakataka 8% |
| 405–467 | 94 | 79.2, 22.8 | gupta 77%, vakataka 23% |
| 467–500 | 191 | 78.8, 22.8 | vakataka 88%, gupta 12% |
| 467–500 | 133 | 79.2, 22.8 | gupta 83%, vakataka 17% |
| 500–550 | 331 | 89.7, 25.7 | gupta 89%, kamarupa 11% |
| 580–606 | 426 | 77.5, 29.6 | pushyabhuti 94%, maukhari 6% |
| 590–606 | 559 | 87.5, 24.8 | later-gupta 96%, gauda 4% |
| 606–625 | 559 | 87.5, 24.8 | pushyabhuti 96%, gauda 4% |

## Every crack filled by our own crack fill (6, repeats shown once)

mapshaper's gap fill measures a whole unclaimed area, so it never fills a thin arm of a wide one. Our fill splits each such crack between the states along it: every point goes to the nearest one, so they meet halfway across.

| Years | Size (km²) | Long (km) | Around (lon, lat) | Given to | Shared edge (km) |
|---|---|---|---|---|---|
| 275–300 | 444 | 56 | 79.2, 11.9 | chola 50%, pallava 50% | chola 57, pallava 57 |
| 350–575 | 266 | 61 | 77.5, 11.7 | kalabhra 50%, western-ganga 50% | western-ganga 61, kalabhra 61 |
| 350–650 | 139 | 35 | 75.8, 12.2 | chera 50%, western-ganga 50% | chera 35, western-ganga 35 |
| 575–590 | 108 | 28 | 78.6, 10.3 | kalabhra 50%, pallava 50% | kalabhra 29, pallava 29 |
| 575–650 | 92 | 25 | 78.4, 12.5 | pallava 50%, western-ganga 50% | pallava 26, western-ganga 25 |
| 590–650 | 108 | 28 | 78.6, 10.3 | pandya 50%, pallava 50% | pandya 29, pallava 29 |

## Slice by slice

Cracks are counted three times: on the drawn borders, after mapshaper, and after our crack fill. Corners are counted at the end.

| Years | States | Overlaps (km²) | Gaps filled by mapshaper (km²) | Cracks: drawn → after mapshaper → after our fill (km²) | Corners left (km²) | mapshaper (ms) | crack fill (ms) |
|---|---|---|---|---|---|---|---|
| 1–35 | 8 | 0 | 0 | 0 → 0 → 0 | 7 | 53 | 287 |
| 35–60 | 9 | 130 | 615 | 557 → 0 → 0 | 94 | 48 | 189 |
| 60–110 | 8 | 130 | 615 | 557 → 0 → 0 | 93 | 29 | 219 |
| 110–125 | 7 | 0 | 615 | 557 → 0 → 0 | 16 | 39 | 211 |
| 125–225 | 7 | 0 | 386 | 326 → 0 → 0 | 11 | 41 | 162 |
| 225–230 | 7 | 0 | 0 | 0 → 0 → 0 | 7 | 21 | 120 |
| 230–250 | 8 | 0 | 0 | 0 → 0 → 0 | 28 | 25 | 135 |
| 250–275 | 9 | 0 | 0 | 0 → 0 → 0 | 28 | 21 | 128 |
| 275–300 | 10 | 1,372 | 38 | 476 → 444 → 0 | 51 | 29 | 548 |
| 300–320 | 9 | 1,411 | 0 | 0 → 0 → 0 | 62 | 30 | 191 |
| 320–325 | 10 | 1,411 | 0 | 0 → 0 → 0 | 62 | 39 | 125 |
| 325–335 | 9 | 39 | 0 | 0 → 0 → 0 | 49 | 24 | 109 |
| 335–345 | 9 | 39 | 0 | 0 → 0 → 0 | 49 | 34 | 161 |
| 345–350 | 10 | 39 | 0 | 0 → 0 → 0 | 49 | 26 | 143 |
| 350–365 | 11 | 39 | 0 | 405 → 405 → 0 | 99 | 32 | 799 |
| 365–375 | 11 | 39 | 0 | 405 → 405 → 0 | 99 | 41 | 718 |
| 375–400 | 11 | 39 | 0 | 405 → 405 → 0 | 99 | 28 | 782 |
| 400–405 | 12 | 39 | 0 | 405 → 405 → 0 | 99 | 30 | 593 |
| 405–420 | 11 | 2,728 | 397 | 760 → 405 → 0 | 166 | 61 | 721 |
| 420–467 | 12 | 2,728 | 397 | 760 → 405 → 0 | 180 | 40 | 642 |
| 467–470 | 12 | 2,600 | 324 | 582 → 405 → 0 | 172 | 43 | 750 |
| 470–475 | 12 | 2,600 | 324 | 582 → 405 → 0 | 172 | 41 | 723 |
| 475–500 | 13 | 2,600 | 324 | 582 → 405 → 0 | 172 | 38 | 805 |
| 500–530 | 12 | 39 | 331 | 673 → 405 → 0 | 129 | 37 | 667 |
| 530–540 | 12 | 39 | 331 | 673 → 405 → 0 | 123 | 39 | 804 |
| 540–543 | 11 | 39 | 331 | 673 → 405 → 0 | 92 | 29 | 674 |
| 543–550 | 12 | 39 | 331 | 673 → 405 → 0 | 123 | 42 | 725 |
| 550–570 | 13 | 39 | 0 | 405 → 405 → 0 | 114 | 30 | 744 |
| 570–575 | 12 | 39 | 0 | 405 → 405 → 0 | 114 | 29 | 740 |
| 575–580 | 12 | 0 | 0 | 339 → 339 → 0 | 127 | 27 | 727 |
| 580–590 | 13 | 0 | 426 | 749 → 339 → 0 | 141 | 48 | 749 |
| 590–606 | 14 | 0 | 985 | 1,294 → 339 → 0 | 147 | 40 | 651 |
| 606–610 | 12 | 0 | 559 | 883 → 339 → 0 | 133 | 29 | 726 |
| 610–624 | 12 | 17,928 | 559 | 883 → 339 → 0 | 212 | 45 | 695 |
| 624–625 | 12 | 3,730 | 559 | 883 → 339 → 0 | 155 | 33 | 682 |
| 625–647 | 11 | 3,730 | 0 | 339 → 339 → 0 | 149 | 42 | 701 |
| 647–650 | 10 | 3,730 | 0 | 339 → 339 → 0 | 149 | 27 | 619 |
