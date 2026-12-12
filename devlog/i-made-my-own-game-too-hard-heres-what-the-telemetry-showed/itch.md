# I made my own game too hard. Here's what the telemetry showed.

![](img-ced0c6bf3f.webp)
![](img-72b7b077b5.webp)

<p>I want to reduce churn in the games people play. I know those first few seconds are critical. To that end, my own games, including my most recent, MANTIS have extensive telemetry day 1.</p>
<p>As people play, I’m constantly adjusting and redeploying based on the data: where players died, how long they lived, where they got stuck.</p>
<p>If you haven’t played MANTIS yet, it’s free and runs in your browser, on a phone or a computer: <a href="https://snabbles.itch.io/mantis">play it here</a>. If you do play, you’ll be part of the data below!</p>
<h2>By the numbers</h2>
<p>21 players in 4 days: that’s how many I managed to snag during the brief release window when my game appears on the “What’s New” page. Outside of that window, acquiring new players depends on marketing (didn’t do any outside of 1 reddit post and a devlog (if it counts)).  I also avoided friends and family to not bias the data (my friends better beat my game!! lol).</p>
<p>A “player” is a new device. The telemetry is anonymous and my own phone and computer is left out.</p>
<ul>
<li><strong>21 players.</strong> 11 on computers, 9 on phones, 1 on a tablet. 19 played on itch.io: 12 arrived between my r/playmygame post and my first devlog, and 5 more since.</li>
<li><strong>2.7 hours of play</strong> in total: 396 lives, 313 deaths, 64 levels cleared.</li>
<li><strong>6 players beat all five levels.</strong> A seventh picked the Marsh from the title screen, skipped the Meadow, and cleared the other four, which is why the chart shows 7 finishing the Harbour.</li>
</ul>
<p><img alt="" loading="lazy" src="img-4855f6830a.png"/></p>
<p>Play time splits in two. Nine players left within two and a half minutes. Seven stayed between 9 and 29 minutes. The other five played for 4 to 9 minutes. Four of the nine who left early quit in the first quarter of the Meadow, and three more had just finished it, so the moment between levels loses people too, not just the hard jumps.</p>
<p><img alt="" loading="lazy" src="img-5c6ab8e6e7.png"/></p>
<p>Water is the killer. 216 of the 313 deaths were drownings (69%), 49 were acid (16%) and 42 were lava (13%). Every creature and every fall put together killed the mantis six times.</p>
<p>I designed each level to take about 90 seconds. With retries, the typical clear runs from 1:21 on the Spore Moon to 2:26 in the Harbour: 2:10 in the Meadow, 1:32 in the Marsh and 1:42 in the Volcano.</p>
<p>Each section of the chart below represents one level. Each version of the level appears as a bar, and the gradient on the bar shows where players died.</p>
<p><img alt="" loading="lazy" src="img-cb41ae7d9d.png"/></p>
<p>I want players to be challenged without becoming frustrated, so I keep tweaking the levels based on the data I see until most players can finish.</p>
<p>I’m not always successful: my charts show that sometimes a change I think will improve things makes them worse. That’s why looking at the data is essential. Adjustments we assume will make a level easier may have no effect, and what we consider too hard can actually be too easy, resulting in no deaths at all.</p>
<p>Finding players to test your game is critical for gathering the data you need.</p>
<p>I think this comes back to keeping your experiments small: make a tweak, watch the gameplay improve, and keep iterating. I don’t think our job is ever really done, but data has a big role to play in making sure people can experience everything we create. There’s so much creative energy that’s just one life away.</p>
<h2>What’s next for Mantis</h2>
<p>Two spots stand out on the versions live now.</p>
<p><strong>The Marsh’s tailwind.</strong> The Marsh is the hardest level right now: 7.2 deaths per clear from five players, against about 3 on every other level. Most of that is one checkpoint. 21 lives started at the TAILWIND checkpoint, and 16 of them died close to it: 10 behind it, beside the tall stem you’re meant to climb, and 6 in the stream, short of the island. Half of those 21 lives lasted eight seconds or less. The change I’ll try: widen the mud bank under the stem, so a fall off its back lands on mud instead of water.</p>
<p><strong>The Meadow’s one-vine chasm.</strong> It’s the first time the game asks you to swing across water, right after a single practice vine over dry ground. On the current Meadow it accounts for 11 of the 24 deaths, from three players. One of them drowned there three times, then quit just before it. The change I’ll try: a lily pad halfway across, under the vine, so a swing that falls short becomes a retry instead of a drowning.</p>
<p>Think you can swing across the chasm, or ride the tailwind to the island? <a href="https://snabbles.itch.io/mantis">Give it a try</a>.</p>
<p>One change per level, so the next heat map can tell me which one worked.</p>
<p>As you can see, there are still a few trouble spots in my game. The main point is that I can identify them. I need to address the very first level, where several players quit when it becomes difficult. Five players stopped in the Meadow without ever finishing it, and three of them quit right after drowning: two within two seconds of restarting after their first death, and one after drowning six times.</p>
<p>Anyway, for mantis, the data is telling me, that for about 1/3 players my hook doesn’t land hard enough to overcome the friction of trying again.  Always something to improve!</p>
<h2>Add telemetry to your game</h2>
<p>If you haven’t added telemetry to any of your games, I suggest you give it a try. I use Supabase for the backend, at the volume of play for most games it will be free.  The database tables are very simple, and I make them specific to my game.</p>
<p>Here’s my schema:</p>
<pre><code>-- one row per play session, updated every minute while it lasts
create table mantis_sessions (
  id          uuid primary key,
  user_id     uuid not null,   -- an anonymous sign-in: one per device
  build       text,            -- which build of the game
  host        text,            -- itch | pages
  device      text,            -- phone | tablet | desktop
  input       text,            -- keys | pad | touch
  settings    jsonb,
  wall_secs   integer,         -- page open
  play_secs   integer,         -- actually playing
  attempts    integer,
  deaths      integer,
  finishes    integer,
  furthest    smallint,        -- highest level played
  synthetic   text,            -- set when a test bot played, not a person
  started_at  timestamptz,
  last_seen   timestamptz
);

