# Music & Sound Design Analysis: Scoring, Mixing, Ducking & SFX Architecture

> **Scope:** Full audio reverse-engineering of [reference.mp4](file:///d:/Gemini%20Automation%20Test/research/reference.mp4) (`23:55.23`) and [reference_magneto.mp4](file:///d:/Gemini%20Automation%20Test/research/reference_magneto.mp4) (`28:06.14`), combining FFmpeg `ebur128` loudness telemetry, 8 kHz multi-band PCM envelope profiling (full-band vs. vocal `300–3200 Hz` vs. sub `<180 Hz`), and complete chunk-by-chunk listening across all `52:01`.

---

## 1. Broadcast Loudness & Mixing Telemetry

Both reference videos exhibit an almost identical, tightly mastered YouTube broadcast audio profile:

| Audio Telemetry Metric | `reference.mp4` (Doom) | `reference_magneto.mp4` (Magneto) | Programmatic Target (FFmpeg) |
| :--- | :---: | :---: | :--- |
| **Audio Format** | AAC-LC, 44.1 kHz, Stereo, 128 kbps | AAC-LC, 44.1 kHz, Stereo, 128 kbps | AAC-LC, 48 kHz (or 44.1 kHz), Stereo, 192 kbps |
| **Integrated Loudness (`I`)** | **`-10.1 LUFS`** | **`-10.9 LUFS`** | **`-11.0` to `-14.0 LUFS`** (YouTube `-14 LUFS` ceiling; refs push hot `-10.5 LUFS`) |
| **Loudness Range (`LRA`)** | **`2.6 LU`** (`-11.6` to `-9.0 LUFS`) | **`2.9 LU`** | **`2.5–3.5 LU`** (ultra-consistent narrative mix) |
| **True Silences (`< -35 dBFS`, `>= 0.35 s`)** | **`0`** | **`0`** | **`0`** (continuous music/ambience floor) |
| **Active Speech Full-Band Median** | **`-10.70 dBFS`** | **`-11.77 dBFS`** | VO peak-normalized & compressed (`3:1`–`4:1`) |
| **Pause-Window Music Bed Median** | **`-30.44 dBFS`** | **`-31.60 dBFS`** | Steady low bed **`-18` to `-21 dB` below VO** |
| **Measured VO-to-Music Separation** | **`19.74 dB`** | **`19.83 dB`** | **`18–20 dB`** average headroom during speech |

### The Ducking Architecture Discovery (Anti-Pumping Rule)
Measuring 100–300 ms time slices inside every vocal pause (`>= 0.80 s`) reveals a critical mixing principle:

| Slice Inside Pause (`>= 0.80 s`) | `reference.mp4` (`n=12`) | `reference_magneto.mp4` (`n=20`) | Interpretation |
| :--- | :---: | :---: | :--- |
| Pre-pause active speech (`-350 to -50 ms`) | `-12.55 dBFS` | `-14.07 dBFS` | Voice dominates full spectrum |
| `0–100 ms` into pause | `-26.58 dBFS` | `-24.07 dBFS` | Vocal reverb tail decays |
| `100–250 ms` into pause | `-29.71 dBFS` | `-30.73 dBFS` | Pure music bed revealed |
| `250–450 ms` into pause | `-30.70 dBFS` | `-33.19 dBFS` | **Flat — NO aggressive upward pumping!** |
| `450–750 ms` into pause | `-30.22 dBFS` | `-33.60 dBFS` | **Flat steady bed (`~ -30 to -33 dBFS`)** |
| Post-pause speech resume (`+50 to +350 ms`) | `-11.28 dBFS` | `-11.16 dBFS` | Voice re-enters cleanly |

**Key Engineering Takeaway:** Because speech runs at `90–94%` density with pauses averaging only `0.35–0.75 s`, aggressive fast-release sidechain ducking (`+8 dB` pump on every breath) would sound amateurish and sea-sick. Instead, both mixes:
1. Keep the **music bed parked steadily at `-18 to -21 dB` below the narrator** (with only gentle `~2–4 dB` long-release sidechain glue, `attack ~30 ms`, `release ~450–600 ms`, `ratio 2:1`).
2. Achieve emotional contrast through **intentional music-cue switches, harmonic key shifts, deliberate abrupt music hard-drops (cut-to-silence/piano), and keyframed swells** at act turns and the `1.5–4.8 s` final resolution tail — NOT constant volume pumping.

---

## 2. Musical Genre & Reusable Mood-Cue Palette

Neither video uses a single monotonous lo-fi loop. Instead, both videos operate like a scored prestige documentary, rotating through **7 standardized musical mood archetypes** (typically `15–40` cue changes per 25-minute film, averaging **1 cue transition every `45–75 seconds`** aligned strictly to narrative pivots):

| Mood Archetype | Instrumentation & Texture | Energy (1–5) | Narrative Deployment |
| :--- | :--- | :---: | :--- |
| **M1: Prestige Documentary Pulse** | Soft pulsing synth bass, muted kick/hi-hat ticks, sustained ambient pads, sparse piano motifs (`~95–110 BPM`) | `2.5–3.0` | Cold opens (`ref1 00:00`, `ref2 00:00`), sci-fi expositions, Krakoa/Asteroid M eras |
| **M2: Intimate Tragic Piano & Cello** | Sparse solo piano arpeggios, weeping legato solo cello, minimal/no percussion | `1.5–2.0` | Trauma, grief, Auschwitz (`ref2 02:24`), Cynthia/Werner deaths (`ref1 01:26`), Doom's confession (`ref1 20:44`), Magneto's Arakko death (`ref2 24:47`) |
| **M3: Warm Folk / Nostalgic Domestic** | Major-key piano, warm acoustic guitar/plucked strings, gentle chamber strings | `2.0–2.5` | Happy childhood (`ref1 00:35`, `ref2 00:50`), Haifa friendship (`ref2 05:14`), Valeria/Kristoff tenderness, Alaska synagogue (`ref2 26:21`) |
| **M4: Playful Pizzicato / Caper Comedy** | Dry plucked pizzicato strings, marimba/woodblock ticks, nimble walking bass, cheeky woodwinds | `2.0–3.0` | Comedic deflation (`EXPELLED` `ref1 05:17`), failed FF schemes (`06:46`), Two Dooms height gag (`10:25`), Purple Man heist (`12:51`), `"Doom got bored"` office satire (`13:43`) |
| **M5: Dark Brooding Tension / Noir** | Low sustained cello/contrabass drones, minor piano ostinatos, stealth pulse percussion | `2.5–3.5` | Nazi rise (`ref2 01:12`), lab obsession (`ref1 03:07`), espionage/CIA (`ref2 06:52`), Hellfire Club (`ref2 12:25`), the Chairman (`ref2 27:13`) |
| **M6: Epic Action / Cosmic Climax** | Driving staccato string ostinatos, pounding taiko/cinematic percussion, roaring low brass, hybrid synth risers | `4.0–5.0` | Mephisto eruption (`ref1 01:17`), Surfer/FF battles (`ref1 08:00`), Beyonders/Battleworld (`ref1 19:03`), Global EMP (`ref2 14:54`), Genosha genocide (`ref2 17:45`), Nimrod/Uranos battles |
| **M7: Transcendent Finale / Catharsis** | Soaring major/minor-to-major full legato strings, noble French horn/brass warmth, shimmering harp/piano cadence | `3.5–4.5 -> 2.0` | Cynthia's ascent (`ref1 15:57`), Reed healing Doom (`ref1 21:07`), final 7-part anaphora (`ref1 23:08–23:55`), Kitty space-bullet rescue (`ref2 21:31`), final synagogue peace (`ref2 27:41–28:06`) |

---

## 3. Video-by-Video Timestamped Music & Energy Arcs

### 3.1 `reference.mp4` (Doctor Doom) — Full 24-Minute Score Map

| Global Time | Active Music Cue & Mood | Energy | Key Transition / Punctuation Technique |
| :--- | :--- | :---: | :--- |
| `00:00`–`00:34` | `M1` Atmospheric piano + warm cosmic synth pad (dips minor at `00:21` on scarred mask) | `2.0` | Opens cleanly on frame 1; single stark chord drop on `"But he hasn't."` (`00:27.2`) |
| `00:34`–`01:06` | `M3` Nostalgic piano + folk acoustic pulse (brief `M5` cello darken for Baron `00:52–00:58`) | `2.0–2.5` | Seamless thematic crossfade on rewind Earth (`00:34`) |
| `01:06`–`01:26` | `M5 -> M6` Dark bowed cello climbing into heavy occult brass/percussion for Mephisto | `2.5 -> 4.5` | **Abrupt cliff-drop** at `01:25.8` on Cynthia disintegrating into ash |
| `01:26`–`02:05` | `M2 -> M6 -> M2` Sparse mourning piano -> urgent mountain pursuit ostinato (`01:44`) -> tragic freeze cello (`01:49`) | `1.5 -> 3.5 -> 2.5` | Dark resolute chord locks directly onto Victor's angry brow snap (`01:58`) |
| `02:05`–`03:07` | `M3 -> M4` Buoyant inventive strings -> bittersweet Valeria piano (`02:31`) -> crisp collegiate pizzicato (`02:46`) | `2.0–3.0` | Bright collegiate comedy sets up Reed vs. Victor contrast |
| `03:07`–`04:00` | `M5 -> M6 -> DROP -> M2` Brooding lab drone -> surging explosion crescendo (`03:45`) -> **near-total silence (`03:52.5`)** -> clinical solo piano | `2.5 -> 5.0 -> 0.5 -> 1.5` | Explosive blast leaves only fizzling electric sparks for 1.5s |
| `04:00`–`05:17` | `M2 -> M5 -> M6` Hospital piano -> restless globe strings (`04:28`) -> Tibetan chimes (`04:40`) -> dark villain brass (`05:09`) | `1.5 -> 4.0` | Peaks on `"Doctor Doom."` (`05:15`) |
| `05:17`–`06:18` | `M4 -> M6 -> M3 -> M5` **Hard comic rug-pull** to playful pizzicato (`EXPELLED` gag) -> dark coup march (`05:27`) -> festive Latveria folk (`05:36`) -> industrial Doombot synths (`05:55`) -> caper strings (`06:00`) | `2.0 -> 4.0 -> 2.5` | Instant genre switching every 10–25s mirrors narrative irony |
| `06:18`–`07:10` | `M7 -> M5 -> M4` Heroic Americana brass (`06:18`) -> **hard-cut whiplash** to tense staccato strings on `"Doom couldn't stand it"` (`06:31.6`) -> whimsical harp daydream (`06:37.5`) -> comic caper (`06:46`) | `3.5 -> 3.0` | Music hard-drop acts as a comedic punchline on frame `f9398` |
| `07:10`–`08:00` | `M5 -> M6 -> M2 -> M6` Brooding mystery -> cosmic Silver Surfer synths & Galactus sub-brass (`07:28`) -> lonely snow piano (`07:42`) -> sinister drain sting (`07:55`) | `3.0 -> 4.0 -> 2.0 -> 4.0` | Lever clunk (`07:56`) triggers high-tension betrayal surge |
| `08:00`–`09:18` | `M6 -> M4 -> M2` Epic rooftop combat (`08:00`) -> Reed scheming pluck (`08:23`) -> accelerating sky-chase crescendo (`08:32`) -> **hard collision stop** (`08:48`) -> snowy exile piano (`09:05`) -> harp Reed daydream (`09:12`) | `4.5 -> 2.0` | Abrupt stop on invisible wall slam (`08:48`) sells physical impact |
| `09:18`–`10:38` | `M2 -> M6 -> M5 -> M2 -> M3 -> M4` Somber loss -> Zorba uprising (`09:23`) -> police-state march (`09:42`) -> alliance combat (`09:58`) -> Kristoff grief/warmth (`10:00`) -> wry comedy pizzicato (`10:14`, `10:25`) | `2.0 -> 4.0 -> 2.5` | Rapid tonal pivoting mirrors emotional roller-coaster |
| `10:38`–`12:00` | `M5 -> M6 -> DROP -> M7` Cosmic abduction mystery -> Beyonder celestial choir/brass (`10:54`) -> **battle music cuts dead** on `"Doom, however, didn't"` (`11:11.9`) -> heist crescendo (`11:21`) -> cathedral chord (`11:36`) -> luminous healing piano (`11:41`) -> chilling strike (`11:57`) | `3.0 -> 4.5 -> 1.5 -> 3.5` | Battle dropout behind stone-still Doom (`11:11.9`) is a signature directorial gag |
| `12:00`–`14:20` | `M2 -> M4 -> M7 -> M4 -> M6` Melancholic Battleworld collapse -> sneaky Purple Man caper (`12:51`) -> grand utopian march (`13:18`) -> **hard comic rug-pull** to dry marimba/office pizzicato on `"Doom got bored"` (`13:42.8`) -> rebel action pickup (`13:56`) | `2.5 -> 4.0 -> 2.0 -> 3.5` | Greatest comedic music cut in the film (`13:42.8`) |
| `14:20`–`16:32` | `M2 -> M5 -> M6 -> M7 -> M2` Gothic secret Hell war cello (`14:21`) -> mystical Sorcerer Supreme harp (`14:49`) -> intimate solo piano on `"Doom asked for help"` (`15:12`) -> volcanic Hell battle (`15:17`) -> tragic disownment (`15:37`) -> **transcendent major-key lift** (`15:57.5`) -> aching secret-sacrifice piano (`16:13`) | `2.0 -> 4.0 -> 1.5` | Harmonic resolution mirrors Cynthia's soul breaking free |
| `16:32`–`18:25` | `M3 -> M5 -> M6 -> M2 -> M6 -> M3` Warm birth piano -> emergency tension (`16:37`) -> delicate wintry romance (`16:56`) -> **violent horror brass slam** on `"to a group of demons"` (`17:05.3`) -> rooftop magic brawl (`17:29`) -> desolate empty throne (`17:39`) -> Wakanda drums (`17:50`) -> dissonant brain-damage shock (`17:57`) -> warm Valeria-Reed lab groove (`18:03`) | `2.0 -> 4.5 -> 1.5 -> 3.0` | Greatest horror rug-pull (`17:05.3`: romance piano slammed by Hell brass) |
| `18:25`–`20:44` | `M5 -> M6` Dark Scarlet Witch waltz/strings (`18:26`) -> **epic sci-fi electronic-orchestral apocalypse** (`19:02.8`) peaking `5/5` on Beyonder drain (`19:35`) & Battleworld crown (`19:47`) -> tense life-raft thriller (`20:20`) | `3.0 -> 5.0 -> 3.5` | Huge track changeover at `19:02.8` marks the final saga |
| `20:44`–`22:00` | `M2 -> M7 -> M3 -> M6` **Strips to bare solo piano/cello** (`20:44–21:07`) for Doom's `"Yes."` -> radiant major-key rebirth (`21:07`) -> warm tearful sunset strings (`21:23`) -> breezy Infamous Iron Man (`21:44`) -> abrupt gothic demon relapse (`21:52`) | `2.0 -> 4.5 -> 3.0 -> 4.0` | Quietest, most exposed musical pocket in the film (`20:44–21:07`) |
| `22:00`–`23:55` | `M6 -> M3 -> DROP -> M2 -> M7` Dark vampire action (`22:00`) -> warm older Valeria (`22:35`) -> combat **slammed to stunned silence** on shrapnel hit (`22:52.2`) -> heartbreaking sacrifice & golden resurrection (`22:53–23:08`) -> **Grand Finale Orchestral Sweep** across 7-part anaphora (`23:08–23:32`) -> piercing solo piano thesis (`23:32`) -> unresolved resonant throne chord (`23:50–23:55.2`) | `4.5 -> 0.5 -> 4.5 -> 3.0` | Zero-CTA open-ended orchestral fade over flickering empty throne |

---

### 3.2 `reference_magneto.mp4` (Magneto) — Full 28-Minute Score Map

| Global Time | Active Music Cue & Mood | Energy | Key Transition / Punctuation Technique |
| :--- | :--- | :---: | :--- |
| `00:00`–`00:50` | `M1` Sleek modern electronic-orchestral documentary pulse (peaks `3.5` on bending rockets `00:44`, decays cleanly `00:49`) | `3.0 -> 3.5 -> 2.0` | Subtle dip around lip-synced `"You have new gods now"` (`00:13.3`) |
| `00:50`–`02:00` | `M3 -> M5 -> M2` Warm nostalgic Nuremberg piano (`00:50`) -> **clean minor hard-switch** on `"But the Nazis now ruled Germany"` (`01:12.8`) -> heavy tragic Kristallnacht strings (`01:44.7`) | `2.0 -> 3.0 -> 2.0` | Harmonic minor flip mirrors historical loss of safety |
| `02:00`–`03:56` | `M2 -> M6 -> M3` Skeletal solo piano/cello (`02:24` memorial candle) -> cold hollow Auschwitz drone (`02:40`) -> fiery 1944 uprising strings (`03:21`) -> warm folk Carpathian refuge (`03:36`) -> cold dissonant boss sting (`03:56.8`) | `1.5 -> 3.0 -> 2.5` | Minimalist instrumentation gives the Holocaust act dignified breathing room |
| `04:00`–`05:14` | `M6 -> DROP -> M2 -> M5` Urgent pulsing inferno climax (`04:00–04:24`, peaks `4.5`) -> **hard-cut to near silence** on charred ruins (`04:25`) -> mournful grave piano -> sinister hardening synth (`04:45`) -> noir forger ticks (`04:58`) | `4.5 -> 1.0 -> 3.0 -> 1.5` | Explosive silence drop at `04:25` mirrors grief shockwave aftermath |
| `05:14`–`06:52` | `M3 -> M5 -> M6 -> M2` Sunlit Mediterranean acoustic/piano Haifa renaissance (`05:14`) -> cold Hydra night sting (`05:58.2`) -> espionage Kenya pulse (`06:00–06:41`) -> aching tragic strings for friendship breakup (`06:41.7`) | `2.5 -> 3.5 -> 2.5` | Percussion vanishes cleanly when Erik parts from Charles (`06:41.7`) |
| `06:52`–`08:00` | `M5 -> M3 -> M5 -> M6` Spy-thriller Nazi hunting (`06:52`) -> lush bittersweet Rio piano (`07:11`) -> violent betrayal sting (`07:22`) -> stark 3.8s quiet triad drop (`07:42`) -> massive dark villain ascension (`07:46–08:00`, `4.5/5`) | `3.0 -> 2.0 -> 4.5` | Peaks directly on classic crimson-and-purple costume transformation (`07:58`) |
| `08:00`–`10:39` | `M1 -> M6 -> DROP -> M1 -> M6` Dark electronic supervillain underscore (`08:00`) -> escalating island explosions (`08:57–09:34`) -> **abrupt drop-out to bare ocean waves** on empty helmet (`09:34.8`) -> sci-fi lab & nuclear showdown (`09:36–10:39`) | `2.5 -> 4.0 -> 1.0 -> 4.0` | Electronic-villain palette visually and sonically defines Silver/Bronze Age Magneto |
| `10:39`–`12:17` | `M2 -> M5 -> M2 -> M6 -> M3` **Massive tonal pivot** into fragile tragic piano the instant Magneto sees Kitty is a child (`10:39.9`) -> Freedom Force standoff (`11:25`) -> somber Paris trial (`11:36`) -> Fenris ambush (`11:50`) -> hopeful Headmaster piano (`12:00`) | `2.0 -> 4.0 -> 2.5` | One of the biggest score shifts in either film (`10:39.9`) |
| `12:17`–`14:00` | `M5 -> M2 -> M6` Darkening chamber/Hellfire strings (`12:18`) -> tragic Cypher cello (`12:40`) -> hollow empty classroom piano (`13:08`) -> **classic dark villain electronic theme returns** on purple cape (`13:17.6`) through rusted sub salvage (`13:48`) | `2.5 -> 4.0` | Leitmotif return at `13:17.6` signals immediate moral relapse |
| `14:00`–`16:00` | `M6 -> M2 -> M6 -> DROP -> M2 -> M5` Russian retaliation (`14:00`) -> tragic Asteroid M fall (`14:12`) -> apocalyptic EMP crescendo (`14:34–14:57`, `4.5/5`) -> Avalon battle -> **combat cuts DEAD** on Xavier mind-wipe (`15:20.2`) -> haunting solo piano (`"Charles."`) -> builder tension & Arctic surge (`15:34–16:00`) | `4.5 -> 1.0 -> 4.0` | Dead-stop at `15:20.2` isolates Magneto's whisper `"Charles."` |
| `16:00`–`18:00` | `M2 -> M3 -> M5 -> M6 -> M2` Desolate polar piano -> warm Lorna daylight lift (`16:23`) -> brooding authoritarian cello (`16:42`) -> martial rally (`17:13`) -> quiet Charles refusal (`17:24`) -> apocalyptic Genosha genocide climax (`17:36–17:52`, `4.5/5`) -> devastated solo cello lament (`17:52.8`) | `2.0 -> 4.5 -> 2.0` | Abrupt collapse from roaring climax to solo cello marks 16M deaths |
| `18:00`–`20:09` | `M2 -> M1 -> M5 -> M3 -> M6` Ruin elegy -> crisp modern Quentin campus pulse (`18:17`) -> dark NYC thriller (`18:24`) -> lyrical Genosha reunion & builder nostalgia (`18:40`) -> scarlet horror (`19:09`) -> regal *House of M* fanfare (`19:46`) -> frantic betrayal & M-Day climax (`19:51–20:07`, `4.5/5`) | `3.0 -> 4.5` | Brief deliberate vacuum directly under *"'No... more... mutants.'"* (`20:05.5`) |
| `20:09`–`22:00` | `M2 -> M5 -> M3 -> M7 -> M6` Devastated powerless cello (`20:09`) -> mad-scientist surge (`20:19`) -> dignified Utopia humility (`20:42`) -> lonely space piano soaring into **exhilarating orchestral crescendo** for Kitty bullet rescue (`21:20–21:38`) -> warm `"Max"` acoustic confession (`21:41`) -> blazing Phoenix dread (`21:50`) | `2.0 -> 4.0 -> 2.5 -> 4.0` | Total SFX silence on the motionless fork (`20:14`) heightens humiliation |
| `22:00`–`24:00` | `M6 -> M2 -> M7 -> M5 -> M2 -> M6` Phoenix battle & Charles's death (`22:00–22:28`, brief post-flash vacuum) -> **radiant Krakoa musical sunrise** (`22:39`, bright synth arps + warm strings) -> eerie Pit bass (`22:58`) -> heartbreaking Toad cello + `1.14 s` empty-Pit hush (`23:36`) -> menacing Nimrod sci-fi pulse (`23:39`) | `4.5 -> 2.0 -> 4.0 -> 2.0` | Musical sunrise at `22:39` pairs with visual whiplash from pitch-black woods to bright Krakoa |
| `24:00`–`26:00` | `M2 -> M3 -> M6 -> M2 -> M7 -> M5 -> M2` Fragile Arakko grief -> warm indie-ambient Mars guitar (`24:11`) -> Uranos war drums (`24:32`) -> **bare elegiac solo piano** for Magneto's death (`24:47`) -> brooding lava afterlife -> **major-key lift on Second Wall flip** (`25:16.25`) -> convoy action (`25:22`) -> tender floating-cell piano (`25:34–26:00`) | `2.0 -> 4.0 -> 1.5 -> 3.5 -> 2.0` | Harmonic major-key lift locks precisely to the warm-to-cool afterlife wall cut (`25:16.25`) |
| `26:00`–`28:06` | `M2 -> M6 -> M3 -> M5 -> M7` Winter porch piano -> Merle Sentinel battle (`26:11`) -> hollow power-loss drop (`26:20`) -> warm guitar/piano factory & synagogue (`26:21`) -> sinister Chairman chamber strings (`27:13`) -> **Grand Orchestral Finale Theme** (`27:41.6–28:06.1`, peaks `4.5/5` on Genosha montage, thins gracefully on `"he said no."` into a final luminous piano cadence across `28:04.4–28:06.14`) | `2.0 -> 3.5 -> 4.5 -> 2.0` | Zero SFX on final 6.14 s hero shot — pure voice + resolving piano chord |

---

## 4. Sound Effects (SFX) Taxonomy & Placement Rules

Across 52 minutes, sound effects are **clean, tactile, selective, and never cluttered**. Rather than wall-to-wall cartoon mickey-mousing, SFX follow **6 distinct functional categories** with strict density discipline (~`0.8–1.2` distinct SFX events per shot during action, `0.0–0.2` during intimate emotional dialogue):

| SFX Category | Observed Frequency | Representative Examples Across Both Videos | Mixing Level (Rel. to VO) |
| :--- | :--- | :--- | :---: |
| **1. UI / Typography Punctuation** | Every character callout & document annotation | Soft clean `pop/whoosh` on **every** lowercase name callout (`doctor doom`, `victor`, `magneto`, `kitty`, `uranos`), crisp red-pen scratch (`ref1 03:30`), 6 rapid checkmark ticks (`ref1 04:14`), wooden rubber-stamp `THUNK` (`EXPELLED` `ref1 05:22.8`, `APPROVED` `ref2 00:23.3`, `MAGNETO` `ref2 06:58.5`), map-pin pop (`Latveria`, `Genosha`) | `-14` to `-18 dB` (subtle, tactile, never jarring) |
| **2. Supernatural / Power Signatures** | Nearly every magic/mutant shot (`~30–40%` of shots) | **Color-coded audio grammar:** Doom's green arcane hum/chime & sparkling poof (`ref1 00:08.5`, `00:15.8`); Magneto's low electromagnetic resonance hum & metallic wrenching/creaking (`ref2 00:19.5`, `00:44.5`, `13:47.5`); Telepathy high crystalline shimmer (`ref2 05:22.5`, `14:27.0`, `21:01.5`); Chaos magic crimson wave thrum (`ref1 18:32`, `ref2 19:09`); Tesla lightning crackle (`ref1 03:47`, `07:57`) | `-12` to `-16 dB` (hums low; blasts hit `-6` to `-10 dB` in speech gaps) |
| **3. Physical Foley & Prop Actions** | Key narrative prop moments | Finger snap (`ref1 00:25.8`), sword unsheathe `shing!` (`ref1 00:56.8`, `01:11.9`), Wolverine `SNIKT!` (`ref2 15:04.8`, `17:29.4`, `25:25.8`), lever `CLUNK` (`ref1 03:46.7`, `07:56.0`, `ref2 20:27.4`), searing flesh-on-hot-iron `TSSSSHH!` (`ref1 05:04.2`), smashing glass (`ref2 01:46.0`), rolling empty helmet (`ref2 17:30.1`), clattering `M. XAVIER` brass plaque (`ref2 13:16.2`), rotary phone click (`ref2 07:17.0`), rifle shot crack (`ref2 04:47.5`, `12:40.2`), hospital ECG monitor beeps/alarms (`ref1 16:37`, `ref2 15:26`) | `-8` to `-14 dB` (peaks cleanly in micro-gaps) |
| **4. Environmental Ambiences** | Quiet spatial glue on establishing shots | Campfire crackle (`ref1 00:35`, `16:56`), howling winter blizzard wind (`ref1 01:46`, `04:34`), distant steam train whistle + iron wheels (`ref2 02:09.5`), ocean waves lapping (`ref2 09:35.0`), rain tapping library glass (`ref2 19:27.2`), roaring inferno flames, angry mob murmurs / cheering crowds | `-22` to `-28 dB` (subliminal world-grounding) |
| **5. Micro-Vocal / Non-Verbal Character Foley** | Rare (~`1–2` per 4 minutes) | Baby coo/giggle (`ref1 00:44.4`, `ref2 03:42.5`), smug `"Hmm"` scoff (`ref1 02:51.0`), weak sickly cough (`ref1 01:33.5`), distressed gasp (`ref1 01:25.8`), hearty chess laughter (`ref2 05:40`), stifled sob (`ref2 03:12`) — NEVER full voice-acted dialogue! | `-12` to `-16 dB` (placed strictly in narration gaps) |
| **6. Deliberate Zero-SFX Vacuums** | Peak emotional / moral climaxes | Motionless silver fork (`ref2 20:14–20:15`), Charles's mind-wipe (`ref2 15:20`), Valeria shrapnel aftermath (`ref1 22:52`), Magneto's final `6.14 s` synagogue hero shot (`ref2 28:00–28:06`) — stripping ALL SFX isolates pure voice + piano for maximum intimacy | `-∞ dB` (hard mute on SFX bus) |

---

## 5. How Audio Cues Drive & Punctuate Visual Cuts

Four recurring audio-editorial techniques make the cuts feel impossibly tight and cinematic:

1. **The Music Hard-Drop Rug-Pull (Comedic & Horror Whiplash):** Cutting an energetic track *dead* on the exact cut frame (`0–1 frame` tolerance) to drop into a totally different genre or bare silence:
   - *Comedy:* Heroic Americana brass -> tense strings (`ref1 06:31.58`), battle drums -> cool silence (`ref1 11:11.92`), grand utopian march -> dry office marimba (`ref1 13:42.80`).
   - *Horror/Tragedy:* Delicate winter romance piano -> booming Hell brass (`ref1 17:05.30`), battle drums -> stunned silence (`ref1 22:52.20`, `ref2 15:20.17`), supervillain synth -> fragile solo piano (`ref2 10:39.92`).
2. **Harmonic Lift on Visual Color Flip:** Aligning a minor-to-major chord resolution or instrumentation bloom to the exact cut frame of a lighting/palette flip (`ref1 15:57.5` Cynthia's chain snap -> heavenly beam; `ref2 22:39.0` pitch-black forest -> radiant pastel Krakoa; `ref2 25:16.25` fiery orange afterlife wall -> cool luminous blue salvation wall).
3. **Transient SFX Locking Visual State Swaps:** Every 1-frame instant visual state swap (poof transformation, finger-snap scar heal, rubber stamp, laser vaporize, mask clank) is paired with a sharp high-frequency transient (`<= 30 ms` attack) placed within **`±1 frame` (`±41.67 ms`)** of the visual swap so the brain perceives instant physical weight.
4. **Ambient J-Cuts / Bridges Across Micro-Pauses:** Environmental ambiences (wind, fire, train whistle, ocean waves) and music cue decays gently bridge `150–400 ms` across shot boundaries so rapid 2-second cuts never produce harsh digital audio clicks.

---

## 6. FFmpeg Programmatic Audio Mixing & Mastering Pipeline

For Phase 2, audio should be assembled as **4 clean stems** and mixed/mastered deterministically via **FFmpeg** `filter_complex`:

1. **Stem 1 — Narration (`vo.wav`):** ElevenLabs output -> high-pass `80 Hz` -> gentle de-ess/presence EQ (`+1.5 dB` @ `3 kHz`) -> broadcast compressor (`threshold=-18dB:ratio=3.5:attack=10:release=120`) -> normalized to **`-11.5 LUFS`**.
2. **Stem 2 — Music Bus (`music.wav`):** Stitched mood cues (`M1–M7`) with declarative `fade` (`150–400 ms` smooth crossfades OR `15 ms` zero-click hard-drops on `[RUG_PULL]` cues) -> base gain **`-19 dB` below VO** -> light sidechain glue (`sidechaincompress=threshold=0.05:ratio=2.0:attack=30:release=500`, max `3–4 dB` ducking — **never pumping!**) + keyframed `+4 to +6 dB` swells only on tagged `[FINALE_TAIL]` or `[BREATHE_GAP]` spans.
3. **Stem 3 — Punctuation SFX Bus (`sfx.wav`):** Placed at exact millisecond offsets from the Sync Compiler (`adelay` in ms) with `10–30 ms` anti-click edges, mixed `-10` to `-18 dB` below VO (automated to `-∞ dB` on `[ZERO_SFX_VACUUM]` beats).
4. **Stem 4 — Ambience Bus (`amb.wav`):** Low-level bed (`-24` to `-28 dB` below VO) with `250 ms` crossfades across location shifts.
5. **Final Master Bus (FFmpeg):** `amix=inputs=4:normalize=0` -> subtle bus limiter (`alimiter=limit=0.92`) -> two-pass `loudnorm=I=-11.5:TP=-1.0:LRA=3.0` -> AAC-LC stereo (`-c:a aac -b:a 192k -ar 48000`).
