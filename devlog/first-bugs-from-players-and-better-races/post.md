---
title: First bugs from players, and better races
date: 2026-12-18
published: 2026-12-18 03:01:00 UTC
game: museum
itch: https://snabbles.itch.io/sorry-the-museum-is-closed/devlog/1876108/first-bugs-from-players-and-better-races
---

<p>The game came out today, and the first bug reports came in within hours. Thank you to everyone who wrote.</p>
<h2>First bugs from players</h2>
<h3>A white screen on Windows</h3>
<p>On Windows, in Chrome and in Edge, the game showed a white screen where the museum should be. The menus and the story text still appeared, but nothing behind them.</p>
<p>The cause was the carved patterns on the picture frames. A small program on the graphics card draws them, and on Windows the browser translates those programs for Direct3D first. The translator rejected this one, and when one is rejected the browser drops the whole 3D view. Macs and phones translate them differently, and I had never tested on Windows, so I never saw it. The frames went in on December 8, so every Windows player since then has had a white screen. Sorry about that.</p>
<p>The program now does the same thing in a form Windows accepts. The browser version has had the fix since build 2026.12.17.375, and the Windows download gets it with the next desktop build. I can now run the game on a Windows machine before changes like this go out.</p>
<h3>The Controls card was cut off on itch</h3>
<p>On itch, in a desktop browser with a short window, the Controls card that comes up after the opening could sit partly below the bottom of the window. You could see the driving keys but not the line telling you to press a key to start. The game now scrolls the card into view, the card is more compact in short windows, and it has a Continue button at the top.</p>
<h2>First new feature: better races</h2>
<p>The races were too easy. They were flat ovals, the rivals never passed you, and you could pull so far ahead that it stopped being a race. They are rebuilt:</p>
<ul>
<li>Each course mixes the museum floor with lengths of orange toy track, and each has its own trick: a loop in Griffin Court, a bridge in the Regenstein, a twist in the café, a long jump over the ballpark’s infield, a spiral by the lake, and a wall ride out in the snow.</li>
<li>Each course has something to dodge, and cones you can knock over.</li>
<li>Wrapped presents sit on the course. Drive through one to get an item, and press E to use it. An oil slick drops behind you and spins out whoever drives into it. A snowball spins out whoever it hits, and a homing snowball chases the toy ahead of you. Bubble wrap takes the next hit. A fizzy drink gives you a burst of speed.</li>
<li>Toys knock into each other properly. Clip a rival’s back corner and it spins out, and the same goes for you.</li>
<li>The rivals race. They take a racing line, pass you, block you, and use their own items. Toys at the back get the better items, so races stay close to the end.</li>
<li>The first time you win a course, you win the lead rival’s toy. The game shows it off at the finish, and you can drive it or keep your own.</li>
<li>Every item makes a sound where it happens, the courses are on the map, and Esc gives up a race.</li>
</ul>
<p>The browser version on this page has all of it now.</p>
