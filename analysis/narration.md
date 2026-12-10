# Narration Analysis: Style, Script Architecture, Cadence & ElevenLabs Direction

> **Scope:** Complete reverse-engineering of narration across [reference.mp4](file:///d:/Gemini%20Automation%20Test/research/reference.mp4) (`23:55.23`, Doctor Doom) and [reference_magneto.mp4](file:///d:/Gemini%20Automation%20Test/research/reference_magneto.mp4) (`28:06.14`, Magneto) — `52:01` combined runtime, verified across all 27 two-minute chunks and raw 8 kHz vocal-band PCM telemetry (`300–3200 Hz`).

---

## 1. Executive Summary & Measured Telemetry

Both reference videos are narrated by the same vocal persona — a calm, authoritative, non-rhotic Australian/Commonwealth male baritone — using an identical script-and-editing discipline.

### The Central Discovery: "Calm Delivery, High Throughput"
A casual listener perceives the narrator as relaxed and unhurried (~145 WPM). **Programmatic measurement across all 52 minutes proves the opposite:** true spoken throughput is **196–211 WPM** (`3.26–3.52 words/sec`) with **89.5%–93.7% active vocal density** and almost zero dead air.

It *feels* calm because of three interlocking choices:
1. **Low, flat, non-hyperbolic pitch contour** (zero YouTube shouting, zero upward inflection hype).
2. **Short Anglo-Saxon vocabulary & crisp declarative clauses** (high syllable efficiency: *"He made them himself. He is quite literally a god."*).
3. **Aggressive editorial breath-trimming** (inter-sentence pauses are compressed to `0.30–0.65 s`, reserving `0.80–1.30 s` silences strictly for dramatic pivots).

| Metric | `reference.mp4` (Doctor Doom) | `reference_magneto.mp4` (Magneto) | Cross-Video Rule / Target |
| :--- | :---: | :---: | :--- |
| **Total Duration** | `23:55.23` (`1,435.23 s`) | `28:06.14` (`1,686.14 s`) | `24–28 min` prestige long-form |
| **Measured Spoken Words** | `~4,687` words | `~5,934` words | `~4,700–6,000` words |
| **True Average WPM** | **`195.9 WPM`** (`3.26 w/s`) | **`211.2 WPM`** (`3.52 w/s`) | **`190–210 WPM`** post-trimmed |
| **Per-2-Min Chunk Stability** | `369–421 w` (`mean 390.6 ± 4.5%`) | `389–452 w` (`mean 422.6 ± 4.3%`) | Ultra-consistent (`±5%`) pacing |
| **Active Vocal Density** | **`93.7%`** | **`89.5%`** | **`90–94%`** vocal coverage |
| **Total Pauses (`>= 0.30 s`)** | `196` (`8.19 / min`) | `335` (`11.92 / min`) | `8–12` deliberate pauses/min |
| **Clause/Breath (`0.30–0.50 s`)** | `119` (`60.7%`) | `180` (`53.7%`) | Majority are crisp micro-beats |
| **Sentence Beat (`0.50–0.80 s`)** | `65` (`33.2%`) | `97` (`29.0%`) | Paragraph / idea separators |
| **Dramatic Beat (`0.80–1.20 s`)** | `12` (`6.1%`) | `57` (`17.0%`) | High-emotion / tonal turns |
| **Section Turn (`1.20–2.00 s`)** | `0` (`0.0%`) | `1` (`0.3%`, max `1.30 s`) | Never exceed `1.3–1.5 s` mid-video |
| **Dead Air (`>= 2.00 s`)** | **`0`** | **`0`** | **Hard rule: `0` gaps >= `2.0 s`** |
| **Words per Visual Shot** | `6.46 words/shot` (`726` shots) | `6.80 words/shot` (`873` shots) | **`6.0–7.0` words per cut** |

> **Why this matters for ElevenLabs:** If you generate VO at a slow "documentary" rate (`~140 WPM`) and keep natural 0.8–1.2s synthesis pauses between sentences, the resulting video will feel ~30% sluggish compared to the references. You must generate **calm, composed prosody** and apply **programmatic silence-capping** (`<= 0.35 s` standard, `0.60–0.95 s` only on explicitly tagged dramatic beats).

---

## 2. Macro Script Architecture (The 5-Stage Circular Prestige Formula)

Both biographies share an **identical 5-stage macro narrative blueprint**, opening *in media res* at the character's mythic peak, rewinding to childhood trauma, escalating through cyclical triumphs and self-sabotage, circling back to the opening scene with newfound emotional clarity, and closing on a quiet psychological thesis with **zero YouTube CTA**.

```
[1. In Media Res Hook] (0:35–0:50)
   Show mythic god/statesman peak -> pose central psychological paradox
        │
        ▼
[2. Origin Flashback & Wound] (~4–8 min)
   Warm childhood -> systemic persecution -> formative loss -> defining vow
        │
        ▼
[3. Cyclical Escalation & Hubris] (~12–14 min)
   Alternating grandeur, dry comedic deflation, moral compromises, & recurring callbacks
        │
        ▼
[4. Circular Return to Opening Hook] (~18–23 min)
   Revisit opening visual/quote verbatim — now recontextualized by 20 minutes of trauma
        │
        ▼
[5. Late-Act Grace, Recapitulation & Zero-CTA Thesis] (final ~2–4 min)
   Human humility / sacrifice -> poetic thesis reframing the entire biography -> silent musical tail
```

---

## 3. Video-by-Video Timestamped Beat Breakdowns

### 3.1 `reference.mp4` — Doctor Doom (`23:55.23`, 726 shots, ~4,687 words)

| Act / Beat | Global Time | Words (~) | Shots | Narration Rhythm, Vocal Shifts & Structural Function |
| :--- | :--- | :---: | :---: | :--- |
| **Hook: God Emperor Paradox** | `00:00`–`00:34` | `124` | `20` | *In media res* cosmic omnipotence (`"There is a throne at the center of the world."`). Plants the central mystery: why does a god keep his scarred face? Drops sharply on blunt 3-word reversal `"But he hasn't."` (`00:27.2`). |
| **Act I-A: Romani Childhood & Twin Tragedies** | `00:35`–`02:00` | `287` | `35` | Rewind bridge (`"We have to go back... a long way."`). Parallel contrast between healer father Werner (`"gentle and patient"`) and witch mother Cynthia (`"wasn't gentle, and she wasn't patient"`). Ends on orphan vow cliffhanger (`01:59.5`). |
| **Act I-B: Prodigy, University & The Machine** | `02:00`–`04:00` | `369` | `51` | Flexes across five tones: occult wonder, tender farewell to Valeria (`02:32`), dry collegiate satire with Reed Richards (`"Possibly more."`, `"Victor said no."`), deadpan rule-of-two gag (`"He threw Reed out of the room."`, `03:43`), and portal explosion horror (`03:52`). |
| **Act I-C: Scars, Tibet & Birth of Doom** | `04:00`–`06:00` | `382` | `61` | Reconciles contradictory comic canon (`"one flaw was already too many"`). Builds gothic christening (`"Doctor Doom"`, `05:15`), then instantly deflates it with a 10-second triple deadpan gag (family surname + `EXPELLED` diploma). Fast satirical montage for `DOOMSTADT` / `DOOM'S DAY`. |
| **Act II-A: Doombots, FF Jealousy & Silver Surfer** | `06:00`–`08:00` | `383` | `60` | Dry comedic understatement on Doombots losing fights (`06:09`), sudden anger pivot (`"Doom couldn't stand it."`, `06:31.8`), brisk failed-plans caper, absurd reveal pause (`"standing... on a surfboard"`, `07:15`), cold betrayal draining the lonely Surfer. |
| **Act II-B: Cosmic Power, Barrier Fail & Zorba's Coup** | `08:00`–`10:00` | `381` | `56` | Breathless escalating chase rhythm (`"up, up through the clouds, past the edge of the air, faster and faster, straight... into the wall"`, `08:41`–`08:48`), warm narrator meta-aside (`"This time, to be fair, it sort of was"`, `09:16`), stark tyranny triad for Zorba. |
| **Act II-C: Kristoff & 1984 Secret Wars** | `10:00`–`12:00` | `385` | `65` | Sharp tonal agility: tender adoption of Kristoff -> sitcom dry joke (`"two Doctor Dooms. One of them was about four feet tall"`, `10:33`) -> rapid mass-abduction anaphora -> cool understatement (`"Doom, however, didn't."`, `11:12`) -> luminous catharsis as Victor heals his face (`11:44`). |
| **Act III-A: Self-Doubt Collapse & Emperor Doom** | `12:00`–`14:00` | `369` | `58` | Tragic self-sabotage (`"makes *every* thought come true"`), icy blame refrain (`"Reed... Richards."`, `12:37`), sly Purple Man caper, utopian triumph triad (`13:26`), then total comic rug-pull (`"Doom got... bored."`, `13:43`) + bureaucratic rule-of-three (`"reports... forms... grain"`). |
| **Act III-B: Triumph & Torment (Annual Hell War)** | `14:00`–`16:00` | `377` | `65` | Crisp 2-word punch (`"He didn't."`, `14:05`), tonal reset (`"There was one fight Doom never spoke about"`, `14:21`), surprise vulnerability (`"Doom asked for *help*"`, `15:12`), chilling flat betrayal (`"He said *yes*"`, `15:33`), miraculous moral pivot (`15:57`). |
| **Act III-C: Secret Sacrifice, Valeria & Unthinkable** | `16:00`–`18:00` | `413` | `70` | Peak narrative compression (4 major arcs in 120s, avg `1.71s`/shot). Extreme moral whiplash: secret heroism freeing Cynthia (`"Doom had known this."`, `16:13`) & saving baby Valeria -> cold monstrous betrayal sacrificing real Valeria (`"Then, he handed her over to a group of demons"`, `17:03`) -> hollow brain-damage cliffhanger (`17:58`). |
| **Act IV-A: Young Valeria, Scarlet Witch & Incursions** | `18:00`–`20:00` | `421` | `57` | Crisp sub-second verdict beats (`"Doom agreed."`, `"He wouldn't."`, `"Nothing worked."`), apocalyptic scale-correction phrasing (`"Not one world — all of them"`, `"an entire race of them"`), circling verbatim back to the opening hook (`"This is the throne at the center of the world."`, `19:48`). |
| **Act IV-B: Battleworld Confession & Infamous Iron Man** | `20:00`–`22:00` | `403` | `65` | Slows intentionally (`~125–135 WPM`) for the emotional climax: Doom's single-word confession **`"Yes."`** (`21:04.56`, `0.75s` shot), Reed's quiet grace, lingering repetition (`"Doom stood there. Doom stood there for a long moment. Then he laughed."`), and brutal 3-word relapse (`"It didn't last."`, `21:52`). |
| **Act V: Final Sacrifice, Anaphora Recap & Thesis** | `22:00`–`23:55` | `393` | `63` | Rapid modern arc speed-run (`22:00–22:34`) with dark chiasmus (`"paid for with his magic... paid for with stolen souls"`), selfless resurrection of older Valeria, **7-part full-life anaphora** (`"A boy... A student... A king... A god... An emperor... A son... A man..."`, `23:08–23:32`), psychological thesis + 3-cut proof (`"His face had been fixed three times."`), ending on a `4.77 s` silent-tail empty throne hold. |

---

### 3.2 `reference_magneto.mp4` — Magneto (`28:06.14`, 873 shots, ~5,934 words)

| Act / Beat | Global Time | Words (~) | Shots | Narration Rhythm, Vocal Shifts & Structural Function |
| :--- | :--- | :---: | :---: | :--- |
| **Hook: Krakoa Statesman & Core Tension** | `00:00`–`00:50` | `172` | `25` | *In media res* living island & UN summit (`"'You have new gods now.'"` — direct puppet lip-sync at `00:13.3`). Compresses powers, fake name (`Erik Lehnsherr`), Auschwitz survivor truth (`Max Eisenhardt`), and wars with humanity into anadiplosis bridge: *"All he ever wanted was a home they couldn't take from him. The first one they took was in Nuremberg."* (`00:47`–`00:52`). |
| **Act I-A: Nuremberg 1925 & Kristallnacht** | `00:50`–`02:00` | `229` | `35` | Warm domestic pacing establishing Jakob (`"Eisenhardt translates simply to 'iron hard'"`), Edie, Ruth, Magda, and Jakob's WWI medal. Dramatic irony setup (`"He was sure it would never turn on him."`) smashed directly into 1938 Kristallnacht and Warsaw flight. |
| **Act I-B: Warsaw Ghetto, Auschwitz & Carpathians** | `02:00`–`04:00` | `402` | `48` | Deliberate pacing deceleration during Holocaust act (fewer cuts, longer `3–5 s` holds). Devastating tricolon + 4-word kicker (`"lost his home, his country, and his whole family. He was only sixteen."`, `02:33`). Restrained, non-graphic diction; doubles pace on post-war rebuilding & Anya (`03:36`). |
| **Act I-C: Vinnytsia Fire, Moral Rubicon & Haifa** | `04:00`–`06:00` | `437` | `56` | High-velocity inferno tragedy (`15 shots in 25 s`), icy 5-syllable Rubicon (`"This time, he meant it."`, `04:48`), etymological refrain debut (`"Next time, he'd be harder."`, `04:56`), then unhurried theatrical pacing for Charles Xavier & Haifa sunset philosophy (`8.04 s` & `5.29 s` holds). |
| **Act I-D: Kenya Split, Nazi Hunting, Isabelle & Birth of Magneto** | `06:00`–`08:00` | `418` | `54` | Parting ideological thesis (`"Humans, he said, would always find hate easier than love."`, `06:44`), CIA espionage montage, Rio respite -> sudden murder whiplash -> **Rule-of-Three Loss Triad** (`"His parents, his daughter, and now Isabelle"`, `07:42`) -> Act 1 climax (`1.30 s` longest pause at `08:00.05` right on costume ascension). |
| **Act II-A: Silver Age Villain, Brotherhood & Baby Arc** | `08:00`–`10:00` | `418` | `66` | Brisk, dry comedic restraint puncturing supervillain grandiosity (`"beaten by a *school*"`, `"built it earlier without metal, just to prove that he *could*"`, `"crying *babies*"`). Tight 3-character Brotherhood intro sequence (`the toad`, `wanda`, `pietro`). |
| **Act II-B: Nuclear Showdown, Kitty Pryde Turn & Trial** | `10:00`–`12:00` | `443` | `70` | Peak cut density (`35 shots/min`). Massive vocal emotional pivot at `10:39.9` (`"But then he saw she was a child."`) — narrator drops into hushed, deeply empathetic register through Holocaust Memorial & Paris trial before snapping alert for Fenris ambush (`11:50`). |
| **Act II-C: Headmaster Xavier, Hellfire Club & Relapse** | `12:00`–`14:00` | `444` | `62` | Dry irony (`"draw the line at wearing the club's old-fashioned costume"`, `12:30`), stark moral hammers (`"wanted obedience from them, not love"`, `"That's what Charles's way got him"`), verbatim refrain return (`"Next time, he'd be harder."`, `13:21`) + four-sentence cyclical tragedy thesis (`13:23`). |
| **Act III-A: Avalon, Global EMP, Wolverine & Builder Fable** | `14:00`–`16:00` | `415` | `56` | Catastrophe tricolon (`"Cities went dark, planes fell out of the sky, and thousands of people died"`, `14:57`), tenderest vocal hush (`"Before everything went dark, Magneto said: 'Charles.'"`, `15:23`), and self-contained 13-second moral fable with the disguised builder (`15:38–15:51`). |
| **Act III-B: Genosha Rule, Lorna & Sentinel Genocide** | `16:00`–`18:00` | `432` | `65` | Understated journalistic composure during mass horror (`"About sixteen million people died in that one night"`, `17:52`) amplifies gravity far more than melodrama. Includes a full `1.3 s` silent breath on the lonely dusk balcony (`17:11`) before `"Next time, he'd be harder."` |
| **Act III-C: Ruins, "Magneto Was Right", Xorn & House of M** | `18:00`–`20:00` | `417` | `68` | Nimble transitions across 6 comic arcs in 2 minutes. Uses direct quoted speech at 3 dramatic spikes (`"'Magneto was right.'"`, `"'Not for this!'"`, `"'Give me my daughter back.'"`). Sharp corrective antithesis on Xorn (`"It *wasn't* him... The *real* Magneto..."`). |
| **Act IV-A: M-Day, Utopia Humility & "Call Me Max"** | `20:00`–`22:00` | `433` | `66` | Measured syllabic spacing on *"'No... more... mutants.'"* (`20:05`). Identity antithesis-and-resolution bookends inside one 2-min chunk: *"He wasn't Erik. He was Magneto."* (`20:34`) vs. *"He asked them all to call him Max."* (`21:48`). Dry engineer deadpan (`"about to go down... again"`). |
| **Act IV-B: Charles's Death, Krakoa Founding & Quiet Council Lies** | `22:00`–`24:00` | `389` | `64` | Devastating ironic parallel (`"For the first time in his life, he'd asked for help. It cost him his oldest friend."`, `22:29`). Circular callback to opening hook (*"'You have new gods now.'"*, `22:53`). Longest continuous late-act shot (`7.12 s` with Wanda, `23:13`), crushed by a `1.14 s` silence before `"Afterwards, Magneto cried alone."` (`23:37`). |
| **Act V-A: Arakko Death, Two Afterlife Walls & Reconciliation** | `24:00`–`26:00` | `415` | `72` | Intimate reflective tone for Mars death (`"She smiled, and he smiled back. He died in Storm's arms."`, `24:55`), moral wall antithesis (guilt vs. saved lives), and **permanent narrator name-shift**: right after Charles says `"the name Max fit him more"` (`25:50`), the narrator switches permanently from calling him *"Magneto"* to calling him **"Max"** (`25:58`). |
| **Act V-B: Alaska Humility, Chairman's Virus & Mythic Finale** | `26:00`–`28:06` | `470` | `66` | Dry comedic pause (`"without the humility"`, `26:35`), moral hammer (`"was genocide."`, `27:37`), **grammatical shift from past tense to mythic present tense** (`27:50.75`: *"Below the factory, the old man in red and purple goes down through the snow..."*), culminating in the dialectical closing thesis (`"And he was. But the last time anyone offered him the power to prove it, he said no."`, `28:00`–`28:04.4`) + `1.72 s` silent musical resolution tail (`0` CTA). |

---

## 4. Generalized Sentence, Clause & Rhetorical Grammar

Across both scripts (~10,621 total spoken words), the writing follows strict, repeatable rhetorical patterns designed specifically for **audio-first comprehension + visual rhythm**:

### 4.1 Sentence Length & Clause Mechanics
- **Average sentence length:** `9–14 words` (`2.7–4.2 s`). Rarely exceeds `20 words` without an internal comma-clause visual cut.
- **Short Verdict Sentences (`1–5 words`, `0.67–1.50 s`):** Placed immediately after a longer `15–22 word` buildup to create rhythmic snap and emotional punch. Each verdict receives its own dedicated shot:
  - *Doom:* `"But he hasn't."` (`00:27`) · `"Possibly more."` (`03:01`) · `"Victor said no."` (`03:07`) · `"He didn't."` (`14:05`) · `"So he did. He won."` (`16:23`) · `"Doom agreed."` (`18:17`) · `"Nothing worked."` (`19:14`) · `"They fought."` (`20:41`) · `"Yes."` (`21:04`) · `"It didn't last."` (`21:52`).
  - *Magneto:* `"He was only sixteen."` (`02:36`) · `"This time, he meant it."` (`04:48`) · `"But it wasn't true."` (`11:08`) · `"So he gave himself up."` (`11:41`) · `"...and he killed her."` (`13:05`) · `"This time, he did."` (`22:18`) · `"And he was."` (`28:00`) · `"he said no."` (`28:04`).
- **Simple Active Syntax:** Almost 100% Subject–Verb–Object order with minimal nested subordinate clauses, ensuring the viewer's brain never parses convoluted syntax while watching 30 visual cuts/minute.

### 4.2 Signature Rhetorical Toolkit (8 Reusable Patterns)
1. **Rule of Three / Tricolon Enumeration:** Appears every `3–5 minutes` and ALWAYS triggers 3 evenly spaced rapid cuts (`0.8–1.5 s` each):
   - *"Every land, every sea, every star in the sky."* (`ref1` `00:12`)
   - *"Reports to read. Forms to sign. Long discussions about grain."* (`ref1` `13:47`)
   - *"His parents, his daughter, and now Isabelle."* (`ref2` `07:42`)
   - *"Cities went dark, planes fell out of the sky, and thousands of people died."* (`ref2` `14:57`)
2. **Parallel Antithesis / Mirror Contrast:**
   - *"Kings are usually born in castles. Victor von Doom was born in a tent."* (`ref1` `00:41`)
   - *"He was gentle and patient... She wasn't gentle, and she wasn't patient."* (`ref1` `01:01` vs `01:08`)
   - *"He wasn't Erik. He was Magneto."* (`ref2` `20:34`) vs *"He asked them all to call him Max."* (`ref2` `21:48`)
3. **Verbatim Thematic Refrains (Structural Glue Across 25 Minutes):**
   - *Doom:* `"He couldn't even blame Reed Richards"` / `"nobody else to blame"` (`14:17`, `14:47`, `17:42`); `"fix his face"` (`00:25`, `11:44`, `18:48`, `20:15`, `23:34`).
   - *Magneto:* `"Next time, he'd be harder."` (`04:56`, `10:12`, `13:21`, `17:12`); `"a home they couldn't take from him"` (`00:47`, `03:45`, `13:24`).
4. **Deadpan Bathetic Deflation (Anti-Melodrama Release Valve):** Every 4–6 minutes of heavy tragedy or cosmic grandeur is punctured by a single dry, understated joke delivered in the exact same serious tone (`EXPELLED` diploma `ref1 05:22`; *"two Doctor Dooms. One of them was about four feet tall"* `ref1 10:33`; *"beaten by a school"* `ref2 08:23`; *"without the humility"* `ref2 26:35`).
5. **Restrained Understatement During Atrocities:** Never sensationalizes horror with dramatic adjectives. *"About sixteen million people died in that one night"* (`ref2 17:52`) hits exponentially harder because the narrator refuses to oversell it.
6. **Selective Direct Quotations:** 97%+ of the script is crisp third-person narration; direct character quotes are rationed strictly to **3–6 iconic thematic moments per video** (`"You have new gods now"`, `"Charles"`, `"No more mutants"`, `"Magneto was right"`, `"Yes"`), giving them maximum dramatic gravity.
7. **Pronoun / Name Evolution Tracking Character Arc:** Switching systematically from `"Victor"` -> `"Doom"` -> `"Victor"` (during unmasked humanity) and `"Max"` -> `"Erik"` -> `"Magneto"` -> `"Max"` (`25:58` permanent switch) reinforces identity growth subconsciously.
8. **Mythic Present-Tense Outro Shift + Zero-CTA Curtain Drop:** Stepping into timeless present tense or philosophical thesis in the final 45 seconds and ending cleanly on the final resolving chord (`1.4–4.8 s` unvoiced tail) with zero subscribe plugs or sponsor reads.

---

## 5. Programmatic Voiceover & ElevenLabs Production Guidelines

To reproduce this exact narration feel programmatically via the **ElevenLabs API** (and preserve exact alignment for Phase 2):

1. **Voice Profile Selection:** Warm, articulate male baritone (subtle British/Australian/Commonwealth cadence, crisp plosives, zero "announcer cheese" or breathless trailer rasp).
2. **ElevenLabs Synthesis Parameters (Starting Baseline):**
   - Model: `eleven_multilingual_v2` or `eleven_v3` (using `/v1/text-to-speech/{voice_id}/with-timestamps`).
   - `stability`: `0.55–0.65` (steady, composed, journalistic consistency; avoids erratic emotional spikes while retaining subtle pitch warmth).
   - `similarity_boost`: `0.75–0.85`.
   - `style`: `0.10–0.20` (restraint is key — high style exaggerates melodrama and breaks the dry documentary tone).
   - `speed`: `1.05–1.12` (pushes natural calm cadence into the `~190–205 WPM` target zone *without* sounding frantic).
3. **Chunked Synthesis with Context Conditioning (`previous_text` / `next_text`):**
   - Generate by **narrative paragraph / scene beat** (3–6 sentences, `~12–25 s` each), passing `previous_text` and `next_text` so intonation flows naturally across boundaries without API drift over 25–30 minutes.
   - Generate standalone dramatic verdict lines (`"Yes."`, `"But he hasn't."`, `"He said no."`) with explicit punctuation / emotional context so vocal pitch drops decisively rather than rising.
4. **Post-Synthesis Editorial Pause Controller (Critical Step!):**
   - Never leave raw TTS silences unedited. Inspect word-end to next-word-start gaps from ElevenLabs `alignment` JSON and programmatically normalize silence durations via FFmpeg (`atrim` + `concat` or silence-clamping) while shifting timestamps accordingly:
     - **Intra-sentence / comma pause:** cap at `120–250 ms`.
     - **Standard sentence boundary:** cap at `280–450 ms`.
     - **Paragraph / micro-pivot beat:** set to `500–750 ms`.
     - **Tagged `[DRAMATIC_BEAT]` / act pivot:** set to `850–1,250 ms` (never `> 1,350 ms` mid-video).
     - **Final closing chord tail:** `1,500–4,500 ms` unvoiced visual hold.
5. **Word-Level Emphasis Control:**
   - Rely primarily on script syntax (short standalone sentences, end-of-clause placement of stressed nouns, dashes/commas before twist words like `"is... Doctor Doom"`, `"got... bored"`) rather than artificial SSML shouting.
