# Notices

Avara Next is made by Snabbles Games, LLC. Its code and levels were built with AI agents
(Claude) directed by Snabbles Games; the HECTOR models and sounds are Juri Munkki's
originals from Avara (MIT).

Avara Next is a successor to Avara. These parts come from, or are built after, work
released under the MIT License, whose notice must travel with the game. Ship this file
(or its text, in the credits) with every build.

- **Levels:** "Forts" and "Food Chain" (`levels/forts.json`, `levels/foodchain.json`)
  are reimagined from Juri Munkki's levels of the same names. They keep the names, the
  ideas and some features; the layouts are new. Their designer field credits him.
- **Missions:** "Training Grounds", "Training Grounds 2", "Outpost Zombie", "Spy Hunt" and
  "Rescue" (`levels/training1.json`, `training2.json`, `outpost-zombie.json`,
  `spyhunt.json`, `rescue.json`) are Juri Munkki's single-player levels of those names from
  the original Avara 1.0.1 application (see "Original game data" below), with their
  briefings. Their places, objects and colours are checked against, and their colours
  taken from, his level pictures by `tools/levelport/missions.py`. Each credits him as
  designer and keeps a `source` block naming the picture (resource id, name and SHA-256).
  The simulation code they need (`crates/sim/src/classic.rs` and the parts it adds to
  doors, goodies, areas, teleporters and UFOs) follows his `CDoorActor`, `CSwitchActor`,
  `CGoody`, `CAreaActor`, `CTeleporter`, `CUfo` and `CAbstractActor` from his MIT source.
- **Models:** the walker, shots, grenade, missile, guard gun, UFO, scout and pickup meshes
  come from Juri Munkki's original DXF models, released with the Avara source under MIT. Juri's
  README says they were released with Ambrosia Software's permission and that all his
  DXF models are included. `brand/look/models/dxf2json.py` converts them. The walker is
  built from seven of them, at their own size (`web/look/walker/models.js`, made by
  `web/look/walker/dxf2walker.py`): `twisthull2.dxf` (the light hull), `midsize.dxf`
  (medium), `Walker-Head.dxf` (heavy), `Walker-Leg-High.dxf` and `Walker-Leg-Low.dxf`
  (the legs), `grenade.dxf` and `guido.dxf` (the grenade and the smart missile it
  carries; `web/look/missile.js` draws the same `guido.dxf` in flight and in your view). It is put together the way his `CWalkerActor` does it. The other
  things the game moves (`web/look/actors.js`) are six more, at their own size
  (`web/look/actors/models.js`, made by `web/look/actors/dxf2actors.py`): `GuardGun.dxf`
  (the guard gun), `superufo.dxf` (the UFO), `ScoutCopter.dxf` (the scout), `powerup.dxf`
  (a pickup; grenade and missile pickups are `grenade.dxf` and `guido.dxf`),
  `missile.dxf` (the plasma shot) and `Bolt.dxf`; each is the one his actor loads by
  default (`CGuardActor`, `CUfo`, `CScout`, `CGoody`, `CPlayerMissile`, `CMissile`).
- **Behaviour:** parts of the simulation follow Avara's game rules, read from its MIT
  source, and so do the client's shatter effects (`web/look/shatter.js`).
- **Sounds:** the sound samples (`web/sounds/`) are Juri Munkki's, from the `sound/` folder
  of his Avara source release (MIT; his README says Ambrosia Software gave permission and
  that all the sound sample files are included), converted to web formats by
  `tools/sounds/convert.py`. Their ids, names, loop points and base rates come from the
  sound headers (HSND) of the original Avara 1.0.1 application (below). `web/sound.js`
  plays them the way Avara's sound system did, read from the same MIT source.
- **Original game data:** some numbers and short labels come from the resource file of the
  original Avara 1.0.1 application, by Juri Munkki, Ambrosia Software 1996 ('vers' 1:
  "1.0.1 ©1994-99 Ambrosia Software Inc."): the hull records (HULL 128-130), values from
  the default level script (TEXT 2128), the sound headers (HSND), shape bounds (BSPT) and
  the five missions' level pictures (PICT 144-148). `tools/original/extract.py` reads them
  into `tools/original/data/`, and each file there names the resources it came from and
  their SHA-256. The resource file itself, its code and its script text are not in this
  repository. Juri Munkki's MIT release did not include the resource file (his README:
  "I'm not providing the resource file, as you can essentially obtain that by downloading
  a copy of Avara"), so this data is not covered by the MIT notice below. The copy read
  was checked as described in `docs/LEVELPORT.md`.

## Avara (Juri Munkki's source release)

The `LICENSE` file of the Avara source release (Avara_C), copied exactly:

```
MIT License

Copyright (c) 2016 

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The release's source files carry Juri Munkki's own copyright lines (for example
`src/Avara/GameParser/Parser.c`: "Copyright ©1993-1995, Juri Munkki").

## Other open-source parts

- **three.js** (`web/vendor/three/`, MIT): the 3D renderer.
- **Barlow Condensed** (`web/look/fonts/`, SIL Open Font License 1.1): the HUD's lettering.
- **workers-oauth-provider** (`@cloudflare/workers-oauth-provider`, MIT): sign-in for the
  level tools, on the server (`relay/`).

### three.js

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

### workers-oauth-provider

MIT License

Copyright (c) 2025 Cloudflare, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### Barlow Condensed

Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
