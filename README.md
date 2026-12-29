# snabblesgames.com

The website of Snabbles Games, LLC. A static page served by GitHub Pages at <https://snabblesgames.com>.

## The arcade

`/arcade/` is where every game is played on this site (`tools/arcade.py`). After pushing a game's new HTML5 build
to itch.io with butler, copy it here and rebuild the pages:

```sh
python3 tools/arcade.py fetch <slug>   # butler fetch snabbles/<itch>:html into arcade/<slug>/play/
python3 tools/arcade.py build
```

MANTIS is an open beta here: all twenty levels, where itch.io has the first five. So its copy comes from its own
repository, not from itch.io (`fetch` skips it):

```sh
node tools/build.mjs --game-only --label "open beta · $(git rev-parse --short HEAD)"   # in the MANTIS repository
rm -rf arcade/mantis/play && cp -r <MANTIS>/dist arcade/mantis/play                    # here
```

Sorry, the Museum is Closed is too big to keep here (274 MB a build), so its arcade page frames its own GitHub
Pages copy (https://cfreder2.github.io/sorry-the-museum-is-closed/), which is always the newest build. Avara Next keeps its own copy at `arcade/avara-next/`, built by its repository
(`tools/build-site.mjs --host snabbles`).
