# Decisions log

Every choice we make about Mapping India goes here: what was asked, the options, what was picked, what was **not** picked, and why. The newest entries are at the top. The plan (`docs/PLAN.md`) says what to do next; this file says why things are the way they are, so nobody has to ask the same question twice.

"Komal" is the owner and decides. "Claude" is the AI assistant that writes most of the code under Komal's direction. "Delegated" means Komal asked Claude to decide.

---

## 1 Jan 2027: every page number compared with its book

Komal asked for unused time to go into the map. What to do with it was delegated. The plan says that checking the drafts against their sources counts most, so Claude compared every page a note names with the text of that page.

- **3,509 page citations** were looked up in the book texts on the laptop: do the names and years of the note stand on the page? A script sorted them, and the ones it was unsure of were read one by one. 216 more name a book whose text is not here.
- **Nearly all of them hold.** Most of the doubtful ones were faults of the scans: lost page numbers and misread names.
- **25 borders and links were put right:** a better page (Gwadar, Halebid, Herat, the Tarai given back in 1860), a second book (Cooch Behar, the Cholas after 949, Banavasi), or a label where the page backs only the kingdom and not the border (Kamarupa, Warangal). So 73 borders have no page for the whole border, not 69.
- **Where a book disagrees, the note now says so:** Kota from about 1625 and not 1631, Herat in 1380 and not 1381, Banavasi in 1302.
- **Then the years.** Where a note gives a year and the page it names has another one for the same event, the note now says what the book has: 35 more notes, such as Multan lost in 1525 and not 1528, or Bikaner taken in 1541 and not 1542. Most differ by a year or two.
- **The areas of 1909** were compared too, and no wrong one was found. The table in volume 4 cannot be read in the scan, so the states' own articles were used.
- **No border and no year moved.**

## 31 Dec 2026, second part: visits are counted, for those who say yes

Komal has Google Analytics on other pages (LINITE and the portfolio) and asked whether the map can have it too. How was delegated.

- **It uses the measurement ID those pages have.** The map stands in the same reports as "Mapping India". No new account was needed.
- **It asks first.** The title card has one line: "May Google Analytics count your visit, with cookies?", with Yes, No, and what it sees. The About box promised no cookies and no followers. That still holds for everybody who has not said yes.
- **Not picked: counting everybody without asking.** It would show more visits, but it breaks that promise, and many countries want a yes before such cookies.
- **Not picked: Google Analytics without cookies.** Google's script has no setting for it. With the consent switched off it sends reports that hardly appear anywhere for a small site.
- **The numbers will be too low,** since many visitors never answer. They show the trend, not the total.
- **Google's script runs in a page of its own** (`web/count.html`), unseen. On the map itself it would also report the links people click, and those hold the year, the state and what was typed into the border editor. Tried with the real script, its reports to Google stopped and read: one page view, with the address of the front page and nothing about the map.
- **A no is kept, and a yes can be taken back** in the About box, which also deletes the two cookies. Browsers that send "do not track" are never asked.
- **Copies and tests do not count:** only the published address asks.
- **The browser check has a tenth visit** for all of this. The About box and SECURITY.md say it in plain words.

## 31 Dec 2026: the pages of 30 December read again, and better notes

A second Claude (Claude Duet) opened the scanned page of the *Imperial Gazetteer* for the notes that had got a page on 30 December. Claude checked its changes against the book texts on the laptop and took them all.

- **23 page numbers were corrected or widened,** and three links or borders got a book: Gersoppa and the Pandyas under Vijayanagara, and Kurnool.
- **Volume 7 it could not open.** Claude looked the pages up in the text of that volume: 16 stand as they were, and five could not be settled (p.32 Songadh, p.121 Bastar, p.148 Belgaum, p.162 Bellary, p.214 Bengal), mostly because the page marks are missing there.
- **56 notes were made better** where Duet found a page weak or the book different: a page that says it more plainly, or a short sentence on what the book has. Examples: Porbandar's agreement of 5 December 1809 (Aitchison); Gwalior taken by Iltutmish in 1232 and by the Tomaras about 1398 (Cambridge History); Kahlur's move to Bilaspur in 1654 (Hutchison and Vogel).
- **15 pages now say which part of their note they back,** such as "(for Lahore: ...)", where they stood for the whole border before. So 69 borders have no page for the whole border, not 55.
- **No border and no year moved.** Where a book gives another year, the note says so.

## 30 Dec 2026, fifth part: "Add a missing state" on empty land

The button stood only at the end of the list of states: in 1450 that is after 114 names. Claude proposed to show it on empty land too, and Komal said yes. How it works was delegated.

- **Click land where no state is drawn:** the card of the place says "No state is mapped here in 1750 CE", and now **Add a missing state** stands next to it. The editor opens with that piece of land already in, and the year filled in.
- **Not where the frontier rule speaks:** Aksai Chin and the Shaksgam valley from 1800, land that may not be shown under Tibet or Nepal, and Chumbi from 1792. The card there says only that no state is mapped.
- **Not beyond the subcontinent:** Khurasan, Transoxiana, eastern Persia, the Tarim basin, Tibet, Siam and Yunnan. The map shows only the states that reached out of the subcontinent or into it, and does not follow who else held these lands.
- **The end of the list keeps its button,** for a state that is missing where the map shows another one.
- **The browser check has a ninth visit:** a tap on Swat in 1750 on a phone, from the card to the editor.
- **The test picture of 1605 was saved again:** it still had the overlords as they were before 29 December (Cooch Behar, Partabgarh, Chanda).

## 30 Dec 2026, fourth part: "Add a state" followed to the end

The way from **Add a missing state** on the map to the finished state was tried from one end to the other, with an invented state on a copy of the data. Nothing of it was sent to GitHub, so that no test stands among the real suggestions.

- **It works:** the form comes out right, the robot makes the file, takes the land from Delhi and Vijayanagara in those years, and says what is left to do by hand (a summary, the capital, the overlord, a shorter name). With those added, the checks pass and the state stands on the map with its card.
- **One fault, repaired:** what the source says was written twice into the note of a new state. The unit tests had not looked at the note; now one does.
- **The browser check has an eighth visit:** a state the map does not have, from the end of the list to the form.
- **Not tried:** sending the form on GitHub's own page, and the robot there with a new state. With a border both worked on 25 December.
- **[WEAK_SPOTS.md](WEAK_SPOTS.md) brought up to date:** the sentence about "about 180 notes" is gone, since most of them have a page for the whole border now; Skardu in 1637 has a book (Saksena 1958).

## 30 Dec 2026, third part: pages for the borders that had none

274 borders had no page for the whole border: 225 named a page about one town only, 15 a book without a page, and 34 no book. Claude looked all of them up in the book texts on the laptop. **219 now name a page, and 55 stay without one.** No border and no year moved; only notes changed.

- **217 were looked up and written in; 2 had a page all along.** Mirashi numbers his introduction in small Roman figures ("p.lxxi"), and the count did not read those. Now it does.
- **The page stands right after what the book says.** Where the book only supports a part of the note, or a near year, a short sentence says what the book has.
- **"(for a town: ...)" was taken out** where it repeated the page that now stands for the whole border.
- **The books differ, and the map stays as it is; the note tells it:**
  - Palas and Senas: Smith has Vijayasena take north Bengal about 1119 and Ray about 1130 (map 1150). Ray has the Gahadavalas press on into Magadha until about 1180 (map: Patna back with the Palas in 1146).
  - Kamarupa: Ray puts Brahmapala about 1000 (map 900).
  - Chera: Sewell puts Sthanu Ravi about 900 and is not sure of it (map 844).
  - Ghazni: Nandana falls in 1013 (map 1014), and Hansi on 1 January 1038 (note 1037).
  - Bengal: Mahmud Shah takes the throne in 1442 (map 1436), and the Abyssinian officers rule from 1486 (note 1487).
  - Kashmir: Shihabuddin reigns 1359-78 (note about 1354-73).
  - Orissa: its kings hold Kondavidu from about 1420, says Sewell (map 1453-54).
  - Marwar goes back to Udai Singh about 1581 (map August 1583).
  - Ahmadnagar city is given up in 1616 (map 1617).
  - Kota becomes a state of its own about 1625, under Jahangir (map 1631, under Shah Jahan).
  - Gingee falls to Bijapur on 17 December 1649, says Sarkar (note: end of 1648).
  - Mysore reaches Hassan and Salem already under Dodda Deva Raja, 1659-72 (map 1690-94).
  - Awadh: Saadat Khan about 1724 (map 1722); Benares under him from about 1722 (map 1728).
  - Sirhind falls to the Sikhs in 1763 (map 1764), Multan goes back to the Afghans in 1779 (map 1780), and Attock is lost in 1812 (map 1813).
  - Nagar Haveli: Danvers dates the treaty 6 January 1780 (map 1783).
- **Why the map stays:** the same reason as in the second part, below. These borders rest on other books or articles too, and one line in one book is not enough to move them.
- **Looked for and not found, 55.** 43 keep their page about one town, and 12 give none. They are mostly small changes that the old books pass over: the first Palas, the Orissa kings before 1490, the nayaks after 1530, Nagar Haveli and Gwalior in the 1740s and 1750s.

---

## 30 Dec 2026, second part: pages for the rest of the Gazetteer notes

After Claude Duet's 406 notes, 161 were left that name the *Imperial Gazetteer* without a page and should have one. Claude looked them all up in the book texts on the laptop. **151 now name the page, and 10 stay without one.** No border and no year moved; only notes changed.

- **274 borders are now without a page for the whole border,** down from 403.
- **The page stands next to what the book says.** Where a note says more than the book, the extra words stand outside the reference.
- **Notes that claimed too much, reworded:**
  - Western Ganga under the Western Chalukyas: the note said the Gazetteer counts them "as always under the kings of the western Deccan". It does not say how far they obeyed the new dynasty.
  - Ratanpur: the loss of its eastern lands to Orissa is not in the Gazetteer's article on Bilaspur, and the note no longer says so.
- **The Gazetteer differs, and the map stays as it is; the note tells it:**
  - Quetta: the map has most of it lost to Nadir Shah about 1740; the book has Nadir Shah giving it to the Brahuis, the khan's people.
  - Karur goes to Mysore late in the 17th century (map 1736).
  - Cawnpore is under the nawab of Farrukhabad from 1738 to 1754, and with Awadh from 1773 (map: Awadh from 1736).
  - Benares is with the nawab of Awadh about 1722 (map 1728).
  - The Raipur branch splits off about the year 1000 (map 1400).
  - Sindhia's Marathas take Champaner and Dohad in the middle of the 18th century (map 1723).
  - Tonk goes to Jaipur in 1707 (map 1740), and Sambhar is in the emperors' hands until about 1750 (map 1535).
  - Alwar goes to Bharatpur in 1761 (map 1756). Mathura was already among the lands of Suraj Mal's father (map 1753).
  - Marwar rules Ajmer from 1731 (map 1743).
  - Satara falls to the Mughals in 1700, and Panhala is lost again in 1701 (map: the Marathas have both back in 1706).
  - Kolar passes through two more hands before Haidar Ali gets it in 1761 (map: Marathas from 1757).
  - Partabgarh begins with Bika, who left Mewar in 1553 (map 1425).
  - The Mughals invade Tripura in 1620 and annex its plains only in 1733 (the note has 1618 and the 17th century).
  - Akbar took ten forts from the Gond kings of Garha-Mandla; the book says so of the country that later became Bhopal.
- **Why the map stays:** one short line in an article about a town is not enough to move a border that rests on other books or articles too. The differences are listed here so that somebody with a newer book can settle them.
- **Looked for and not found, 10:** Chilas and Yasin (1893), Jawhar (1818), eastern Kathiawar (1414), Basavapatna (1724), Nagar Haveli (1740 and 1783), the Gwalior country (two notes, 1755), Kalat-i-Ghilzai (1709), Gadag and Badami (1787). Another 18 notes need no page: they only say how a state is drawn.

---

## 30 Dec 2026: Claude Duet's page numbers, and the links from 1526 on