-- one row per life: how it ended, and where
create table mantis_attempts (
  id            bigint generated always as identity primary key,
  session_id    uuid references mantis_sessions (id),
  user_id       uuid not null,
  level         smallint,      -- 1 to 5
  level_id      text,
  level_hash    text,          -- which version of the level
  build         text,
  attempt_no    smallint,
  outcome       text,          -- finished | died | retry | quit
  cause         text,          -- water | acid | lava | fish | ...
  secs          real,          -- how long this life lasted
  x             real,          -- where it ended
  y             real,
  progress      real,          -- 0 to 1, spawn to goal
  from_x        real,          -- where it started
  from_progress real,
  checkpoint    smallint,      -- the checkpoint it started from
  kills         smallint,
  chain         smallint,      -- best air chain this life
  run_secs      real,          -- the level clock so far
  best_chain    smallint,
  since         integer,       -- seconds since the last life on this level
  input         text,
  synthetic     text,
  created_at    timestamptz
);

-- anything else worth a timestamp, like reaching a checkpoint
create table mantis_events (
  id          bigint generated always as identity primary key,
  session_id  uuid references mantis_sessions (id),
  user_id     uuid not null,
  kind        text,
  level       smallint,
  build       text,
  data        jsonb,
  synthetic   text,
  created_at  timestamptz
);
</code></pre>
<p>Shameless plug. I need more player data!  If your willing to play, you’re part of the data, so thank you: <a href="https://snabbles.itch.io/mantis">cfreder2.itch.io/mantis</a>.</p>

*Also on the Snabbles Games dev log: [https://snabblesgames.com/devlog/i-made-my-own-game-too-hard-heres-what-the-telemetry-showed/](https://snabblesgames.com/devlog/i-made-my-own-game-too-hard-heres-what-the-telemetry-showed/)*
