# Counterpunctually

Learn counterpoint from historical sources.

A free, step-by-step course in counterpoint, based on Fux. It has the cantus firmus and the five species for two voices, for three and four voices, imitation, simple fugues in two voices, canon in two voices, and voices that change places (double counterpoint at the octave). An optional side branch, still a work in progress, is about harmony as Bach taught it: figured bass, the middle voices, and your own bass. Each goes through the same steps: ideas, examples, mistakes, practice, test, further practice. The cantus firmus ends with an optional look at two famous chants (the melodies from GregoBase, CC0). The species have short questions as well, by ear from second species on. In second, third and fourth species for two voices you also look for every dissonance in lines by Fux.

## Start it

Double-click `Start on Mac.command`. Your browser opens the page. Close the Terminal window to stop.

Or paste this into Terminal, inside this folder:

    python3 tools/serve.py

To see it at iPhone size on the computer, add `phone.html` to the address.

To try it on a phone, double-click `Start for phone.command` and open the address it shows, on the same Wi-Fi. While that window is open, others on the same Wi-Fi can open the page too.

MIDI keyboards work in Firefox and Brave, not in Safari.

## Where things are

| File | What it does |
| --- | --- |
| `js/melody.js` | the rules for a single melody |
| `js/species1.js` | the rules of first species |
| `js/shorter.js` | the rules of second, third and fourth species |
| `js/trio.js` | the rules of first species in three voices |
| `js/trio2.js` | the rules of second species in three voices |
| `js/trio-line.js` | the engine for one moving voice against two or three in whole notes: checks a line note by note and searches for allowed notes |
| `js/trio3.js` | the rules of third species in three and four voices |
| `js/trio4.js` | the rules of fourth species in three and four voices |
| `js/trio5.js` | the rules of fifth species in three and four voices |
| `js/quartet.js` | the rules of first species in four voices; what it shares with three voices is in `js/trio.js` |
| `js/quartet2.js` | the rules of second species in four voices; the third, fourth and fifth are in `js/trio3.js`, `js/trio4.js` and `js/trio5.js` |
| `js/chords.js` | the rules for a chord and from one chord to the next, for three or four voices |
| `js/harmony.js` | figured bass: the chord that each figure asks for, and the rules for the voices above it |
| `js/florid.js`, `js/rhythm.js` | the rules of fifth species, and its note lengths. How notes and rests are entered is described in [docs/note-entry.md](docs/note-entry.md) |
| `js/fugue.js` | simple fugues in two voices: the theme and its answer, the rounds and their closes. Imitation (`js/imitation.js`) does the rest |
| `js/canon.js` | canon in two voices: the second voice copies the first by itself, until the free close |
| `js/swap.js` | voices that can be swapped: the other version of a line, and the rules for both |
| `js/practice.js`, `js/mine.js` | the exercises without an answer: any melody, and the ones you wrote yourself, in every species |
| `js/drills.js` | spot the mistake |
| `js/quiz.js`, `js/quizpage.js` | the short questions, and their page `quiz.html` |
| `js/find.js` | find the dissonances: a whole line by an old teacher, and where it clashes with the cantus firmus |
| `js/listen.js` | the questions by ear for every species after the first, cut from the old answers |
| `js/review.js`, `js/review-questions.js`, `js/reviewpage.js` | the mixed review and its page `review.html`: which ideas come up and when, the questions made from the course, and the screen |
| `js/finished.js` | a question in a score that is done: the line when all is found, and the tick |
| `js/quizwhy.js`, `js/marktext.js` | the reason under an answered question, and a mistake in words |
| `js/remarks.js` | puts remarks about one note together, and looks for a small change that settles them |
| `js/music.js` | notes and intervals |
| `js/app.js` | `exercise.html`: its buttons, keys and MIDI. The rest of that page is in `js/exercise/`, in the order of the next rows; each file uses only what comes before it |
| `js/exercise/open.js`, `line.js` | the exercise that is open, with its lines and what is going on; questions about your line, such as which notes can come next |
| `js/exercise/parts.js` | the pieces of the panel that every kind of exercise needs |
| `js/exercise/alone.js`, `two.js`, `swapping.js`, `more.js`, `pair.js`, `chorale.js` | what differs on the screen for each kind of exercise: a melody by itself, two voices, voices that can be swapped, three and four voices, imitation and fugue, harmony |
| `js/exercise/picture.js`, `drill.js`, `panel.js`, `screen.js` | drawing: the score, the panel for finding mistakes, the panel for everything else, and the whole page with its buttons |
| `js/exercise/playing.js`, `saving.js`, `writing.js`, `pointer.js` | doing: what you hear, what you save, everything that changes your line, and the mouse and finger on the score |
| `js/course.js`, `js/lesson.js`, `js/source.js` | `index.html` (the whole course, in parts that open and close), `lesson.html` (ideas, examples, further practice), `source.html` (full translations) |
| `js/textpage.js` | `about.html` and `how-it-works.html` |
| `js/path.js` | the strip with the steps at the top of a page |
| `js/page.js`, `js/content.js`, `js/example.js` | what the pages share |
| `js/score.js` | draws the staves |
| `js/export.js` | saves a piece as a score (MusicXML) or as a MIDI file |
| `js/player.js` | plays a piece with the mark that moves along, and has the speed and sound controls, for every page |
| `js/settings.js` | what you have chosen for this device, such as the speed and the sound |
| `js/sound.js`, `js/midi.js`, `js/keyboard.js` | sounds, MIDI, on-screen piano |
| `content/en/` | every text the page shows, ready to be translated |
| `content/course.json` | the order of subjects, steps, pages and exercises. Subjects with a `branch` stand beside the main path, and `part` says where a subject stands on the first page, `betaOnly` keeps it out of the live version, and `soon` shows it there as in the making |
| `404.html`, `js/lost.js` | for an address that doesn't exist |
| `content/exercises/` | the melodies and answers |
| `js/store.js` | what you have done, kept in the browser, and backup files |
| `js/menu.js`, `js/install.js` | the More menu; installing and updating the app |
| `install.html`, `js/install-page.js` | how to install the app on each device |
| `js/code.js`, `js/sync.js` | the personal code, and syncing between devices |
| `server/` | the small function that syncing and feedback need; each file explains its part |
| `js/count.js`, `js/stats.js` | anonymous counts, and the private page `stats.html` that shows them |
| `web/sw.js` | keeps the app on the device, so it works offline |
| `tools/build.mjs` | makes `dist/`, the online version |
| `tools/publish.mjs` | puts the live version of `dist/` on bunny.net |

