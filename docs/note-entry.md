# How notes and rests are entered

This holds for every exercise where you choose the length of each note yourself: fifth species, swapping the voices, fifth species in
three voices, imitation and fugue. They share one piece of code, `put()` in `js/rhythm.js`, and one set of buttons and keys, in
`js/app.js` and `js/exercise/writing.js`. The behaviour follows MuseScore (its functions `setNoteRest`, `makeGap` and `changeCRlen`), except where this page says so.

## The rule

Choose a length, then a note or a rest. It goes in where you are, if it fits in the bar. Nothing changes but what it covers.

## Case by case

| You do | What happens |
| --- | --- |
| Choose a length in an empty place or on a rest | Only the choice changes, never the rest. |
| Write a note or a rest in an empty place | It gets the length you chose. |
| The length you chose is longer than what is left of the bar | That button is off, and the longest length that fits is used. MuseScore ties the note over the bar line. |
| Write over later notes | They give way. Of a note that is only partly covered the rest stays. |
| Write a note on a rest | The note gets the length you chose. What is left of the rest stays. |
| Write another pitch on a note | It keeps the length of that note. |
| Choose a length on a note | That note becomes longer, over what follows, or shorter. Then the place that comes free is empty. |
| Write a rest beside another rest in the same bar | They become one rest: a quarter and a half make a dotted half. |
| Write a rest beside a rest that is given | They are drawn as one, but only yours can be changed. |
| Rest on a rest of the chosen length | The rest goes away. |
| Rest on a rest of another length | It gets the chosen length. |
| Rest on a note | A rest as long as that note. |
| Delete | That note or rest goes away. The place is empty. |
| Left and right arrow keys, or the two arrows on a phone | You go to the note, rest or empty place before or after. Nothing is written. |
| Dot | The chosen length, or that of the note you are on, becomes half as long again, or loses its dot. |
| Tie | Between two notes of the same pitch: held, or played again. It looks at the note before this one first, then at the one after. |
| The same pitch twice in a bar | Two notes, since you wrote two. |
| The same pitch after the bar line | Held over, when the first one began on the first or third beat. The tie key changes it. |
| Begin later in the first bar | The line rests until there. |

Rests are written in the usual way: from a weak beat no rest reaches over a stronger one, but two rests that make one longer rest
are written as that one.

## Style

What strict style avoids can still be written. The checker says so: `rhythmMarks` in `js/florid.js`, each with its author in
`content/en/rule-sources.json`.

In guided mode the colour of a note says whether that note fits, whatever its length: green, or yellow when the note itself gets a
remark. A remark on the length would be the same for every note (`ABOUT_LENGTHS` in `js/florid.js`), so it stands in the panel.

## How it is stored

A line is a row of names, one for each eighth note: `lines.<id>` in `js/store.js`. That has not changed. When the names alone would
be read as other notes, `cuts` beside them says where each one begins. Older versions leave it out and show the usual pieces.

## Room for more

Shorter notes and other bars are not there yet, but nothing that is stored stands in the way. An exercise knows its own bars, so the
row of a new exercise can have more cells to a beat, or other bars, while the lines that exist keep eighths. The number of cells in a
bar is `CELLS`, and the lengths are `LETTERS`, both in `js/rhythm.js`. The checkers count in the same cells and know strong beats as the
first and third of four, so those are what would need work.
