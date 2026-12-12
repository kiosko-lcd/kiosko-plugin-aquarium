# kiosko-plugin-aquarium

Your AI agent sessions as **fish in a big, calm aquarium** for the office screen. Working fish swim about their spot and breathe bubbles; what needs you **comes to the glass, faces you with a big tag** (its project, what it wants and for how long, the longest waiting in front) and taps on it now and then. A finished one **rises to the surface** waiting for food (the next task), a pull request **opens the treasure chest**, an API error **clouds the water with ink**, a stopped session **sleeps on the bottom** by the cave, and subagents are **fry** following their fish. Now and then, **feeding time**.

A plugin for [Kiosko](https://github.com/kiosko-lcd/kiosko), the widget mosaic for small USB LCD panels.

![Aquarium](docs/aquarium.png)

![A minute in the aquarium](docs/demo.gif)

## Install

In Kiosko, **Plugins → Install from npm** → `kiosko-plugin-aquarium`, then restart Kiosko. Or from a terminal:

```sh
npm install --prefix ~/.config/kiosko/plugins kiosko-plugin-aquarium
```

(macOS: `~/Library/Application Support/Kiosko/plugins`, Windows: `%APPDATA%\Kiosko\plugins`.)

## Requirements

- The `agents/sessions` source from [kiosko-plugin-agents](https://github.com/kiosko-lcd/kiosko-plugin-agents) (each session is a fish). Its 0.4.0 adds what the tank shows when the agents say it: the model (big or small fish), subagents (fry), tokens or cost (the fish's size), an API error (ink) and a pull request (the chest).
- Optional: `weather/current` from [kiosko-plugin-weather](https://github.com/kiosko-lcd/kiosko-plugin-weather), for darker water under clouds and rain, and drops on the surface.
- Optional: `calls/active` from [kiosko-plugin-calls](https://github.com/kiosko-lcd/kiosko-plugin-calls), for you (the little banded fish of the anemone) on the phone while you are in a call.
- Kiosko 0.2.17 or later (sources that read other sources).

## What it does on your machine

- **Reads** the sources `agents/sessions` and, when their plugins are installed, `weather/current` and `calls/active` (declared in `permissions.sources`). It asks nothing of the network, runs no programs and reads no files of yours.
- **Writes** `day.json` in its own data folder: today's tally for feeding time (turns finished, how many with a pull request, how long the fish waited for you at the glass, and the state of each session at the last look, by id only). A new day starts it again.

## Widget

### Aquarium — `aquarium/tank`

| What a session does | What its fish does |
|---|---|
| working, a tool running | swims with energy about its spot, breathing bubbles |
| working, thinking (no tool) | slow turns |
| asks for a permission | **comes to the glass and faces you**, with a **big tag**: its project, how long it has waited and «needs permission»; the one waiting longest is the nearest (the biggest, on the right), the others queue to its left; now and then it **taps on the glass** (it moves: no flashes, WCAG 2.3.1) |
| asks a question or waits for your input | the same, «has a question» |
| finished its turn | **rises to the surface**, mouth open for food; its project and «done» in the strip above the water |
| opened a pull request | the **treasure chest** on the sand opens, with a pearl (and bubbles when it just did) |
| its last answer was an API error | a **cloud of ink** and turbid water around it |
| silent for half the source's zombie time, or three failed commands in a row | **sleeps on the bottom** by the cave, eyes closed |
| has subagents at work | **fry** follow it: three at most, then `+N` |
| runs on a big model (opus, pro…) | a **bigger, showier fish** (long golden-edged fins, bright scales); small models (haiku, mini, local) a smaller one |

- **Species and colour** by kind of agent: Claude Code a flowing-finned coral fish, Codex a green tang-like fish with a yellow tail, Gemini CLI a violet disc, Antigravity and Kimi slim darts, Qwen Code a puffer, OpenCode a spotted one…; any other a species and colour of its own. All drawn by the code.
- **Size** with the session's tokens (or cost), within limits.
- Every fish keeps its spot in the water while there is room: one going to the glass or the surface leaves a gap and the others don't move. What doesn't fit is a `+N`.
- **Light by the real hour**: dawn, day with sunbeams and caustics, dusk, and the tank's bluish lamp at night. With the weather plugin, darker water under clouds and rain, and drops on the surface.
- **You** are the little banded fish of the anemone by the glass, on the phone during your calls (with the calls plugin).
- **Urgent** while something waits at the glass (it keeps its tile); idle with nobody in.
- **Sizes**: a bar (1920×462) and medium tiles (800×480, 320×240) show the whole tank, its width the tile's shape; a small screen (an ESP32's 172×320), a tall tile or an **e-ink** panel the fish that waits longest as a card (its project, what it wants, how long, how many more, and how many are working), black on white on e-ink.
- **Taps** (touch screens): a fish opens a card with its project, agent, model, state, tokens, cost, subagents and pull request; on small screens each tap shows the next one at the glass.
- **Costs little at rest**: the tank of the moment (water, light, sand, rocks, plants) is composed once per size and kept; at rest only the fish are painted again, **once a minute**, and a **short gesture** (3 s: they swim a little, breathe, tap on the glass) plays now and then, never while all sleep. Long animations only in feeding time.

| Option | Type | Default | |
|---|---|---|---|
| `labels` | `agent` · `state` · `none` | `agent` | The project by each fish and, under it, the agent or what it does. `none` for privacy (the tags show only the kind of agent). |
| `light` | `clock` · `day` · `dusk` · `night` | `clock` | The light by the hour, or always the same. |
| `sizeBy` | `tokens` · `cost` · `none` | `tokens` | What makes a fish grow. |
| `you` | text | `You` | Your name, while you are on the phone. |
| `showYou` | boolean | `true` | You in the anemone. |
| `showFry` | boolean | `true` | Subagents as fry. |
| `showWeather` | boolean | `true` | The weather in the water. |
| `projects` | filter | all | Which sessions swim in: names or patterns of project, repository or folder (`web-app, acme-*, !scratch`). |
| `agents` | filter | all | Which kinds of agent swim in (`claude, codex`, `!gemini`). |
| `senior`, `junior` | text | | Models of the big, showy fish and of the small ones (words of the model's name, or patterns with `*`). |

## Interlude

### Feeding time! — `aquarium/feeding`

Now and then, your aquarium full screen for half a minute (30–40 s, 6 frames a second): food falls from the top, **the real fish of the moment** rise to eat (**the ones that finished eat first**, the sleepers wake up last) and, at the end, **today in the tank**: turns finished, how many with a pull request, and how long they waited for you in all.

![Feeding time](docs/feeding.jpg)

- **Never while something waits for you** at the glass (a permission or a question): the screen should show that, not a show. Nor with nobody in, unless `showEmpty`.
- Add it in Kiosko → Screens → Interludes like any other: every 30 minutes for 34 seconds is `everyMs: 1800000`, `maxSeconds: 34`.

Options: those of the widget, and:

| Option | Type | Default | |
|---|---|---|---|
| `seconds` | number | `34` | How long it lasts, 30 to 40 seconds (if the slot lets it). |
| `showEmpty` | boolean | `false` | Also with an empty tank. |

## Pictures

| | |
|---|---|
| Light | [day](docs/aquarium.png) · [dusk, on the phone (in Spanish)](docs/aquarium-es-dusk.png) · [night (in German)](docs/aquarium-night.png) |
| Smaller screens | [800×480, 320×240, ESP32 172×320, e-ink 400×300](docs/screens.png) |
| Moving | [the README's clip](docs/demo.gif) · [feeding time (video)](docs/feeding.webm) |

Painted with the sample tank (made-up sessions): `node scripts/screenshots.ts`; the clips and a one-minute demo video by `scripts/video.sh` (`scripts/video.ts` paints, `ffmpeg` in Docker encodes).

## Art

There are no pictures: the water, the light, the sand, the cave, the plants, every fish, the chest and the anemone are **drawn by the code** at run time, in a flat illustrated style. See [NOTICE](NOTICE).

## Development

```sh
npm install
npm test          # node:test
npm run check     # TypeScript
npm run build     # dist/index.js, what Kiosko loads
```

To try it in a running Kiosko without publishing: `kiosko plugins link .` and restart Kiosko. `scripts/e2e-sandbox.sh` runs it in a sandboxed Kiosko with your real sessions, read only, and measures it.

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
