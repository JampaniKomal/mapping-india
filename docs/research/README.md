# Facts collected for the map

Facts from old books, gathered in December 2026 to draw the borders and to test them. The map itself is made from [`data/`](../../data/); nothing here is shown on it directly.

**Who collected them.** AI assistants, working for Komal: a second Claude, and Google's Gemini (the files named `gemini`, and the lists of areas, disputed dates and events). They read scans and transcriptions of books whose text is free online, and the English Wikipedia.

## What is here

- **`facts/*_facts.csv`:** 73 tables with 1,999 facts, each in the same 13 columns: a place, where it is, from which year to which, who held it, how (capital, held, conquest, battle, border, vassal), the source and page, how sure, and a note with a short quote.
  - By time: `e0` 1-650, `e1` 650-1000, `e2` 1000-1300, `e3` 1300-1526, `e4` 1526-1707, `e5` 1707-1858, `e6` 1858-1947.
  - `round4` to `round49` cover places all over the subcontinent, mostly from the *Imperial Gazetteer* of 1908. The others are named after their book or subject.
- **`facts/`, the rest:** lists of the princely states with their areas in 1909, disputed dates with what each book says, and `events_sources.csv`: for most events a page that a program found for the same state and about the same year. Nobody has read those pages one by one, and some of them do not tell of the event itself.
- **`facts/overlord_link_pages.csv`:** 80 rows, nearly all from the 1908 *Imperial Gazetteer*, on who stood under whom between 1343 and 1822. Some verdicts were too harsh or too kind; what the map took is in [DECISIONS.md](../DECISIONS.md), 27 and 29 December. Its `page` is the number of the scan, not the printed page; the notes on the map give the printed one.
- **`facts/overlord_link_pages_2.csv`:** 51 more rows of the same kind, from 29 December, for the years from 1526 on. Here `page` is the printed page. `proposed_note` is what the collector suggested; the map often says it differently ([DECISIONS.md](../DECISIONS.md), 30 December).
- **`quotes/igi1908_page_numbers.md`:** how the pages were found for 406 notes that name the *Imperial Gazetteer*, and which notes still have none.
- **`quotes/igi1908_page_check.md`** and **`quotes/overlord_books_and_page_checks.md`:** a second Claude opened the scans of the pages named on 30 December, and says for each one whether it backs the note.
- **`quotes/`:** the lines as they stand in each book, with its address, so that a fact can be found again.

## Whose words they are

The quotes belong to the authors of the books and are not under this project's licences. Most come from books in the public domain. The lines from the English Wikipedia are under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Those from works still in copyright, such as Schwartzberg's atlas, are a few words long and are kept only so that a fact can be checked.

## How far to trust them

- **Every quote was looked up again** by a program in the lines copied from the books, and every Wikidata number was tested.
- **Every fact with a place and a year was held against the map.** 1,124 agreed and 294 did not. Each of those was read; most were raids, trading posts or years that say "about", and the rest led to corrections ([DECISIONS.md](../DECISIONS.md), 22 December).
- **No person has checked them line by line.** A fact here is a place to start, not a proof.
- In `e4`, `e5` and the European tables, `high` means that one book says it plainly, not that two agree.
- "Aurangzib vol. 4" in the Gemini files is really volume 5.
