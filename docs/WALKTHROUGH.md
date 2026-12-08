# Walkthrough

This page follows one visitor through the main screens of the page, from the opening curtain and the first screen to the foot, then to the method page and to a phone's size; to follow along, do the [setup](../README.md#setup) and open the address of [the smallest usage example](../README.md#the-smallest-usage-example). The pictures are the application's own page, taken by `node tools/capture-walkthrough.mjs` in headless Chrome on 5 December 2026 from the orbit data downloaded on 1 December 2026, except the picture of the opening, which was added on 7 December 2026 by the same tool with `--only=00-opening`; the other twelve were not taken again. The two phone pictures are Chrome's emulation of a phone on a laptop, not a phone.

The counts in the pictures are those of the instant each was taken: the page computes them again every second, so a visitor sees other numbers. [`walkthrough/images.json`](walkthrough/images.json) records the instant, the browser, the size and the SHA-256 of every picture. Each picture was reached by an address, a scroll position or a press on one of the page's own controls. Three things differ from an ordinary visit. For the picture of the opening alone, the file of orbit data was held back for three seconds, as a slow connection holds it, so that the curtain stood long enough to be photographed. The address carried `?probe`, which lets the tool read where each place rests and when the page is ready, and changes nothing that is drawn. Motion was reduced, so the camera stood still while each picture was taken; a visitor without that setting sees the camera travel between the places.

## 0. The opening

![The opening curtain at desktop size: a dark ground over the whole window and, in its middle, the name Constellation, a thin line under it filled for two fifths of its width, and the words "Reading the orbit data."](walkthrough/00-opening-1440x900.png)

A visit that begins at the first screen begins under this curtain. The words say what the page is doing, first "Fetching the picture of the Earth.", then "Reading the orbit data.", then "Computing where about 29,000 objects are this second.", and the line fills as each step ends: two of five have ended in this picture. The curtain lifts when the points are ready, or 4 seconds after the visit began, whichever is first, and at once for a visitor who scrolls or moves the keyboard's focus into the page. On a fast connection it stands for a second or two; on a repeat visit, when everything is ready within four tenths of a second, it is taken away with no fade before it can be read. The page under it is the first screen of picture 1, loading as it does without a curtain. Without JavaScript, at `?view=dashboard` and at an address that names another place there is no curtain ([`chrome.md`](chrome.md), section 8).

## 1. Now, over Penang

