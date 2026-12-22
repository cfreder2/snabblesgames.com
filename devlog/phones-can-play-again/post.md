---
title: Phones can play again
date: 2026-12-21
published: 2026-12-21 03:16:00 UTC
game: museum
itch: https://snabbles.itch.io/sorry-the-museum-is-closed/devlog/1887905/phones-can-play-again
---

<p>On December 17 I took phone support off this page, because the game kept closing itself on phones after a few minutes. Phones are back as of build 2026.12.18.377, and this is what changed.</p>
<h2>Why it crashed</h2>
<p>The museum hangs more than a thousand real paintings. A phone’s browser keeps every painting it shows in graphics memory uncompressed, at four bytes per pixel. Drive through a few galleries and that adds up to more than the browser allows one page, so it closes the page.</p>
<h2>What changed</h2>
<p>Every painting is now also stored as a compressed texture (KTX2, using Basis Universal) that the graphics chip reads directly, without unpacking it first. On a phone a painting now takes about an eighth of the memory it did, and the files are about a third smaller to download.</p>
<p>The compressed paintings are a little softer up close. Computers use them too, which should help laptops and Chromebooks with less memory, but when you use Look closer on a painting, the game still loads the full-size picture.</p>
<p><img alt="The game on a phone, in front of Seurat’s A Sunday on La Grande Jatte" loading="lazy" src="img-e5481697f0.jpg"/></p>
<h2>Watching how phones do</h2>
<p>Phones are supported again, but they may still have performance issues. A computer with a keyboard or a gamepad is still the best way to play.</p>
<p>To see how phones do, the game now notes when a visit ended suddenly, how smoothly it ran (its slowest frames, and how long it spent below 30 frames a second), and which graphics chip it ran on. These are part of the anonymous play statistics. They are on to start with in the United States and off everywhere else, and you can change that in Settings.</p>
<p>The Windows, Mac and Linux downloads are on the same build as the browser version.</p>
<p>If the game closes or stutters on your phone, tell me in the comments which phone it is.</p>