A second Claude, Claude Duet, left four branches on GitHub. One added page numbers to 406 notes that named the *Imperial Gazetteer* without a page. The other three proposed book pages for 51 of the links that rested on Wikipedia's word alone. Claude looked the pages up in the book texts on the laptop before taking anything. No border moved.

- **Page numbers: all 406 taken, a few corrected.** Kachari's Khaspur is on p.33 of volume 6, not p.30, and Kalat's treaty of 1876 on p.280 of the same volume. In five notes (Mysore, Hyderabad, the Bahmanis, Kachari, Kawardha) the page stood next to something it does not say, and was moved or the note was reworded. 403 borders are now without a page for the whole border, down from 588.
- **Notes that were wrong or broken:**
  - Malerkotla was called "a Mughal jagir of the 15th century"; there were no Mughals in India then. Maler was founded in 1466, and the family served the Mughals later.
  - The Peshwa invaded Mandla in 1742 and took a yearly payment. The Gazetteer does not say on that page that he killed the king, so the note no longer says it.
  - Kalat had half a sentence left over.
- **Links: 41 more name a book,** from Duet's lists and from Claude's own search in Gait, Hutchison and Vogel, Danvers, Tennent, Grant Duff, Francis and others. **56 of 1,099 links now rest on Wikipedia alone,** down from 97.
- **Two links got new years.** Cochin paid Mysore from 1776, not 1773; the Dutch link before it now runs to 1776. Nagod stood under Panna only from 1807 to 1809: the British put it in Panna's grant and then gave it one of its own, because it had been independent before. The map had it under Panna from 1731.
- **Kept, though a book is in doubt; the note tells it:**
  - Chamba under the Sikhs. Hutchison and Vogel say Ranjit Singh made it subject in 1809; the Gazetteer says it "escaped almost unscathed".
  - Manipur under Burma. The book tells of invasions, with quiet years between them.
  - Madurai, Gingee and Thanjavur under Vijayanagara until the 1640s. The South Arcot gazetteer has them free soon after 1565; Sewell has Madurai free by about 1636.
  - Jaintia under the Ahoms and under the Company. The books name no tribute.
  - Tripura under the Company, and Jeypore under it. The books do not give the years 1761 and 1766.
- **Looked up and left on Wikipedia alone, 19 from 1526 on:** Alwar, Bariya, Chanderi and Shahpura under Sindhia; Banswara and Madurai under the Mughals; Chotanagpur and Khurda under Bengal; Pudukkottai, Ramnad and Sivaganga under the Carnatic; Jeypore under Golconda and Hyderabad; Datia, Gersoppa, Kharan, Khaspur, Lohani Bihar and Mustang. With the 37 from before 1526 that makes the 56.
- **Small differences, map unchanged:**
  - The Gazetteer has Yanam taken by the French in 1750 and ceded two years later; the map says 1723, and the note now tells both.
  - Other years in the Gazetteer: the line of Chitradurga in the 15th century (map 1588); the Raipur branch about 1000 (map 1400); Rajahmundry taken in 1512 (map 1515); the grant south of the Bhima in 1720 (map 1719); the Peshwa's post in Malwa about 1743 (map 1741); the last siege of the Thanjavur Nayaks in 1662 (map 1673).
  - It calls the Kullu raja who took Lahul Budh Singh, not Bidhi Singh. Its "1776" for Haidar Ali's conquest of Malabar is a misprint for 1766.
- **Still without a page:** 179 notes that name the Gazetteer; 18 of them need none.
- **Where Duet's work is kept:** its 57 small files on the page numbers became one, [quotes/igi1908_page_numbers.md](research/quotes/igi1908_page_numbers.md). The three lists of links became [facts/overlord_link_pages_2.csv](research/facts/overlord_link_pages_2.csv), with the quotes beside them. The branches were then deleted, so that only `main` is left.

---

## 29 Dec 2026, sixth part: the states under the Durranis

The last five links to the Durrani kings of Kabul that rested on Wikipedia's word alone now name a book page: Bahawalpur, Kalat, Khairpur, Sindh under the Talpurs, and Ladakh. No border moved.

- **Sindh and Khairpur: 1813, not 1809.** The Gazetteer says the Mirs paid tribute, not very regularly, until about 1813, when the troubles in Kabul let them hold it back. Another volume (5, p.36) says Sindh was lost to the Durranis before 1793; the map follows the account of Sindh itself.
- **Kalat stays at 1747-1818,** though the Gazetteer has it own the rulers of Afghanistan as overlords as late as 1838. From 1818 Afghanistan was split between several rulers, and the book does not say which of them Kalat owned. The note tells of 1838.
- **Ladakh:** the books speak of tribute to the governor of Kashmir from the late 17th century on, and not of the Afghan governors by name. The note says so.
- **Now 97 of 1,099 links rest on Wikipedia alone,** down from 102.

---

## 29 Dec 2026, fifth part: the links before 1526

Claude looked in the old books for the 128 links before 1526 that rested on Wikipedia's word alone. For 91 of them the note now names a book page. No border moved, and one state's links got new years.

- **Kherla: new years.** Haig says its raja submitted to the Bahmanis in 1399, and that Malwa made him swear allegiance in 1422. The map had only Malwa, from 1433. It now has the Bahmanis 1399-1422 and Malwa 1422-1467.
- **A book page is not always a yes.** Some links are kept on Wikipedia's word although the book is in doubt, says less, or says otherwise, and the note tells it. The clearest cases: Jammu under the Khokhars, Sirohi under Mewar, Tirhut's Oiniwar family under Delhi, Guge under Ladakh, the Banas under the Rashtrakutas, the Takka ruler and the Kalachuris of Tripuri under the Pratiharas, and Barappa of Lata under the Western Chalukyas.
- **Years that differ, and stay:** Gujarat is free of Delhi from 1396 in Haig; the map waits for the title of sultan in 1407. The Velanati Chodas are back with the Cholas by 1127 in Sewell; the map says 1133. Sturrock puts Vijayanagara on the Canara coast by 1336; the map says 1346. Ahmadnagar's hold on Baglan was short in the Gazetteer; the map gives it 1499-1526.
- **The Gurjaras of Lata:** their own records name no overlord. The link to the Chalukyas stays, and the note says so.
- **Looked up and left on Wikipedia alone: 37.** Among them are Arakan under Bengal, Ladakh and Baltistan under Kashmir, Kashmir under the Mongols, the Alupas under the Hoysalas, and the Pandyas under Vijayanagara. Claude found no passage in the books at hand that is clear enough to name.
- **Now 102 of 1,099 links rest on Wikipedia alone,** down from 193 of 1,098.

---

## 29 Dec 2026, fourth part: the Maratha links

Claude looked in the old books for the 13 states that stood under the Marathas on Wikipedia's word alone, and for a few beside them under Nagpur and Satara. Nineteen links now name a book page. No year and no border moved.

- **Twelve of the 13 Maratha links have a book:** Banda, Baroda, Chanda, Gwalior, Jaitpur, Khurda, Nagpur, Narsinghgarh, Rajgarh, Ratlam, Sailana and Savantvadi. **Datia (1735) has none.** The Gazetteer says only that the Marathas began to invade Bundelkhand in those years.
- **Also done:** Khurda under Nagpur and under the British; Kanker, Kawardha and Nandgaon under Nagpur; Jath and Phaltan under Satara.
- **Jaitpur:** the books call its raja a sworn ally of the Peshwa and name no tribute. The link stays, on Wikipedia's word, and the note says so.
- **Rajgarh and Narsinghgarh:** Aitchison puts their submission at about 1770. The Peshwa's generals took dues in Malwa from 1724 and had shared out nearly all of it by 1745, so the map keeps 1732, and the notes tell both.
- **Sailana:** the book speaks of Malwa as a whole, not of Sailana alone, and the note says so.
- **Gwalior:** the treaty of 1782 names Sindhia as an independent chief and not as the Peshwa's vassal. That was the British view of him; the map keeps the link to 1802, and the note tells of the treaty.
- **Savantvadi, 1707:** the Gazetteer has its chief on King Shahu's side, Grant Duff on the side of Shahu's rival. The note tells both.
- **Kanker** paid Nagpur only from 1818 to 1823. The link runs to 1853, since the state still stood under Nagpur.
- **Looked up and left on Wikipedia alone:** Datia, and under Sindhia Alwar, Bariya, Chanderi and Shahpura. Claude found no tribute from them named in the books at hand.
- **Aitchison's volume 4** now has its link in the list of works.
- **Now 193 of 1,098 links rest on Wikipedia alone,** down from 212.

---

## 29 Dec 2026, third part: the fonts, kept for a visit without a network

- **GitHub's check failed once on the visit without a network:** on a slow machine the network went before the text font was saved. Such a visitor would have read the map in a plain system font. The two fonts and their style sheet are now on the list of files the first visit keeps. Every visit fetches them anyway, so it costs next to nothing.

---

## 29 Dec 2026, second part: the last Mughal links

Claude looked in the old books for the states that stood under the Mughals on Wikipedia's word alone, and for Delhi under Timur's son. Nineteen links now name a book page, one is gone, and three stay as they were.

- **Three first years moved.** Deogarh paid from 1637, not 1616: Sarkar says it had sent nothing to Delhi before a Mughal army stormed Nagpur. Chanda's yearly tribute was fixed in 1667; nothing we could read supports 1596. Ladakh is under the Mughals from 1665, when Aurangzeb heard that its king accepted him.
- **One link removed:** Deogarh under the Mughals, 1707-1724. Sarkar says Aurangzeb could not subdue Bakht Buland, and his heirs still less. From 1700 the map shows Deogarh as free.
- **Ladakh: the books disagree on when the tribute began.** Francke puts the war and the treaty under Shah Jahan, Cunningham in 1686-88. Sarkar, from the Persian chronicles, has the king submit by 1665 and Mughal troops help him in 1683. The map follows Sarkar.
- **Savantvadi, 1689-1707:** the Gazetteer has its chief helping the Mughals, Grant Duff has the family on the Maratha side whenever it could be. The link stays, and the note tells both.
- **Dhrol:** the book speaks of the whole of Kathiawar, not of Dhrol alone, and the note says so.
- **Cooch Behar, 1711:** the book has a treaty over land and does not speak of tribute. The link stays as it was, and the note says only what the book does.
- **Still on Wikipedia alone:** Banswara (1577), Madurai (1707) and the Lohanis of Bihar (1529). The books we have say nothing clear on them.
- **One more work in the list:** volume 3 of Sarkar's *History of Aurangzib*, free online.
- **Now 212 of 1,098 links rest on Wikipedia alone,** down from 232.

---

## 29 Dec 2026: 41 more overlords from books

The second Claude's last pack named pages for 41 links between a state and its overlord, most of them states under the Mughals. Claude looked each one up in the old books before anything went in. All 41 links stay, and each now names a book page beside Wikipedia.