![The first screen at desktop size: the Earth seen from orbit above the Malay Peninsula, an amber ring around Penang, amber points with short trails inside and around the ring, pale points along the Earth's edge, and the sentence "Right now, 1,494 objects are above Penang." top left](walkthrough/01-now-1440x900.png)

Once the curtain has lifted the page stands here and needs no action. The sentence states how many objects are above Penang this second, the amber points are those objects, the ring marks 10 degrees above the horizon for an object 550 km up, and the clock beside Penang's name is Penang's time. The visitor can scroll down, as the line "Below: whose they are" says, or use the five marks on the right edge, which are links to the five places of the page: Now, Whose, How, Overhead and Ask ([`chrome.md`](chrome.md), section 2). The longer mark is the place the visitor is at: the first here, the second in picture 2, the third in pictures 3 to 5, the fourth on the dashboard in pictures 6 and 7, and the fifth in the section of the questions and at the foot, pictures 8 and 9. An object is above a place when its elevation is greater than 10 degrees; the rule and the code that applies it are in [`orbit.md`](orbit.md), section 6.

## 2. Whose they are

![The second stop: the whole Earth on the right with Penang marked, rose points for Starlink and blue points for other working satellites around it, and on the left the sentence "Nearly two in three working satellites belong to one network: Starlink." with a key of three counts](walkthrough/02-whose-1440x900.png)

Scrolling moves the camera back to the whole Earth, and the colours change their meaning: rose is Starlink, blue is every other working satellite, and the rest of what is drawn is faint. The key under the sentence gives the count of each as drawn that second. The line "Counted by name: names beginning STARLINK." is the rule itself, which is this project's own because the public catalogue has no operator field ([`data.md`](data.md), section 2).

## 3. The year dial at 1980

![The third stop with the year dial at 1980: the whole Earth with a thin scatter of white points, the year 1980 in large figures bottom left, the line "3,150 of the 29,397 objects drawn had been launched by the end of 1980." and a curve from 1957 to 2026 with a mark at 1980 labelled 1,772](walkthrough/03-dial-1980-1440x900.png)

The third stop answers how the sky got this way, in two parts: a year dial, in this picture and the next, then the junk. Here scrolling is the clock. The dial runs from 1957 to 2026, and at each year the globe shows only the objects drawn today that had been launched by the end of that year: 3,150 of 29,397 at 1980 in this picture. The curve under the year is a different count, the satellites and rocket bodies in Earth orbit at the end of each year, from `data/snapshot/history.csv` ([`interfaces.md`](interfaces.md), section 2.4). Scrolling up turns the dial back.

## 4. The year dial at its last year

![The third stop with the year dial at 2026: the whole Earth with a dense cloud of white points, the sentence "More than three in five working satellites drawn here were launched since 2024." top left, the year 2026 in large figures bottom left, and the curve from 1957 to 2026 with a mark at its end labelled 22,746](walkthrough/04-dial-last-1440x900.png)

At the end of its stretch the dial rests on its last year, 2026, with every object drawn, and the page shows the story's second sentence: "More than three in five working satellites drawn here were launched since 2024." The line beside the year that counted the objects launched by each year is not shown here. The count behind the sentence, 10,318 of 16,913, is under "The answer" in the [README](../README.md#the-answer).

## 5. The junk

![The third stop at the present: the whole Earth surrounded by green points, and on the left the sentence "46 percent of everything tracked in orbit is debris, spent rocket bodies, or satellites that no longer work." with a key of two counts and the line "16,325 of the 35,293 objects catalogued in Earth orbit."](walkthrough/05-junk-1440x900.png)

Past the dial's last year the colour changes its meaning once more: green is what the catalogue records as junk, and everything else drawn is faint. The sentence counts the whole catalogue, 16,325 of 35,293, and the key counts what is drawn, so the two differ: not every catalogued object has public orbit data. What counts as junk, and that a satellite with no status recorded does not, is stated under "The numbers in full" in the [README](../README.md#the-numbers-in-full) and in the rules of [`data.md`](data.md), section 2.

## 6. The dashboard

![The dashboard: the first screen's view over Penang again with the count sentence, the control "Use my location", the row "Go to" with four names, the nearest object with a line to it, the space station's next pass, a small dome of the sky looking up, three lines of objects rising and setting, and a strip of what is overhead by kind](walkthrough/06-dashboard-1440x900.png)

The story ends where it began, with the picture handed to the visitor. Around it are the count, the nearest object with a hairline to it, the time until the space station next rises above 10 degrees, the sky seen looking up, the latest objects to rise or set, and what is overhead by kind. A click picks the object nearest the pointer, a drag with a mouse or a pen turns the globe, Tab reaches the picture and the left and right arrows then step through the objects above Penang, and "Use my location" moves the ring to the visitor's own place without sending that place anywhere. The same screen opens directly at `?view=dashboard`. Where each note's number comes from is the table in [`dashboard.md`](dashboard.md), section 1.

## 7. An object picked: the space station

![The dashboard after "The space station" was pressed: the camera stands over the North Pacific at night, a ring marks the station, a thin line runs from it to the bottom of the picture, a short, fainter piece of the same line crosses the sentence at the upper left, and the sentence reads "The space station, launched in 1998, is 7,573 km from Penang. It is not in Penang's sky now, and is over the North Pacific Ocean."](walkthrough/07-station-1440x900.png)

Pressing "The space station" in the row "Go to" takes the camera to the station, picks it and follows it; the camera flies there, or cuts there when motion is reduced, as it was for this picture. Two sentences take the place of the two notes on the nearest object and the space station's next pass, and the notes at the bottom are dimmed. The sentences say what the object is, how far it is from Penang, whether it is in Penang's sky, and what is on the ground under it. The thin line is where it flies in the next 93 minutes, once round the Earth. It is brightest at the station and fades along the way, and the Earth hides the part behind it, so the short, fainter piece at the upper left, behind the words, is the end of that round. "Clear", Escape or the same name again lets go and brings the view home, and "Back to Penang" is shown top right while the view is away from home. Every part of the two sentences is traced to its source in [`dashboard.md`](dashboard.md), section 2.

## 8. Ask the catalogue

![The section "Ask the catalogue" with the question "Which single object left the most debris still in orbit?" pressed: the answer "FENGYUN 1C, launched in 1999, left 2,310 pieces of debris still in orbit: 18 percent of all 12,539." top left, the six questions below it, and the whole Earth on the right with the answer's pieces lit as white points](walkthrough/08-ask-1440x900.png)

Below the dashboard the story's three sentences, those of pictures 2, 4 and 5, return as buttons, with three further questions. Pressing one runs a fixed SQL query in a database in the visitor's browser, shows the first row as a sentence and lights the answer's objects on the globe; the line under the answer says how many of them are drawn and why the rest are not. "Show the SQL" shows the query as its file has it, "Clear" or Escape removes the answer, Enter or Space on a question answers it, and the globe can be turned with a mouse or a pen and an object on it picked. The questions, their SQL files and what each lights are in [`questions.md`](questions.md), section 2.

## 9. The foot

![The foot of the page: the heading "How we know it is right", three rows reading "32 of 33", "1 of 3 days" and "0 rows" each with a short sentence, the link "How these numbers are counted", a line of credits, and the line that says what this device is showing](walkthrough/09-foot-1440x900.png)

The page ends with three results, one row each: the orbit model against its published cases, the space station against NASA's published trajectory, and the pipeline's accounting. A miss is stated as a miss and an incomplete measure as incomplete. The picture was taken on 5 December 2026, when one day of the space station comparison had been counted. Since the second counted day, 7 December 2026, that row begins "2 of 3 days" and its sentence ends "A miss already: 28 samples are further than the 10 km limit."; the picture was not taken again. The link "How these numbers are counted" opens the method page, and the last line says what this device is being shown, here the full picture. The figures come from [`evidence/orbit-model/cases.md`](../evidence/orbit-model/cases.md), [`evidence/station/summary.md`](../evidence/station/summary.md), [`evidence/pipeline/accounting.md`](../evidence/pipeline/accounting.md) and [`evidence/pipeline/repeatability.md`](../evidence/pipeline/repeatability.md); how the foot is built from them is in [`chrome.md`](chrome.md), section 3.

## 10. The method page

![The top of the method page: the title "How these numbers are counted", a list of five parts, and the first part "How we know it is right" beginning with the orbit model and the paths of its two evidence files](walkthrough/10-method-1440x900.png)

`method.html` is a second page in the same look. It is plain text written when the site is built and runs no script, so there is nothing to press except its links: the name top left leads back to the main page, and the list under the title leads to each of its five parts. It states every rule a screen of the main page does not explain and every result in full with the path of its evidence file ([`chrome.md`](chrome.md), section 4).

## 11. The first screen at a phone's size

<img src="walkthrough/11-phone-now-430x932.png" alt="The first screen in an emulated 430 by 932 phone: the name and a line of five pieces at the top, the sentence &quot;Right now, 1,505 objects are above Penang.&quot;, the Earth with the amber ring around Penang filling the width, and &quot;Below: whose they are&quot; at the bottom" width="300" />

In a window the size of a phone's the same first screen is laid out for a tall frame: the sentence at the top, the Earth in the middle with the ring fitted to the width, the cue and the credit at the bottom. The line of five pieces top right shows where the reader is and is not pressed. A drag of a finger scrolls the page and does not turn the globe. The layout and the lighter picture a phone is given are in [`phone.md`](phone.md), sections 2 and 3; this picture is emulation on a laptop, and what only a real phone can show is section 6 there.

## 12. The dashboard at a phone's size

<img src="walkthrough/12-phone-dashboard-430x932.png" alt="The dashboard in an emulated 430 by 932 phone, opened at its direct address: the count sentence at the top, the first screen's picture with a ring on the nearest object beside Penang, three lines of objects rising and setting, and &quot;Below: more of what is overhead&quot; and &quot;See the story&quot; at the bottom" width="300" />

Opened at `?view=dashboard`, the dashboard's first screen on a phone keeps the count, the picture and the three lines of objects rising and setting. The other notes, the nearest object, the space station, the four names, the sky dome, what is overhead and the location control, come up over the picture when the visitor scrolls, as "Below: more of what is overhead" says, and "See the story" is a link to the story. A tap picks the object nearest the finger. The phone's dashboard is described in [`phone.md`](phone.md), section 2.

## What the pictures do not show

The pictures show one browser, one machine and one instant, and not every screen: the phone's screens other than the two above, the page at a visitor's own location, a phone held sideways and the still pictures of [`phone.md`](phone.md) are not pictured here. What the page does not do, and what has not been measured or run, is listed under [Limits](../README.md#limits) in the README: among them that not every catalogued object is drawn, that positions are computed and not received, that nothing here was run on a real phone or in a browser engine other than Chrome's, that with the opening curtain the sentence and the Earth are seen later than their declared limit on a throttled connection, and that the published site, measured with the curtain twice, had them later than that limit as well, and in one of the two measurements the points later than theirs.