On your own computer there is no build step: change a file and reload the page.

## Online

- There are three stages:
  - **alpha**, https://am-os-k.github.io/counterpunctually/, red: where new things go first, and may break. A push to the branch `beta` (the branch kept its name) is tested and then published there.
  - **beta**, https://counterpunctually.org/beta/, orange: tested, but not yet gone through thoroughly. The branch `site-beta`.
  - **main**, https://counterpunctually.org: what has been gone through and approved. The branch `live`.
- The main site and its beta are published together (`.github/workflows/live.yml`), only when someone decides to. They share progress in the browser, so `tests/compat.mjs` first checks that the main site reads what the beta saves. The main site leaves out what `content/course.json` marks `betaOnly` or `soon`. Its "What's new" is `content/en/whats-new-main.html`: add an entry for what goes there, each time.
- Work happens on branches. When it is ready it goes to `beta` (alpha) and `main`, and from there, when someone says so, to `site-beta` and `live`.
- People's progress is saved under the ids of the exercises, so an id never changes. After adding exercises, run `node tools/ids.mjs`.
- Online each page has its own address: the `address` of its subject in `content/course.json`, and a name made from its id (`js/content.js`). A new subject needs an address, which then never changes. Make links with `addressOf(e)`.
- `tools/build.mjs` knows where each version stands on its web server: the alpha in `/counterpunctually/`, the beta in `/beta/`, the main site at the top. On bunny.net each page is a folder with an `index.html`.
- New kinds of progress can be added under a new key, without changing the server. When the shape of an existing piece changes, raise `FORMAT` in `js/store.js`; a test tells you if you forget.
- The function in `server/` keeps working with apps of every age: add to it, but never change what a request means.

## Tests

    node --test

Those run without installing anything. To test the online version in Chrome (or in another browser, see `tests/which-browser.mjs`):

    npm install
    node tools/build.mjs
    node tools/build.mjs beta
    node tests/live.mjs
    node tools/build.mjs alpha
    node tests/browser.mjs
    node tests/writing.mjs
    node tests/sync.mjs