- **Seven that the pack called unsupported are real.** It had looked mostly in the Gazetteer. Fuller histories tell of them: Irvine for Panna and Kota, Banerji and Beni Prasad for Khurda, Beni Prasad for Kishtwar, Sarkar for Savantvadi under Bijapur, Duff and Haig for the Arghuns. For Dholpur it had looked at the wrong place: before 1784 that family ruled Gohad.
- **Two first years moved.** Cooch Behar accepted the Mughals in 1596, not 1609 (Gait). Partabgarh was recognised by Shah Jahan about 1634; nothing we could read supports 1577.
- **Kept, though the pack or a book has another year:** Awadh from 1722 (Irvine gives the month; the Gazetteer's 1724 is late), Kota under the Marathas from 1738 (Tod has the tribute begin about 1749), Jaisalmer from about 1570 (Tod calls the ruler of about 1651 the first to hold it as a fief). The notes on Kota and Jaisalmer tell both. Kalhora's link starts with its first border in 1708, and the note gives the Gazetteer's 1701.
- **Savantvadi under Bijapur:** Sarkar calls its chief a loyal vassal about 1660, the Gazetteer says the land was free by 1640. The map follows Sarkar, and the note tells both.
- **First years still without a book:** Dungarpur (1577) and Khandesh (1577). The books prove the tie, not the year, and the Dungarpur note says so.
- **Two new works in the list:** Irvine's *Later Mughals* and Grant Duff's *History of the Mahrattas*, both free online.
- **Now 232 of 1,099 links rest on Wikipedia alone,** down from 273.

---

## 27 Dec 2026: books in place of Wikipedia

Two helpers brought work on the same day: Antigravity a branch with books for the last nine borders that had only Wikipedia, and a second Claude a pack with pages of the *Imperial Gazetteer* for 37 links between a state and its overlord. Claude read both against the books before anything went in.

- **The nine borders: taken, with corrections.** The seven works are real and say what the notes say, but for three things. The founding of the Kidarite state was given to the wrong scholars. For the Kongu Cheras the note left out that the book gives most of Kongu to the Gangas. And the plain sentences for a visitor (Herat stays Persian, Mustang is gone) had been lost among the details. All nine stay `low`: one book is not enough for more.
- **Where the book and the map differ, the note says so.** Khan dates the Devas from the late 7th century; the map keeps 750 to 850, and gives his dates beside it.
- **The pack: better pages where there were any.** It used one general page on Kathiawar for 14 states. Most of them have an article of their own that names the tribute, so the notes cite that too. With the books open, more links of the same kind were done: 60 in all.
- **Not used:** the pack's pages for Shahpura, Jaitpur and the first years of Sailana. They do not name an overlord of that state. Those links still rest on Wikipedia.
- **Cambay:** the Peshwa's claim to tribute passed to the British by the treaty of Bassein in 1802, so his part now ends then, not in 1818.
- **Radhanpur** held its land for service with horse and foot, not for tribute, so it is now a vassal of Baroda. The pack would have it begin in 1813; Aitchison shows the tie is older, and 1766 stays.
- **Kolaba, 1713:** one volume of the Gazetteer says that Kanhoji Angre joined Shahu and, elsewhere, that he broke with him. The map keeps the first, as before, and the note tells both.
- **Links to books:** Adhikary (1988) has no link, because the scan online does not look like the publisher's own; the UNESCO history links to UNESCO.

---

## 25 Dec 2026, fourth part: which Patna?

- **The editor's name field knew only the map's own names.** "Patna" gave Patna State in Orissa, not the city in Bihar, which the map calls Pataliputra. Now the list also has the names of today (Mumbai, Patna), and where two places share a name each carries its region: "Patna (Bihar)", "Hyderabad (Deccan)". A name that could be two places picks neither and asks to choose from the list.
- **"Add a state" was tried on the live map** up to GitHub's filled-in form. It was not sent, so that no test stands among the real suggestions.

---

## 25 Dec 2026, third part: version 1.0, without Zenodo

- **Version 1.0.0 is a plain GitHub release.** Until now the plan was to connect Zenodo first, for a DOI (a lasting number that scholars cite). That needs an account at one more site. GitHub's **Cite this repository** gives a citation without it, and a later release can still get a DOI.
- **Komal looked at the map on a real phone:** fine.

---

## 25 Dec 2026, second part: the map is public

Komal left the decision to Claude, and Claude decided to open it the same day.

- **Why now:** all that could be tested in private had been tested, and what was left (the address, the forms, a phone) can only be tested on the open map. A last search through every old version, every commit message and the robots' logs found nothing private.
- **Set up:** the site publishes itself after each merge; `main` takes no force push and no deletion, and changes come as pull requests with green checks (the owner may pass this); private reports of weaknesses, alerts for unsafe packages, and a guard against secrets in a push are on.
- **Tested on the live address:** the same seven visits as before each publishing (`npm run smoke -- https://jampanikomal.github.io/mapping-india`), and one suggestion from the editor on the map to the merge, a real one again: the pages for Herat and Kandahar, 1588 to 1594.
- **Found and mended: words that vanish.** When a link fills in a large box of a GitHub form, what a person then types into that box jumps back to the old text, without a word. Small fields and empty boxes are fine. "Report a mistake" did just this with the box for what is wrong, so every report would have lost its text. It now fills one-line fields only, a test holds it to that, and the editor and the forms say where to make a change.
- **Not done yet:** a real phone, Firefox and Safari, "Add a state" from the live map, and version 1.0 with its Zenodo number ([PLAN.md](PLAN.md)).

---

## 25 Dec 2026: the rehearsal on GitHub

Komal turned the key for a trial run while the repository is private: Actions on, seven labels, one suggestion from the issue to the merge, one run of **Publish site**.

- **The suggestion was a real one,** so that nothing invented stays in the history: Persia at Herat, 1598 to 1621, rested on Wikipedia alone. Beni Prasad (1922, p.160) names the shah's governors at Herat, Farah and Seistan in 1606, and Sykes (1915, vol. 2 p.258) has the victory near Herat. The land stays; the border goes from `low` to `medium`.
- **What worked:** a mistake in the list of land got a comment that says what is wrong; the corrected issue became a pull request in half a minute; a person's work on its branch was not overwritten when the label was put on again; the merge closed the issue. All checks pass on GitHub's machines in about two minutes, and the pictures before and after are drawn as they are here.
- **What did not:** the check that the robot started itself was green, but the pull request said "no checks". GitHub does not count such a run there. It now holds back the pull request's own check until a maintainer lets it start, and that one counts. So the robot no longer starts a second one, and it needs one permission less.
- **Publish site** built, tested and packed everything in six minutes. Only the last job failed, as expected: a private repository has no address.
- **No test pictures made on GitHub's machine, for now.** They would add about 13 MB to the history at each renewal, a day after it was cleaned of them. The browser visits and the pictures of each pull request cover the same ground.
- **Not rehearsed:** the form filled in on GitHub's own page (the issue was sent with the same text by command), "Add a state" on GitHub, the robot after this repair, and the address itself. The entry above says how that went on the live map.

---

## 24 Dec 2026, fourth part: a clean history (Komal's call)

Before going public, Komal asked for a backup with everything in it and a cleaned repository.

- **Taken out of the old versions:** personal notes about the use of the project, the working papers that the assistants wrote for each other, and old test pictures. The history went from 85 to 62 commits: the 23 that are gone had changed nothing else. A download is about 31 MB instead of about 160.
- **Kept:** every version of the data, the code and the site, the dates, and who helped with each commit (Claude and Gemini). Today's files did not change, except for the commit names in this log: names of commits are made from their contents, so they are all new.
- **The full history** is in a private repository and in a file on Komal's laptop. The names of Antigravity's branches in one old commit message belong to that backup.
- Not chosen: overwriting the old repository. GitHub can go on showing an overwritten version to anyone who has its address, so the clean history got a new repository.

---

## 24 Dec 2026, third part: the second score, and the repairs after it (Claude's calls, delegated)

Three fresh copies of Claude scored the repository a second time. They are not people, and one of them came across the first scores by accident, so the numbers only show where work was left. The repairs below came after the second score; nobody has scored them.

| Part | First score out of 10 | Second score |
| --- | --- | --- |
| README and first impression | 7 | 8 |
| Guides and records | 5 | 7 |
| How a suggestion becomes a change | 6 | 6.5 |
| The code | 7 | 8 |
| Tests and checks | 6.5 | 7 |
| Security and privacy | 7 | 9 |
| Licences and wording | 6.5 | 7 |
| The data | 6.5 | 8 |
| The history | 7.5 | 8.5 |
| The site | 7 | 8 |

### The way things work

- **The site could not have been published.** The last browser check in `publish.yml` runs after the page for every decade is made, and there it always failed: a page in a folder of its own looked for its files in that folder. Every page now says where the site begins. The steps were then run here in the order of `publish.yml`, and all pass. On GitHub's own machine nothing has run yet.
- **The robot that makes pull requests** no longer overwrites a branch that a person has worked on, finds its own pull request by number, and leaves the forks of others alone.
- **The data check is stricter:** hidden signs in a text, a name with accents, longitude and latitude swapped, and a border more than two years newer than its newest book (unless it is `low`) are errors now. The layout check runs last and prints the line as it should read, so that somebody who edits on GitHub can paste it.
- **`npm run numbers`** compares every count in the guides with the data and corrects it. On its first run 21 were out of date. An old count fails no pull request; a sentence rewritten without telling the command does.
- **The forms** now explain high, medium and low as the [drawing standard](AUTHORING_BRIEF.md) does. Before, two books that agree were enough for `high`, whatever they said.
- **A page that was read for one town only** stands apart from the sentence in the state's card: "Read for Daulatabad only: ...". Before, it looked like proof of the whole sentence.
- Not chosen: a Content-Security-Policy, the browser's own list of what a page may load. A mistake in it would break the map in browsers we cannot try here.

### The data

- **45 princely states change at their treaty with the British.** Before, one border mostly ran from the 18th century, or even earlier, up to 1948, although much less is known from the time before the treaty. Now the first part is less certain than the second.
- **Corrected:** the Raichur Doab is Bahmani until 1490; Rangpur passes from the Bhuyans to the Koch kings and only then to the Mughals, who held it from 1661 (the books say "annexed" for 1584, but only in name); Tenkasi belongs to the last Pandyas until 1617; Nawanagar comes under the British in 1807.
- **One spelling for each place** in all notes (Benares, Poona, Dacca, Trichinopoly and others), as [POLICY.md](POLICY.md#names-and-words) asks.
- **The line of 1914.** The caption says that China did not sign the Simla convention. The note now says that the treaty volume of 1929 does not print the line itself, and that the line rests on Wikipedia here.
- **Page numbers.** A program compared 2,497 page references with the texts of the books. For 206 it found none of the note's names on the page or beside it. 48 of these cite one long table that the scan garbles. For the others I looked at what the cited page is about, and read the passage where it did not seem to fit: most pages were right and only badly scanned. 22 borders got a better page. All other references were compared by the program only. (The message of commit `da94d27` says that the 170 worst were "looked at one by one". At that moment it was 44; the rest followed after it.)

---

## 24 Dec 2026: the check before going public, second half (Claude's calls, delegated)

### Documents: fewer, shorter, and only what a reader needs

- **Out of the repository:** the briefs, handoffs, reviews and drafts that the assistants had written for each other (73 files), and the four old experiments in `spikes/` (20 files). They were working papers, and nobody who comes to read the map or to help with it needs them.
- **Kept, in one place:** the facts collected from old books and the lines they were taken from, now in [research/](research/README.md) with a page that says who collected them, how they were checked, and how far to trust them.
- **The plan is one page** ([PLAN.md](PLAN.md)): where we are, the list for the day the map goes public, and what comes after. The first decisions moved from it into this file, at the end.
- **The rules are one page** ([POLICY.md](POLICY.md)) in place of a long memo: what the map never shows, the frontier rule, what may be traced, and the rules for names. It says plainly that the frontier rule is a caution and not a finding, and which way it leans.
- **How the site is built, and why,** is one page too ([SITE.md](SITE.md)).
- **[SECURITY.md](../SECURITY.md)** says how to report a weakness without telling everybody.
- **Said truthfully:** most borders also use the English Wikipedia for facts and dates, not only the books. No outside review stood behind the first version, so every border is a draft.
- Not chosen: keeping every working paper in view. Openness is this file and the sources of each border; a stranger should not have to dig through two hundred files to find them.

### How a suggestion becomes a change

- **An approved suggestion no longer wipes what the border said.** Until today the new border replaced the old one, with its note, its sources, its name and its dating. Now the old border keeps all of that and only its land changes; the new source and what it says are added. Years without a border get a new one.
- **The pull request says what a reviewer has to look at:** what stays, what is new, who loses land, what has to be added by hand (for a new state: summary, capital, overlord), and three boxes to tick before merging. The proposer's own words stand there between backticks, so they can call nobody and pass for nobody's.
- **Told apart:** a proposal that cannot be used gets the reason as a comment; a fault of ours gets another comment, with a link to the log. Taking the label `approved` off and putting it on again makes the pull request anew.
- **The three workflows** name every action by the exact commit of its release, install packages without running their scripts, and give the token only to the steps that need it. They have been tried on a copy with a stand-in for GitHub, not on GitHub itself, where Actions are still off.

### The data check

- Stricter: years outside 1 to 1947, a field nobody knows ("did you mean"), the same event twice, a border without a note, a circle of overlords, and names that Windows cannot store are now errors; two neighbours in nearly the same colour give a warning. A file that cannot be read is named once, and nothing else is blamed on it. In the real data none of this was wrong.
- Every rule has a test with a wrong value. The new tests found a fault in the new circle check itself before it was used.
- **A small browser check** (`npm run smoke`) opens the built site and tries what a visitor does, also on a phone and without a network. It runs on every pull request, before the pictures.
- A wrong address now shows a page of our own; a single year in the address (`/1526/`) opens the map at that year.

### The data, after four reviews

Four reviewers, all fresh copies of Claude and none of them a person, read the data against the books. What came of it:

- **Seven new states:** Samatata, Davaka, Kartripura and the Madrakas (named on Samudragupta's pillar), the Tamil kings of Anuradhapura (436-463), Bishnupur (1582-1715), and the Japanese occupation of Burma and the Andaman and Nicobar islands (1942-1945). Before, the map showed Burma as British through the war.
- **Corrected:** who stood under the Mughals in the Punjab hills, Herat between Persians, Uzbeks and Mughals, Ajmer from 1470, Burhanpur under Gwalior until 1860, Chanderi apart from Orchha from 1680, Negombo between Dutch and Portuguese, and about 250 notes and summaries that said more than their book does.
- **Very long borders.** A border that did not change for 250 years or more mostly means that nothing is recorded. 23 of these are now `low`. 17 others belong to states that lived on to 1948; they are cut at their treaty with the British, because what is known before and after it differs.
- **`high` needs a page.** 120 borders were marked `high` although their note gave no page for the border itself. They are `medium` now.
- **Capitals.** Where a book names only one seat, it is shown for the whole time of the state. Not chosen: leaving the capital out, because then the map would hide something the book does say.
- **Rough years** of twelve captions are shown as "c. 750".
- **The data check now asks for all this:** a note that says something and stands alone, a page for `high`, no 250 quiet years without `low`, an overlord who is on the map for the whole period.
- **Books in several volumes** have an address for each volume. Each address was opened once; one scan was left out because its page numbers differ from ours.
- **For others to use:** [data/README.md](../data/README.md) explains every file and field, and `scripts/export.mjs` saves one year as GeoJSON.
- Not chosen: the Maghas of Kaushambi, whose years and land we could not settle.

### What the site says about itself

- **Empty land.** The site said that empty land means "no state is known to have held it". Two reviewers showed that this is not true everywhere: Tibet after 842, Burma before 1752, and Persia and the Uzbeks in some years at Herat and Balkh are neighbours the map does not follow. The key, the About page, the list of weak spots and the frontier rule now say so. Not chosen for now: drawing those neighbours. They lie at the edge of the subject, and each would be new research.
- **Licences.** The site's list of licences now has the 18 small libraries that come inside MapLibre; pictures and posters of the map are under CC BY 4.0, like the data; the citation file names only that licence, because two in the list would read as "either".
- **The search knows today's names** (Mumbai, Dhaka, Kochi: 102 of them, in `data/regions/names.json`). The map itself keeps the names of the time.
- **Whose words:** the page about the collected facts says that the quotes belong to the books' authors, and that the table of events is a program's list, not a checked one.
- **Without a network after one visit** was not always true. On a slow line the file of MapLibre's worker had not come yet when the page told the service worker what to keep, and the map opened later without a network waited for it for ever (three of four visits in a test with that file 1.5 seconds late). Rivers and lakes were never kept, because the worker loads them itself. The build now writes a fixed list of the files the map needs, and the browser check looks for each of them.
- **Very small windows:** at 400% zoom an open panel takes the whole window; before, it was a strip two pixels high. High contrast was looked at and is fine.

---

## 23 Dec 2026, tenth part: the check before going public, first half (Claude's calls, delegated)

Komal asked for a thorough check of everything in several rounds before the map goes public: score the repo, repair it, and score it again. This is the first half. It is not finished.

### What was checked

Four fresh copies of Claude, which had not worked on the map, read and tried out one part each. They are not outside reviewers; the scores only show where the work is.

| Part | First score out of 10 |
| --- | --- |
| The site | 7 |
| The code | 7 |
| Tests and checks | 6.5 |
| How a suggestion becomes a change | 6 |
| README and first impression | 7 |
| Guides and records | 5 |
| Security and privacy | 7 |

The data, the history, and the licences and wording have **no score yet**: that round was stopped after a few minutes and has to be run again.

### Repaired on the site

- A link that was cut short or mistyped no longer gives an empty page. If only the notes fail to load, the map stays and offers "Try again".
- "Report a mistake" now always carries the year and state on screen.
- The map works offline after **one** visit; before, it needed two. A decade never opened before works offline too.
- New: a **search** for states, places and old capitals; a **key** to the signs on the map; the capital in a state's card; buttons to go closer in, further out and back to the whole map.
- The Back button closes a card first, and only then leaves the site.
- The border editor asks before it throws a draft away, says when a draft would replace the state's own other borders, and warns when a text is too long for GitHub's form.
- For the keyboard and for screen readers: the years come before the long list, the focus follows the card that opens and closes, and the year is read out when it comes to rest.
- A short text for browsers without JavaScript or WebGL 2.

### Calls made on the way

- **How the site keeps files for offline use.** The page tells the service worker what it has just loaded, instead of a fixed list. So a phone never downloads anything twice.
- **Files that belong together carry the same mark.** Borders name pieces of land by number, so an old copy of one file beside a new copy of the other would colour the wrong land. The site now notices this and loads them again.
- **5,800 characters** is the longest link the editor sends. GitHub lost the filled-in form somewhere between 6,100 and 6,500 characters when tried signed out.
- **On a phone the search moves out of sight** when a card opens, because the card needs the room.

### Still to do before going public

How a suggestion becomes a change, the data check, the guides and records, then the second round (data, history, licences), its repairs, and the second score.

## 23 Dec 2026, ninth part: the Ganga plain after 1019, Kutch and Assam (Claude's calls, delegated)

Komal decided that the test on a real phone comes once the map is public. This part is about the three thinnest spots from the list of weak spots. Now **595 states, 2,160 borders and 210 events on 951 pieces of land.** One new source: the *Bombay Gazetteer*, vol. 5 (1880), read online.

### What was added

- **The Ganga plain, 1019-1124.** The Kalachuris of Gorakhpur now hold the country from Azamgarh to Saran between 1041 and 1089, and stay on as vassals of the Gahadavalas until 1198 (Ray). The Jadons of Bayana hold Mathura and Agra from 1058 to 1124 (Imperial Gazetteer). The **Chhindas of Dewal**, near Pilibhit, are new: one inscription of 992 names them.
- **Kutch before 1548.** It was one state from 1150. Now:
  - **Laksha's Kutch**, 950-987, the king whom Mularaja of Gujarat killed.
  - Gujarat holds all of Kutch until Samma chiefs from Sind take the west, about 1270.
  - From 1385 three branches of the Jadejas: the later Raos in the middle, **Kanthkot** in the east, **Bara** in the west.
  - Khengar gets Morvi in 1537 and joins all of Kutch into one state in 1548. Morvi stays with Kutch until 1573 and again from 1592 to 1698, when it becomes a state of its own.
- **Assam.** The Bhuyan chiefs were one state. Gait describes different groups of them and says that those of the west had no tie to the others, so they are now three: the **north bank** (1228-1623), **Bardowa** (1360-1517) and **Kamrup** (1365-1480, 1505-1515). Two states under the Ahoms are new: **Darrang**, with its Koch Rajas (1616-1821), and **Dimarua** (1563-1821).

### Calls made on the way

- **Awadh stays empty from 1041 to 1089.** The Gazetteer has only stories of Bhar chiefs, with no names and no years. A state needs at least a name or a date.
- **Two Lakhas.** Chronicles of Gujarat put a king Lakha of Kutch in the 10th century; the tradition of Kutch puts its hero Lakha Phulani about 1320. They may be one man. The map follows each book in its own time, and both borders are marked low.
- **1270 for the Sammas in Kutch**, not 1150. The old date came from Wikipedia. Two stones of 1272 and 1275 show that the kings of Gujarat still held the east and the south coast.
- **Kutch under Gujarat, 1472-1573, and under the Mughals, 1592-1730**, are new overlord periods. Before, only 1707-1730 was drawn.
- **Smaller chiefs of Assam** (Beltola, Rani, Barduar, Hojai) stay inside the larger states: the books name them and nothing more.

### The pieces of land and the names on the map

- **Four new pieces:** the south coast of Kutch (Mandvi), and in Assam the north bank east of the Bharali (Bishnath), the plain of Bardowa, and Dimarua. A few towns moved, so that the Bharali river is a border.
- **Sizes.** Varahi (it was 40% too big) and Bhajji (36%) are now within 2% and 9%. Of the 144 princely states with a known area, 118 are within 5% of it and 134 within 12%.
- **Names on small phones.** On a phone 360 px wide, Bijapur in 1674-75, Delhi in 1372-89 and the East India Company in 1849-52 had no name at the first zoom. A state with room for two names may now shift its name by up to a quarter of its width. No big state is without a name in any year, on four sizes of screen.

### Checks

- 99 tests, the format check, the data check and the type check pass.
- The built site was checked at all 767 different maps, on a desktop and on three sizes of phone screen in Chrome: no errors and no names on top of each other.
- The seven test pictures were compared with the old ones.

---

## 23 Dec 2026, eighth part: the small states of Kathiawar, Palanpur, Mahi Kantha and the Simla hills (Claude's calls, delegated)

Now **587 states, 2,132 borders and 208 events on 947 pieces of land.**

### What was added

Each of these corners was one block before, called "Small states of Kathiawar" and so on. **32 states** inside them are now drawn on their own, each with its years, its town, its overlords and its page in the Imperial Gazetteer.

- **Kathiawar: 13.** Jasdan, Jetpur, Vala, Lathi, Lakhtar, Sayla, Bajana, Muli, Chuda, Malia, Manavadar, Kotda Sangani and Virpur. The port of Jafarabad goes to the Siddis of Janjira in 1762.
- **Palanpur: 6.** Tharad, Vav, Varahi, Santalpur, Diodar and Kankrej. The old block is gone.
- **Mahi Kantha: 3.** Pol, Malpur and Mohanpur.
- **The Simla hills: 10.** Keonthal, Jubbal, Baghal, Baghat, Kumharsain, Bhajji, Mailog, Balsan, Dhami and Tharoch.

### Calls made on the way

- **What stays together,** because a line would be made up:
  - The rest of Kathiawar, Mahi Kantha and the Simla hills. Most of these states were a few villages; the Gazetteer counts 193 separate ones in Kathiawar alone (vol. 15 p.164).
  - The Khasi hills. The books give the number of people of each state, but no size and no limits.
  - Dewas. Its two branches held shares of the same land (vol. 11 p.277).
- **When they begin.** Most founding stories have no year. Such a state starts when Mughal rule ends in its corner of the map: 1730 in Kathiawar, 1731 in Mahi Kantha, 1753 in Palanpur. Jetpur, Vala and Malia start in 1761, when the land around them changes hands. All of these are marked low, and the note tells the story. Where the Gazetteer has a year it is used: Pol 1656, Manavadar 1740, Kotda Sangani 1750, Sayla 1751, Tharad 1759.
- **Two hill states come and go.** The British held Jubbal from 1832 to 1840, and Baghat from 1839 to 1842 and again from 1849 to 1860. All of it is on the map.
- **Before the Gurkhas, five hill states pay tribute to a bigger neighbour:** Jubbal and Balsan to Sirmur, Kumharsain to Bashahr, Dhami and Mailog to Bilaspur. The books do not give the years, so it is drawn for the whole time from 1621 to 1804.

### The pieces of land

- **Sizes.** The new states are drawn in the size the Gazetteer gives. Of the 144 princely states with a known area, 117 are now within 5% of it and 130 within 12%. Before, it was 94 and 104 of 114. The worst of the new ones are Varahi (40% too big) and Bhajji (36%): bigger neighbours push at their towns.
- **Eleven small ones are round spots** at their town: Vala, Lathi, Virpur, Kotda Sangani, Manavadar, Jafarabad, Malpur, Mohanpur, Dhami, Baghat and Tharoch. The books give their size, not their outline.
- **The script that draws the pieces** is better at sizes now. It takes 20 smaller turns instead of 10 and keeps the best one; before, a few small states could jump to twice their size in the last turn. It no longer counts a round spot as land of the state around it, and it gives a scrap cut off by a round spot to the neighbour. And a town always lies on its own land.

### Checks

- 99 tests, the format check, the data check and the type check pass. Every new note was checked against the page it names.
- The built site was checked at all 761 different maps, on a desktop and a phone: no errors and no names on top of each other. On a phone one big state, Bijapur in 1674-75, has no name at the first zoom.
- The seven test pictures were compared with the old ones: the new states, and small shifts of the edges.

---

## 23 Dec 2026, seventh part: the site on a slow phone (Claude's calls, delegated)

No history changed in this part. It is about how the site runs on a cheap phone.

### How it was tested

No real cheap phone was at hand, so Chrome played one: its processor slowed down six times, a small screen, and the network of a weak 4G or 3G connection. A look on a real phone is still to do.

| | before | now |
|---|---|---|
| Slow 4G: the map can be used after | 10.9 s | 6.9 s |
| Good 4G | 7.6 s | 4.0 s |
| 3G | 18.0 s | 11.6 s |
| One step to the next year | 1.3-1.6 s | about 0.08 s |
| Dragging the timeline | 5 pictures a second, stops of 1.2-1.6 s | 35 a second, longest stop 0.12 s |

### What was slow, and what was done

- **Changing the year.** MapLibre was told anew how every piece of land and every border looks, one by one, and then worked through all of them. Three ways out were tried or weighed:
  1. Tell it only what changes. Tried first: still up to 1.4 s in busy years.
  2. Draw less on phones. Not chosen: the small states are the point of the map.
  3. **Draw the states with our own code (chosen).** All shapes go to the graphics card once. A year is then one small table of colours, and any year costs the same. The code is `web/src/map/mesh.ts` and `paint.ts`, about 450 lines. MapLibre still draws the land, the mountains and the rivers, and moves the map.
- **The price of that choice:** a few hundred lines of graphics code that only somebody who knows WebGL can change, and one more small library, Earcut, which MapLibre uses too. Nine tests cover it, and it was checked that breaking the code on purpose in six ways makes a test fail.
- **Names.** Only the names that show are in the page now, and they are measured from the font alone.
- **The list of states** starts with 40 rows and grows as you scroll. All 200 at once took half a second.
- **The first picture** no longer waits for the mountains to arrive.
- **A phone can take back the graphics memory** of a page in the background. The states now come back by themselves.

### The layout on a phone

- **Held upright:** the open panel takes less height (40% of the screen, before 52%), the event text gives way to it, and the map moves so that the place just tapped shows below it. Before, the panel covered most of the map.
- **Held sideways:** the title and the panel sit side by side and the timeline is one row. Before, they covered nearly the whole map.
- **Room for a finger:** the About button, the arrow of the panel, every ×, the year and the rows of the lists take a tap in a bigger area.
- **Phones with a notch or a bar at the bottom:** nothing lies under them, and nothing floats too high above them.
- **"District" is now "piece of land"** in the editor and in About. The word confused readers, and many pieces never were a district.

### Licences

The licence texts of the libraries inside the site (MapLibre, Svelte, TopoJSON, Earcut) now go with it, as they ask, in `site/assets/licences.txt`. About links to them.

### Checks

- 99 tests, the type check and the size limits pass. The built site was checked at all 761 different maps, on a desktop and a phone: no errors, no names on top of each other, and no big state without a name.
- The seven test pictures were compared with the old ones. Only the lettering moved, by less than a pixel, with the rims of the dots, the coast's soft edge and the panel's arrow. No border moved.

---

## 23 Dec 2026, sixth part: the small states of Orissa and the "twelve chiefs" of Bengal (Claude's calls, delegated)

Now **556 states, 2,058 borders and 208 events on 914 pieces of land.**

### What was added

- **Orissa: 11 small states.** Talcher, Pal Lahara, Hindol, Khandpara, Ranpur, Narsinghpur, Baramba and Tigiria were one block before. Athgarh, Nilgiri and Banki were hidden inside their neighbours. The source is Cobden-Ramsay (1910), with help from the Imperial Gazetteer.
- **Ganjam: 2 states.** Ghumsur, and Khallikot, which stands for all the other chiefs of that coast.
- **Bengal, 1576-1612: 5 more of the "twelve chiefs".** The Ghazis of Bhawal, Bhulua, Khwaja Usman, Bayazid of Sylhet, and Laur. Nine are now drawn, with Isa Khan and his son as the first of them.

### Calls made on the way

- **Dhenkanal is blank from 1568 to 1650.** Before the state was founded, the book knows only a small chief there (Cobden-Ramsay 1910 p.163).
- **Khandpara belongs to Nayagarh until 1599.** The Gazetteer puts the split about 1700. The family's own year is used, marked low.
- **Ghumsur and the Ganjam coast are under Golconda from 1572,** then under the Mughals, the Nizam and the French, and Ghumsur last under the Company (Imperial Gazetteer vol. 12 p.145-146). The map had put them under the Mughal governor of Orissa.
- **Laur stands outside the Bengal sultanate,** from the round year 1250. The Gazetteer counts it as a kingdom of its own until Akbar's time (vol. 23 p.191).
- **Usman holds the land east of the old Brahmaputra from 1594.** His wars are in Beni Prasad (1922); where his land lay comes from Wikipedia.

### Checks

- The new pieces of land are within about 8% of the sizes in the books.
- 96 tests, the format check, the data check and the type check pass. The built site was checked at all 761 different maps, on a desktop and a phone: no errors, no names on top of each other, and no big state without a name.

---

## 23 Dec 2026, fifth part: Tulu Nadu, Baltistan and the valleys round Gilgit (Claude's calls, delegated)

Now **539 states, 2,031 borders and 208 events on 902 pieces of land.**

### What was added

- **Tulu Nadu, the coast round Mangalore: 4 states.** The Bangar, the Ajila, Vittal and Kumbla stand beside the Chowtas, who now last from 1454 to 1784. The main source is Sturrock's South Canara (1894), with Danvers (1894) for the wars with the Portuguese.
- **Baltistan: 4 states.** Khaplu, Shigar, Kharmang and Astor stand beside Skardu. The main source is Cunningham's Ladak (1854), which gives every chief's family roll and land.
- **Round Gilgit: 2 states.** Nagar is no longer drawn with Hunza, and Yasin (with Mastuj) has its own land between Chitral and Gilgit. Hunza now starts about 1400. The main source is the Imperial Gazetteer.

### Calls made on the way

- **The Tulu chiefs hold their own land, under an overlord:** Vijayanagara, then Keladi, then Mysore. The map had shown most of it as the overlord's own. Sturrock says these kings left the chiefs some power until Tipu Sultan's time (p.55, 73, 189).
- **One chief over all of Baltistan only from about 1590 to 1637.** Before and after that, each valley has its own. The years are estimates from Cunningham's rolls.
- **Chilas is blank from 1400 to 1893.** The map had given it to Gilgit, but the Gazetteer calls it a group of small republics (vol. 22 p.290).
- **Yasin goes to Chitral about 1880** (Imperial Gazetteer vol. 10 p.301) **and to Kashmir in 1895.** The second year is an estimate: the Gazetteer only shows that it was so by about 1900.
- **The Mughal conquest of Skardu in 1637 still rests on Wikipedia alone.** None of the old books we have tells of it.

### Checks

- 96 tests, the format check, the data check and the type check pass. The built site was checked at all 760 different maps, on a desktop and a phone: no errors, no names on top of each other, and no big state without a name.

---

## 23 Dec 2026, fourth part: the small kingdoms of Nepal and Kerala (Claude's calls, delegated)

Now **529 states, 2,004 borders and 208 events on 892 pieces of land.**

### What was added

- **Nepal before 1790: 12 states.** The map had two groups, one around Palpa and one around Jumla. Now Tanahun, Lamjung, Kaski, Bhirkot, Gulmi, Parbat, Pyuthan, Dang, Salyan, Rukum, Jajarkot and Dullu have their own land beside them. The facts come mostly from Francis Hamilton, who asked people who had known these kingdoms (1819), and from Wright's chronicle (1877).
- **Kerala before 1766: 9 states.** Kottayam in Malabar (Cotiote), Kadattanad, Nileshwar, the Ali Rajas of Cannanore, Palghat, Vadakkumkur, Tekkumkur, Ambalapuzha and Quilon. Kayamkulam is now drawn alone. The main source is Logan's Malabar (1887).

### Calls made on the way

- **Jumla is shown as overlord of four states only:** Salyan, Rukum, Jajarkot and Dullu. Hamilton was told that all the hill chiefs sent it a present each year, but the man he trusted most on the eastern ones denied it for those (1819 p.283).
- **Chitwan belongs to Tanahun from 1553 to 1782,** not to Makwanpur and Gorkha (Hamilton 1819 p.182).
- **Salyan lives on under Nepal until 1804,** with the hills of Dang, because its raja had married into the royal family.
- **Valluvanad lasts until Haidar Ali comes in 1766.** The map had ended it in 1280. It lost the lower river and the great festival then, but kept its hills (Logan 1887 p.164, 404).
- **Cannanore from 1766 to 1774 is the Ali Raja's, under Mysore.** The map had shown the old Kolathiri prince free again from 1768; Logan says he got his land back only when the Ali Raja could not pay (p.420, 426).
- **Wynad goes with Cotiote,** not with Calicut.
- **A start nobody knows** is 1124, the end of the Cheras, if the state is said to have come out of their kingdom; otherwise the round year 1500. Both are marked `low`.

### Checks and tools

- **A new rule in the data check:** a book that a note names must also be in the sources of that border. It found 42 places, most of them from earlier today, where the book was missing. All are corrected.
- 96 tests, the format check, the data check and the type check pass. The built site was checked at all 758 different maps, on a desktop and a phone: no errors, no names on top of each other, and no big state without a name.

---

## 23 Dec 2026, later: small ruling families get their own land (Claude's calls, delegated)

The same run went on: the books fetched in the morning also describe many small families that the map had kept inside a larger state. Now **508 states, 1,973 borders and 208 events on 880 pieces of land.**

### What was added

- **39 states and 20 new pieces of land.** Before this, the map showed the great kingdoms of the south and the hills as if nobody stood between the king and the village.
- **Kannada country, 850-1300:** the Santaras (until 1606), Changalvas (until 1644), Kongalvas, Pandyas of Uchchangi, Sindas of Yelburga and of Belagutti, Guttas, and the Cholas of Nidugal.
- **Kannada country, 1450-1800:** Ummattur, Channapatna, the Kempe Gowdas of Yelahanka (who founded Bangalore), Sugatur, Chik-Ballapur, the Nayakas of Belur and of Tarikere, the Harati chiefs, Harpanahalli and Rayadrug.
- **Andhra and Tamil country:** the Haihayas of Kona, the Kota chiefs of Amaravati, the Kayasthas, the Kongu Cholas and the Adigaimans.
- **Rajasthan, the Ganga plain and central India:** the Guhilas of Chatsu, the Rashtrakutas of Hastikundi and of Badaun, the Paramaras of Vagada, Jalor and Kiradu, and the Nagas of Kawardha. Kanker now begins in 1130 instead of 1818.
- **Punjab and Kashmir hills:** Lohara, Punch, Rajauri, Bhimber, Basohli, Jasrota, Nurpur, Guler and Jaswan.

### Two groups taken apart

- **The hill states of Orissa** were one state on the map before 1803. Now Mayurbhanj, Keonjhar, Baudh, Nayagarh, Daspalla, Angul, Bamra, Bonai and Gangpur have their own land from 1568, Dhenkanal from 1650, Rairakhol from 1700 and Athmallik from 1874. Most are `low`: the Bengal Gazetteer of 1910 calls their family histories mostly legend. It also says that neither the Mughals nor the Marathas changed how they were ruled, so the states themselves are not in doubt. Only the smallest are still drawn as one.
- **The twelve chiefs of Bengal, 1576-1612.** Jessore under Pratapaditya, Bakla, and the brothers Chand Rai and Kedar Rai are drawn apart. Isa Khan's land and the others stay together, because no book we have gives their limits.

### Which families are drawn

- **Drawn** if a book gives the town, the years and the overlord, and the land around the town can be told apart from its neighbours. A vassal holds its own land and shows its overlord's colour as a strip.
- **Not drawn** if only a name or one inscription is known. These stay inside the larger state and are named in [WEAK_SPOTS.md](WEAK_SPOTS.md), so nobody thinks they were forgotten.
- **Their land is one or a few pieces around the old capital.** The books give the town, not the limits, and the notes and WEAK_SPOTS say so.
- **Confidence:** `medium` where inscriptions or chronicles show the core, `low` where only a family roll or a tradition does.

### What changed for the large states

- **Mysore** gets Ummattur in 1613, Channapatna in 1630 (it was 1646), Piriyapatna in 1644, Magadi in 1728, Chik-Ballapur in 1762 and Nidugal in 1784.
- **Jalor** belongs to a Paramara family from 985 to 1181, not to the Chahamanas of Nadol.
- **Basavapatna,** east of Shimoga, goes to Bijapur in 1638 and to the Mughals in 1686.
- **Kashmir** is the valley alone for much of the time. Rajauri and Lohara pay it now and then.
- **The north between the Sutlej and Benares, 650-725, stays empty.** The books were searched again and name no state there.

### Checks and tools

- **About 330 page references in the new notes** were tested by a program: the names and years in the note should stand on the page. Where they did not, the page was read.
- **No article, no warning.** 27 of the new families have no Wikipedia article of their own. The data check asks for a Wikidata id only when a state has an article.
- **A capital may lie up to 7 km outside its state's land** without a warning, because the lines are only good to 10-20 km ([REGIONS.md](REGIONS.md)).
- **Better sizes.** The script that draws the pieces now ends in smaller steps. 94 of the 114 princely states with a known area are within 5% of it, 104 within 12%.
- 95 tests, the format check, the data check and the type check pass. The built site was checked at all 757 different maps, on a desktop and a phone: no errors, no names on top of each other, and no big state without a name.

---

## 23 Dec 2026: old books behind the borders that had only Wikipedia (Claude's calls, delegated)

Claude proposed this work, and Komal agreed to the downloads. Now **462 states, 1,831 borders and 208 events on 860 pieces of land.**

### What was done

- **295 borders had rested on Wikipedia alone; 7 still do.** The others now cite an old history book, with the page in the note.
- **About 50 more books** were fetched from archive.org as plain text, and only for looking things up. They stay on Komal's own computer and never go to GitHub. 29 of them are new in `data/sources.json`.
- **Every page number was checked by a program:** 324 references, each with a few words that must stand on the page named, or one page either side. Six failed at first and were looked up again.
- **132 borders went from `low` to `medium`,** because the book shows inscriptions, coins or chronicles behind them. Borders known only from family tradition or late poems stayed `low`, even with a book.
- **The 7 left:** the kings of Parata, the Kongu Cheras (two borders), the first Kalachuris of Tripuri (two), the Devas of Samatata and the last Khasa kings. None of the books knows them.

### Where a book changed the map

- **Hangal stays with the Kadambas until 1253.** The map had it lost in 1216, but Mallikarjuna's inscriptions of 1231, 1241 and 1252 name him as ruler of Banavasi and Hangal (Fleet, in the Bombay Gazetteer). The Seunas are their overlords from 1216, not 1232.
- **Baglan pays the Delhi governors of Devagiri from 1313 to 1347** (Imperial Gazetteer).

### Where a book disagrees and the map stays

The note names the other view. Newer research, which the map follows here, has more inscriptions and coins to go by than these books had.

- **Later dates in the books:** the Kidarites (about 430, map 385), Guge and Ladakh (about 975-1000, map 912 and 930), the Sammas in Kutch (about 1320, map 1150), Rajpipla (about 1470, map 1340), the Chauhans of Sambalpur (about 1400, map 1360), the Pandavas of South Kosala (about 800, map 600).
- **Earlier dates in the books:** the Rathors in Marwar (about 1212, map 1243) and at Mandore (1381, map 1395).

### Names on the map

- **Two big states had no name:** the Kushano-Sasanians on a desktop, whose land lies behind the title, and the East India Company in 1849-1852 on a phone. Now, when none of a big state's places for its name is free, the name moves a little until it fits. All 731 maps were checked on a desktop and a phone: no big state is without a name and no names overlap.

---

## 22 Dec 2026, evening: the helpers' research goes into the map (Claude's calls, delegated)

Now **462 states, 1,830 borders and 208 events on 860 pieces of land.**

### What the helpers brought

- **Duet** (Komal's cloud Claude): 62 fact files with 1,825 rows, each with a page and a short quote. **Antigravity** (Gemini): 15 packs of facts and checks, and five code fixes, which went in with `36e7b06`. [research/README.md](research/README.md) says what was checked.
- **Antigravity's 21 branches** were compared with `main` file by file, recorded with their last commits in `756ddaa`, and deleted. Only `main` is left, as Komal asked.
- **A script held every fact with a place and a year against the map:** 1,124 agree, 294 do not. Each of those was read. Most are raids, trading posts, single forts or years that say "about". The rest led to the corrections below.

### Small states get their own land

- **43 new districts and 31 new states,** nearly all princely states that had been drawn together with a neighbour: Suket, Loharu, Limbdi, Wankaner, Bijawar, Charkhari, Maihar, Sandur, Benares and others. The smallest chiefs of Kathiawar, Mahi Kantha and Palanpur are three groups.
- **True sizes.** `regions.txt` can give a district's area (`a=`), and the script that makes the map moves the edge until it fits. Antigravity had found tiny states drawn more than seven times too big. Now 102 of the 111 princely states with a known area are within 12%.
- **Not chosen:** drawing all of the about 690 states of 1909. Most were a few villages.

### Dates and holders corrected

- **Before 1526:** Nepal from 350, paying tribute to the Guptas; Badami held by the Pallavas 642-655; Peshawar with Ghazni from 987; Multan paying Ghazni 1006-1010; Raichur with the Kakatiyas from 1294; Mandi from 1330, when it had split from Suket; Diu with Gujarat from 1407; Ranthambore with Malwa 1446-1519.
- **After 1700:** Purnea with Bengal from 1717; Etawah with the Rohillas from 1761, the Marathas from 1770, Awadh from 1774; Sira with the Marathas 1766-1774; Salsette British from 1775; the first settlement in the Andamans 1789-1796; Ajaigarh lost 1792-1804; Dholera British 1802-1818; Tranquebar British 1808-1815; Bijapur and Pandharpur with Satara 1818-1848; Moulmein British from 1826.
- **Eight states got the capital they lacked.** Two of the places had degrees and minutes written as decimals in the source and were 20 km off.

### Left as it was, and why

- **Arakan falls to Burma in 1785.** Older books say 1784; the campaign ended at the turn of the year, and what happens at the very end of a year is drawn from the next one.
- **The Sirhind district stays with the Cis-Sutlej chiefs.** The town was Patiala's from 1764, but the whole district would make Patiala a third too large.
- **Only in the notes:** forts held for a few years (Gwalior 1780-84), places two states shared (Sambhar), and tribute paid now and then (the Recherla chiefs to the Bahmanis).
- **Chunda of Marwar** keeps Nagaur until 1428, now at `low` confidence: two books put his death, and the loss of Nagaur, in 1408-09.

### A book behind the borders

- **733 borders had rested on Wikipedia alone; 295 still do.** Of the 438 that now cite a book, 227 came from the helpers' facts and 211 were looked up one by one in old books whose text is free online. The page is in the note.
- **Wikipedia alone means `low`.** The content policy said so, but 29 borders without a book still said `medium` or `high`. They went down, with six more where a book gives another date. The data check now refuses anything else.
- **Page numbers are read from the head of each printed page.** The first page finder guessed between page heads and was up to six pages off in some volumes. All 1,360 page numbers in the notes were tested against the books; about 20 were corrected.
- **Not chosen:** a separate evidence file. The reference stands in the note, where people read it, and the quotes are in the research files.

### Colours

- 161 pairs of neighbours looked too much alike (a colour distance under 14). Three pairs of sandy princely states are left. Antigravity's list of 71 swaps was the start; the nine fixed colours, such as Mughal green and British red, did not move.

### Simpler

- **`data/polities/*.json` is the only truth.** The kit that drew the first draft is retired; changes are made in the files or with the editor.
- `scripts/build.mjs` lost a line that did nothing (Antigravity's find).
- **Said more plainly:** the README and [REGIONS.md](REGIONS.md) call the districts "pieces of land", because "districts" misleads: they are not the districts of any government.
- **Standing rule:** finished and checked work in this repo is committed and pushed without asking. Going public is still a separate yes.

### Two history questions, settled

Duet had left both for Komal, who delegated them. Both stay as drawn.

- **Delhi in 1857 stays with the Company.** The map shows one holder a year, the one that held a place longest, and the rebels held Delhi for about four months. The rising is an event, and the Company's note says that Delhi, Lucknow and Jhansi were out of its hands. Not chosen: a Mughal Delhi for one year, which would look as if the Company had lost it for all of 1857.
- **Mysore, 1831-1881, stays a state of its own,** named "Mysore (under British commissioners)", with the British strip. The raja kept his title, the kingdom was never annexed, and it was handed back in 1881. Not chosen: British colour for those fifty years.

### Next

- Komal tries the map on a real phone. Going public is for later; nothing is planned until Komal brings it up.

### Checked

- 94 tests, the format check, the data check and the type check pass.
- The built site at all 731 different maps, on a desktop and a phone: no errors, and no two names on top of each other. One big state has no name on a desktop, the Kushano-Sasanians (230-350), whose land lies behind the title; on a phone the Company has none in 1849-1852.
- The seven test pictures and the README's pictures were looked at and taken again.
- The size check (`npm run budgets`) had stopped working: it took the new tab icon, which is written into the page, for a missing file. Fixed, with a test.

---

## 22 Dec 2026, later: the whole timeline drawn, joined and finished (Claude's calls, delegated)

431 states, 1,759 borders and 208 events, from 1 to 1947. What was decided on the way, and why.

### Rules for 1707 to 1858

- **When a governor becomes a state:** Bengal, Awadh, Hyderabad and others are their own states from the year they stopped obeying in practice, with a strip of Mughal colour while they still owed the emperor loyalty.
- **The Mughals leave the map in 1803,** when Delhi came under the Company. The emperor kept his title and palace until 1857, and the note says so. Not chosen: a dot-sized state until 1857.
- **The Maratha houses** (Gwalior, Indore, Baroda, Nagpur) are inside one Maratha state until 1761 and its vassals after that.
- **Durrani and Afghanistan** are two states, before and after 1823. Berar stays Hyderabad's until 1853. Sikkim comes back in 1793, east of the Tista; Nepal keeps Darjeeling until 1815.
- **The Company and the Crown** are two states: `east-india-company` until 1858, then `british-raj`.
- **Left empty on purpose,** because no state there is known well enough: Swat, Dir, Bajaur, Tirah, Waziristan, Kafiristan, the Naga, Lushai and Garo hills, the Khasi hills before 1765, Singhbhum before 1837, Hissar 1783-97, Darma 1790-1815, Okhamandal before 1817, Chumbi after 1792.

### Joining the eras

Seven eras were drawn apart, so at 1000, 1300, 1526, 1707 and 1858 the map jumped where nothing had happened. A script compared both sides and every difference was settled by hand:

- **Real dates instead of joins.** Nagaur falls to Marwar in 1534 and Jalor in 1538, Mithila to Bengal in 1526, Chittagong goes to Arakan in 1532, Godwar stays with Mewar until about 1770 (Tod, read for this), Marwar comes back in 1707.
- **States that go on.** Karauli, Khurda, Khaspur, Nawanagar, Dungarpur, Banswara, Partabgarh, Nalagarh, Kahlur, the Simla states, Chitral and Dharampur no longer vanish at a border between eras.
- **Two states that shared one name** were split: the Bengal Sultanate and the later nawabs; the emirate of Multan and the Langah sultans.
- **Short holes closed.** Where two uncertain dates left land empty for one to six years, the less certain one moved. Real gaps stay, such as Bengal before the first Pala king.
- What is left at those years is true: Panipat in 1526, the Crown in 1858.

### Names of their time

- A border can carry its own `name` and its own map label, `short_name`: "Amber" before Jaipur was built, "Venad" before Travancore, "Mysore (under British commissioners)".
- **A place through time** uses those names, so Delhi shows Mamluk, Khalji, Tughlaq, Sayyid and Lodi, not one long "Delhi Sultanate".
- Not chosen: a separate state for every dynasty. It would break the colour and the history of one kingdom into pieces.

### Colours and labels

- **No two neighbours look alike.** A script measured every pair that ever touched and moved 42 colours. The princely states keep sandy shades, so the map of 1858-1947 reads as British land with a mosaic in it. A few pairs of sand stay close.
- **Big names keep clear of the panels.** A big state has up to seven spare places for its label, so "Mughal" is no longer cut by the title, and still shows when you zoom into the Deccan. A name stays put from year to year while there is room.

### One folder for the data

- `data/staging/` is gone; every state is in `data/polities/`. A border says itself that it is a `draft`.
- Not chosen: keeping drafts apart until someone has checked them. The public map would have been empty, and nobody can correct what they cannot see.

### Honest texts

- **All borders are drafts, and we say so** in the About dialog and the README: no person has checked them yet, and 738 rest on Wikipedia alone.
- **[WEAK_SPOTS.md](WEAK_SPOTS.md)** lists what is guessed, missing or disputed, century by century.
- **Who did what:** Komal leads and decides; Claude wrote most of the code, read the sources and drew the borders; Gemini, through Antigravity, prepared part of the early data. The old text said a person reviews every border, which was not true.
- **Confidence says how good the evidence is, not how the map should look.** Thirteen borders of 1526-1707 had been moved a step (seven up, six down) to keep the colour steady; they went back.
- **Captions** are one short sentence. For 1914 it says that British and Tibetan envoys agreed on a border line at Simla, and that China did not sign.
- Added: Guru Nanak's birth, the Company's charter, Akbar's death, the Taj Mahal, the Khalsa, the Lahore resolution of 1940.

### Checked

- The built site at all 726 years in which the map changes, on a desktop and a phone: no errors, and no two names on top of each other. One big state still has no name on a desktop, the Kushano-Sasanians (230-350), whose land lies behind the title.
- All 594 Wikidata ids in Duet's packs exist. 31 are only spelled another way or carry today's name ("Calcutta", "Kolkata"). One for Diu is a sea battle, not the town; no data file uses it. Duet's facts are in `docs/research/`.

---

## 22 Dec 2026: borders become lists of historical districts (Claude's call, delegated)

To draw seven eras well, the way borders are made had to change first.

### The change

- **Before:** each border was a hand-drawn polygon. Neighbours nearly met, so a 376-line cleanup had to find overlaps and cracks, and each era was cut, cleaned and stored on its own. A change was a wall of coordinates.
- **Now:** one shared map of **817 historical districts** in 143 regions ([REGIONS.md](REGIONS.md)). A border is a line of words: `"regions": "malwa nimar -burhanpur"`. Neighbours share the same edge, so gaps cannot happen, and the data check names any district two states both hold.
- **Where the edges come from:** each district grows from its historical town over the terrain (steep ground slow, rivers cost a crossing), so edges settle on rivers and ridges. Where the 1909 Imperial Gazetteer gives a princely state's area, the edge is moved to match; drawn areas are within a few percent for most. No modern boundary is used anywhere.
- **The site** loads the districts once and only recolours them, so any of the 1,947 years is one step from any other, with nothing to load in between.
- **What it removed:** the border cleanup, the per-era files and the slice machinery (`scripts/lib/cleanup.mjs`, `clean-worker.mjs`, `eras.mjs`, `report.mjs`, `web/src/map/era.ts`), and three packages (`@turf/jsts`, `terra-draw`, its MapLibre adapter). They are in git history up to commit `d9d8a9b`. The data build went from about 20 seconds to under one.
- **Not chosen:** redrawing every polygon by hand along rivers (slow, and neighbours still would not match); a fine hexagon grid (exact, but unreadable in a diff).

### New on the site

- **A place through time:** click anywhere and see every state that held that district, year by year.
- **The border editor** : "Suggest a border change" shows the districts; click them on or off, name a source, and GitHub opens with the form filled in. "Add a missing state" works the same way.
- An approved issue becomes a pull request by itself (`issue-to-pr.yml`), and each pull request says in words, with before and after pictures, what it changes on the map (`check.yml`).

### The eras

- **1-650 redrawn:** 63 states and 153 borders (29 and 59 before). Added after reading their articles: Indo-Greeks, Indo-Scythians, Sasanian provinces, Paratarajas, Yaudheyas, Kunindas, Malavas, Arjunayanas, Panchala, Nagas, Abhiras, Traikutakas, Chutus, Alupas, Ay, Salankayanas, Matharas, Eastern Gangas, Shailodbhavas, Nalas, Sharabhapuriyas, Panduvamshis, Kalachuris of Mahishmati, Aulikaras, Gurjaras of Lata and Bhinmal, Rais and Brahmins of Sindh, Nezak Huns, Kashmir, Patola Shahis, Vanga, Tibetan Empire, Mahameghavahanas. `licchavi` became `nepal` (one id per state).
- **1858-1947 drawn:** British India and 113 princely states, plus Nepal, Bhutan, Sikkim, Afghanistan, Ceylon, Burma, and the Portuguese and French settlements.
- **650-1707** was drawn by four helpers (Claude's own subagents), each from a brief, the research files and Wikipedia articles they read; Claude reviewed and joined them (the entry above).

### Three questions from the research

- **Delhi in 1857** stays with the Company: the map shows one holder per year, and the rebels held Delhi for about four months. The revolt is an event and a note.
- **Mysore 1831-1881** stays its own state, named "Mysore (under British commissioners)": the kingdom never ceased to exist and was handed back.
- **The north-east frontier** is British from 1914 with a note that it was claimed but hardly administered; before that it is empty. Aksai Chin and Shaksgam stay empty from 1800 (the frontier rule, now enforced by the data check).

### Merges and branches

- Antigravity's four branches were merged, each with its own merge commit, and deleted. Three of its 13 Wikidata ids were wrong and were corrected.
- Duet's pack 4 (308 rows; the points and ids for 1526-1947 filled in) is in `docs/research/`. Its ids were checked against Wikidata later that day.

---

## 21 Dec 2026: a quiet launch (Komal's call)

- **Decided:** one day the repository and the site will simply be public. Nothing is posted anywhere; people find it on their own.
- **What that leaves to do:** the map draws no present-day border and stops before partition, so the thing to guard against is a border or a sentence that can be read as taking a side. The texts are read once more with such a reader in mind before anything is public.
- Not chosen: a launch post, or a legal review first. Both can still happen later.

---

## 21 Dec 2026: the first 650 years checked again, part 1 (Komal's call)

### Sources: cite only what was read

- **Found:** every e0 border cited Schwartzberg's atlas (1978) and Upinder Singh (2008). Neither book was actually read for these borders; they were the standard works, named because they are standard. That is not honest, and a hostile reader could check it.
- **Done:** every border now cites only what was really read:
  - `smith1914`: Vincent Smith, *The Early History of India* (3rd ed., 1914, public domain, on archive.org). Duet read it for its e0 audit; page numbers are at the end of each note, e.g. "(Smith 1914 p.279–313)".
  - `wikipedia`: the state's own article, for facts and dates, as the modern view where it differs from Smith. Where they differ, the note gives both (Kanishka: Smith 78–123 CE, modern c. 127–150).
  - Six states rest on Wikipedia alone, because Smith says little or nothing about them: Ikshvaku, Kalabhra, Northern Satraps, Vishnukundina, Western Ganga, Kushano-Sasanian.
  - `schwartzberg1978` and `singh2008` stay in `data/sources.json`, uncited, for the day someone reads them. The authoring guide now says: cite only what was read.
  - Every border's `method` now says "drawn from the sources' descriptions", which is the truth: nothing was traced.
- **Not chosen:** keeping Schwartzberg because "everyone uses it"; it is not a source until someone opens it.

### Facts from Duet's e0 audit

Dates, capitals and notes from Duet's audit of the years 1 to 650, each checked against the file:
- **Capitals:** Bagram (Kushan) now starts in 60 CE; Madurai (Pandya) is split into 1–300 and 590–650, the years Pandya has a border; Alchon gets Kapisa and then Sakala; Chola gets Uraiyur, then Puhar, then Uraiyur.
- **Overlords added:** Kamarupa paid tribute to the Guptas (350–375) and served Harsha (606–647); the Maitrakas served Harsha (633–647); the Pandyas probably paid tribute to the Pallavas (640–650). Each cites Smith.
- Licchavi (Gupta suzerainty) and Western Ganga (Chalukya overlordship from an unverified year) got a note instead of an overlord period, because the years are not firm.

### Shapes: the overlaps fixed by exact cuts

The four big overlaps in the build report are gone. Each was fixed by cutting one shape with the other (turf), so the two states share one line, not two lines that nearly meet:
- **Gupta × Kamarupa** (405–500): Gupta stops at Kamarupa's edge.
- **Maitraka × Chalukya** (610–650): south Gujarat is left to the Chalukyas and their vassals.
- **Chalukya × Vishnukundina** (610–624), Duet's answer to problem A:
  - 610–616 Chalukya up to the Vishnukundina lands;
  - 616: Pulakeshin II takes Vengi, ruled by a viceroy to 624; a Vishnukundina remnant inland 616–624 (low confidence);
  - 624: the Eastern Chalukyas of Vengi;
  - 642–650 (low): the Pallavas held Vatapi, so the Chalukya capital ends in 642 and the shape is a claim, not firm rule (Smith p.424–427).
- **Pallava** (problem B), now five snapshots instead of two: beside the Ikshvakus (275–325); to the Krishna (325–350); the northern limit unknown (350–575, low); the Kaveri delta added (575–616); north of the Pennar lost to the Chalukyas (616–650; the line follows the Pennar from our own rivers file).
- **What went wrong first, and the fix:** the first cuts were rounded to 3 decimals. That left a 4 km² crack the build refused to pass, and it made the era file twice as big (64 KB instead of 35), because the two sides of each border no longer used the same points. Cutting at full precision and giving both neighbours the same corner points brought it back to 36 KB.

**Checked afterwards:** validator clean (29 states, 59 border snapshots); the build report has 0 problems for a person to fix, and both capital warnings are gone. 58 tests pass. The 5 screenshots changed only where the data changed (the Madurai dot gone 300–590, the new Maitraka and Pallava edges, the new sources in the Gupta panel) and were accepted. Budgets met; guard clean.

### Not done yet (rest of 6.0)

- The borders are still coarse (6–31 corner points each; the guide wants 20–80). Redrawing them along the named rivers is the next big step; Komal sees it before it is done.
- Duet's 12 suggested states are not added.
- Files move to `data/polities/` only after Komal's spot check.

---

## 21 Dec 2026: code audit (Komal asked; all three trims chosen)

Komal asked whether the code base had grown too complicated and, if so, to simplify it. Claude read the whole of it after the design round was committed (`0a1b087`).

- **Verdict: mostly not.** About 6,000 lines of real code: the site 2,950, the build scripts 2,000, the tests 900. Each file does one job, nothing is copied twice, and the three scripts that photograph the site share one helper.
- **Looked complicated, kept on purpose:**
  - the border cleanup (`scripts/lib/cleanup.mjs`): hard geometry that took a whole spike to get right;
  - clipping every border to the coast twice (turf and mapshaper): a safety check that once caught a state losing 99% of its land;
  - `spikes/`: the old experiments, 169 KB in git, which the docs cite as evidence.
- **Trimmed (Komal chose all three):**
  1. **The three timeline designs not chosen** (thermometer, both, thermometer with fine drag) left the live code, along with what fed only them: the `?lab` switcher (`Lab.svelte`), the switching code in `App.svelte`, and the build's "biggest state of each span" list in `index.json` (`ribbon()`). `Tape.svelte` went from 637 to 374 lines. **They are not lost:** git keeps them. To look at them, or bring one back, take the files from commit `0a1b087`:
     ```
     git show 0a1b087:web/src/Tape.svelte
     git show 0a1b087:web/src/Lab.svelte
     ```
     (In that commit `variant` picks the design, and `TIMELINE` in `App.svelte` sets the default.) Komal's idea: point to the history rather than keep a tag or a copy.
  2. **`scripts/overlaps.mjs` removed:** the build report already lists every overlap and flags each one above 1,500 km², so `docs/AUTHORING_BRIEF.md` now points there.
  3. **Small tidying:** stale comments (one still described the thermometer strip), a type nothing used, and the key handler's check for a range slider that no longer exists.
- **Checked afterwards:** the screenshots are pixel-identical to before, the same measurements at all 7 screen sizes, 58 tests (the ribbon test went with the ribbon), svelte-check clean, budgets met (the app is 244 KB, was 246), guard clean.

---

## 21 Dec 2026: the look and feel before going public

Komal reviewed the site fullscreen (1920 px) and raised four things: the slider, India not being centred, whether the site fits every screen, and more texture. Komal also asked whether everything had been stress-tested.

### Q: Has it been stress-tested? Is the backend strong?

- **Answer (honest):** there is no backend. The site is static files (HTML, JS, map data, tiles) served by GitHub Pages, so there is no server to fall over and nothing to hack into. What exists: 59 automated tests of the data and code, screenshot comparisons of 5 fixed views, size budgets, a speed check on slow 4G, and the service worker for offline use. There was **no** stress test, and until this round not every screen size had been checked.
- **Done about it:** a script now opens the site at 7 sizes (phones 375 and 412 wide, a phone held sideways, a portrait tablet, a 1280 laptop, 1920 fullscreen and a 2560 ultrawide) and measures where India lands. See "Fits every screen" below.

### Slider: tape under a needle (chosen)

| Option | What it was | Result |
|---|---|---|
| **Tape under a needle** | The years slide under a fixed red needle, like a tape measure, about 7–9 px per year, so a finger can land on any exact year even with all 1,947 years in | **Chosen.** Built and tried on the real map |
| Ruler with century marks | The whole range on one solid bar with century labels, dynasty names on the bands, and finer steps if you drag upward | Built and tried; **not chosen** (Komal preferred the tape) and deleted |
| Keep the old ribbon, polished | The floating colour ribbon from step 3.2, cleaned up | Kept in the try-out as "Old ribbon"; **not chosen** and deleted (`Timeline.svelte`) |

How it was picked: instead of choosing from descriptions, Claude added a temporary "Try options" switcher (`?lab` in the address) so Komal could flip between designs on the real map. The switcher was removed once Komal chose.

What the finished timeline does:
- drag the tape, and a flick keeps it moving then settles on a whole year;
- tap a spot or an event dot to go there;
- scroll a wheel or trackpad over it;
- use ← → (Shift for ten years), Home and End;
- a thin strip above shows all 650 years, with a box marking the part on the tape; tap or drag it to jump far.

### The tape is just a tape: no dynasty colours on it (Komal's call)

- **Komal's point:** colouring the tape by the biggest state, and writing dynasty names on it, repeats what the "In power" panel already lists. Can't a tape just be a tape?
- **Agreed.** The biggest state was being shown three times: the name in the dock's top row, the coloured band on the tape, and the first row of the panel. The coloured bands and names on the tape, and the name in the dock, were removed.
- **Later the same day:** with the tape in a tube (below) there is no coloured strip at all; the timeline is only a tape. The coloured thermometer survives as one of the kept designs.

### The timeline: tape in a tube, five pieces floating on the map (Komal's sketch, chosen)

- **Komal's point:** the dock had blank space on the left and two rows. Komal sketched one row: ‹ [year box] › on the left, one long tube in the middle, Play/Pause on the right.
- **Options built and tried on the real map** (`?lab`):

| Option | What it was | Result |
|---|---|---|
| **Tape in a tube** | The sliding tape inside a rounded tube: exact years with a finger, about 60–150 years in view | **Chosen, the default** |
| Thermometer | The whole history in one tube that fills with colour up to the year, with a bulb in the colour of the state holding most land | Kept in the code, not shown |
| Both | A thin thermometer above the tape | Kept in the code, not shown |
| Thermometer + fine drag | The thermometer; dragging upward off it moves 12× slower, with a magnifier of the nearby years | Kept in the code, not shown |

- **Kept on purpose (Komal's call):** the three other designs were kept so they can come back. At first they stayed in the code; after the code audit (below) they live in git history instead, at commit `0a1b087`.
- **No box around the timeline (Komal's call):** five separate pieces float on the map, with the map showing between them: ‹, the year, ›, the tube, Play. On phones the tube takes its own row under the other four.
- **The tube no longer grows and shrinks:** it did because the year's width changed with its digits ("7" vs "405"). The year card now has a fixed width (fits "1947 CE"). Checked: the tube is the same width at years 7, 99 and 405 on all 7 screen sizes.
- **Old-paper look everywhere (Komal's call):** every piece (the timeline pieces, Play, the title card and the panel) uses the same paper as the map: paper colour with the map's fine grain. Play changed from a dark circle to paper.
- **Blank before 1 CE:** on the tape it is hatched and says "No maps before 1 CE"; after the last year, "Maps after 649 CE are still being drawn".

### Posters a little softer to stay in budget (delegated)

- The bold mountains made the biggest poster (the picture shown while the map loads) 109 KB, which broke the 250 KB first-load budget. Poster quality went from 0.7 to 0.55: 94 KB, app 244 KB of 250. A poster shows only for a second or two before the live map replaces it. The paper grain was already left out of posters.

### Year box: type a year and jump (Komal's idea, chosen)

- **Komal's idea:** like the Play button, a box where you type a year and jump straight to it.
- **How:** the big year in the middle of the timeline is the box. Tap "405", type 1526, press Enter. Escape cancels. A year outside the drawn range jumps to the nearest end and says "Borders are drawn for 1–649 CE so far".
- The ‹ › buttons either side of it step one year.

### Play button: moved into the timeline

- It sat floating over the map in the bottom-right corner. It now sits at the right end of the timeline row, as its own round piece of paper. The old floating style was deleted.

### Centring India on any screen (a bug fix)

- **The bug:** at fullscreen 1920 px, India sat low and to the right, and Sri Lanka hid behind the timeline. Claude caused this the same day (commit `e6c6d1e`) by stopping the map at the edge of the land data (40–110° E), which forced wide screens to zoom in off-centre.
- **Fix, chosen by Komal:** download Natural Earth's world land file (public domain, 10 MB, kept out of git) and widen the land, rivers, lakes and relief to 25–145° E and 15° S–55° N. Now India can sit in the middle of any screen.
  - Not chosen: "no download", which would have left India slightly off-centre on wide screens.
- **How the map centres now:** India is fitted into the space the title, the panel, the caption and the timeline leave free, not into the whole window. It re-centres when the window changes size, the panel opens or closes, or the timeline changes height, **until you move the map yourself**. After that, it leaves your view alone. A shared link with its own view also counts as moved.
- **Cost of the wider box:** land 54 KB gzipped (was 53; small islands far from India are dropped and far coasts simplified more), rivers and lakes +21 KB gzipped (only big rivers far from India), relief tiles 454 instead of 230. A visitor's browser only downloads the tiles on screen.

### Fits every screen

Checked at 7 sizes. India's middle lands at 46–50% across and about 43–50% down the free space on all of them, and nothing overlaps. Changes found by those checks:
- **Phones:** Play had slid on top of the year (fixed). The start view widened a little so Gujarat isn't cut at the left edge.
- **Phones held sideways:** the timeline was too tall for a 375 px high screen, so it gets a compact form there.
- **Portrait tablets (768 wide):** the open panel squeezed India into a strip. The panel now starts closed below 1000 px wide (tap to open), as on phones. A link to a state still opens it.

### Texture: bold mountains + paper grain (chosen)

| Option | What it was | Result |
|---|---|---|
| Stronger mountains: Current / Strong / **Bold** | The same relief tiles remade with darker shadows and brighter slopes. Strong: shadow 0.78, light 0.55, gamma 0.7. Bold: 0.92, 0.62, 0.55 | **Bold chosen.** Now the default tiles (`relief_tiles.py` defaults changed); 8.7 MB committed (was 6.1 for the wide box) |
| **Paper grain** | A faint paper-fibre grain and blotchiness over the map, like a printed atlas page. Made by the browser from a few lines of SVG noise, so no image file | **Chosen.** On by default |
| Waterlines on the coasts | Three thin lines in the sea following each coast, as on engraved maps | Built and tried; **not chosen**, deleted |
| Soft faded edges | The map fading into paper at its outer edges | Offered; **not picked**, never built. Not needed any more: the wider box means the data's edge no longer shows |

### Questions raised, not yet decided

- **Is there a visual border editor, or do people edit code?** A visual editor was built and tested as spike 2 (16 Dec, `spikes/editor/`, 9 of 9 checks passed: drag points, draw, snap to neighbours, undo, save as our JSON). It is not in the site yet. Today a contributor edits the border's JSON file on GitHub ("Edit this border" opens it).
- **Is the code base too complicated?** Answered by the code audit below.

---

## 21 Dec 2026: relief edges on wide screens (delegated)

- On screens 1366 px and wider, the edges of the relief and land layers showed at the sides. Komal delegated it.
- Claude widened the relief to the land layer's box (40–110° E) and stopped the map at that box. That stopping caused the off-centre bug above, which was fixed the same day by widening everything to 25–145° E.

---

## 15–21 Dec 2026: earlier decisions

- **The first eight decisions,** settled on 15 December before anything was built (they stood in the plan until 24 December):

  | | Decision |
  |---|---|
  | Name (Komal) | "Mapping India", with a note in About on what "India" means here |
  | Licences (delegated) | CC BY 4.0 for the data, MIT for the code. Whoever uses the data names the project and says what they changed |
  | Contact (Komal) | GitHub only, no email. Corrections and concerns go through issue forms, copyright claims through GitHub's own form |
  | Reviewers (delegated) | One maintainer at the start. What the sources do not settle gets the label `contested` and waits for better ones, not for votes. Reviewers come from the first contributors |
  | Going public (delegated) | Once the new site, the free relief and the first era work. Komal moved it later on, until the whole timeline was drawn and checked |
  | Git (delegated) | From the first day |
  | Vassals (delegated) | Drawn as their own state, with a thin strip of the overlord's colour; one rule for every era |
  | Old lines that match today's (delegated) | Drawn when they were the line of that year (the Durand Line, Nepal after 1816), and never made to look like a present-day border |

- **The stack:** MapLibre GL, Vite, Svelte 5 and TypeScript, and our own relief from Natural Earth. [SITE.md](SITE.md) has the reasons.
- **Credit:** this repo credits Claude openly in every commit (`Co-Authored-By`).
- **Downloads:** each new package or data file is asked about first. The accepted ones were the Natural Earth relief, rivers and lakes; the build packages (@turf/jsts, topojson-server, topojson-client); Vite, Svelte, TypeScript and svelte-check; @sveltejs/ts-content-mapper; the Fraunces and Inter fonts; and, on 21 Dec, Natural Earth's land file.
- **Privacy:** the repo stays private until Komal says so. Nothing personal goes into it.