The first ones check that Fux's own answers contain no mistakes, that every short question has the right answer, that planted mistakes are found, and that guided mode never leads into a dead end.

GitHub runs all of them, also in Firefox and WebKit, on every push to a work branch. A run looks green there even when something in it failed, so that work in progress sends no mails. Ask for the real result with `node tools/passed.mjs <branch>`. Only what passed goes to `main` and `beta`.

## Licence and credits

GPL-3.0-or-later, see `LICENSE`.

- Exercises: Johann Joseph Fux, *Gradus ad Parnassum* (1725), from the digital edition by Mark Gotham, github.com/MarkGotham/species (scores CC0).
- More melodies: Heinrich Bellermann, *Der Contrapunkt*, 4th edition (1901), pp. 120-122.
- Answers by other masters: Bellermann, pp. 157-181 of the same book; Beethoven, in Gustav Nottebohm, *Beethovens Studien* (1873); Johann Georg Albrechtsberger, in his *Gründliche Anweisung zur Composition* (1790) and, like Luigi Cherubini and François-Joseph Fétis, in Gordon Saunders, *Examples in Strict Counterpoint, Old and New* (1890). Read from the scans at archive.org.
- Fugues in two voices: Fux, *Gradus ad Parnassum* (1725), pp. 143-153; Bellermann, *Der Contrapunkt* (1901), pp. 305-336; Beethoven, with corrections by Albrechtsberger, in Nottebohm, pp. 73-88. Read from the scans at archive.org.
- Swapping the voices: Fux, *Gradus ad Parnassum* (1725), pp. 174-178; Albrechtsberger and Beethoven, in Nottebohm, pp. 125-129; the rules on the fifth and the fourth from Johann Philipp Kirnberger, *Die Kunst des reinen Satzes*, as Beethoven copied them there.
- Bach's chorales in `content/exercises/figured-bach.json`, `figured2-bach.json`, `middle-bach.json` and `bass-bach.json`, and the excerpts from them on the pages `figured-…`, `figured2-…`, `middle-…` and `bass-…` in `content/en/lessons.json`: the notes come from the edition by Philippe Hardy (2011), gitlab.com/pub8/music/scores/bach/371-chorales. They are not under the GPL but under the Free Art License 1.3, artlibre.org/licence/lal/en/, and so are the versions here, which are cut into single lines, some moved to another key and some with a changed note.
- Bach's chorale BWV 281 and two chorales from the St Matthew Passion on the page `quartet4-real`: typed from Philippe Hardy's edition (as above, Free Art License 1.3). In BWV 281 two notes are corrected after the first print of 1784; the Passion chorales are moved to another key.
- Real music on the page `species3-real`: Scheidt's "Da Jesus an dem Kreuze stund", bars 117 to 128, with doubled note values, from the CAMAT Corpus Editions' digital score of his *Tabulatura Nova* after Max Seiffert's edition of 1892, github.com/egorpol/DdT_1_vol_1 (CC BY 4.0); Bach's BWV 711, typed from the engraving by Les Éditions Outremontaises (2008).
- Real music on the pages `canon-real`, `trio3-real` and `quartet1-real`: Pachelbel (CC BY 4.0), Bach's Goldberg Variation 18 and BWV 639 (CC BY-SA 4.0) from the Mutopia Project, github.com/MutopiaProject/MutopiaProject; Tallis typed from a modern transcription.
- Pergolesi's Stabat Mater, bars 12 to 17 of the first movement, on the page `trio4-real`: the Fryderyk Chopin Institute's digital score of a manuscript in Sandomierz, github.com/pl-wnifc/humdrum-polish-scores (CC BY 4.0).
- Bach's figures under them: Bach Chorales Figured Bass dataset by Yaolong Ju and others, github.com/juyaolongpaul/Bach_chorale_FB (CC BY 4.0).
- Sounds: Versilian Community Sample Library, github.com/sgossner/VCSL (CC0), shortened and converted to MP3.
- The melodies by Schenker, Jeppesen, and Salzer and Schachter come from "Model cantus firmi" in Open Music Theory (CC BY-SA 4.0).
- Notation: VexFlow 5.12.0 (MIT) with the fonts Bravura and Academico (SIL Open Font Licence). Licences in `vendor/vexflow/`.
