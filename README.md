# Narrated video tools

Narrated walkthroughs, narrated shorts, clips and edits from the command line, on Windows and macOS. One install serves many brands or clients.

Build a narrated MP4 from an episode written in YAML. Each scene can render a slide, use a still image, or record a Python scenario in headless Chromium. ElevenLabs provides narration and word timings. FFmpeg aligns the pictures to the audio and writes the subtitles.

## Try the sample

Install Python 3.11 or later, uv, FFmpeg with the subtitles filter, and ffprobe. Clone the repository and run the sample.

```sh
git clone --branch main https://github.com/luiscosio/video-tools.git
cd video-tools/example
uv run --project .. video-tools check demo
uv run --project .. playwright install chromium
uv run --project .. video-tools slides demo
```

The sample contains only an episode YAML. The shared title and image templates render locally. A project can override them in its own `slides/` directory. For narration, copy `.env.example` to `.env` and set `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` for a voice you have permission to use. Set `ELEVENLABS_MODEL_ID` to override the model. The voice command contacts ElevenLabs and may incur charges. Repeated builds reuse cached narration when the text, model and voice match.

```sh
uv run --project .. video-tools voice demo
uv run --project .. video-tools build demo
```

The MP4 and SRT appear under `output/demo/`. Use `qa` to run a screen scenario with assertions, `record` to capture it, or `all` to produce the episode.

`walkthrough` is a second sample with a recorded browser scenario: `uv run --project .. video-tools all walkthrough`.

## Clips and edits

Install the extra once with `uv sync --extra clips`. It transcribes on an NVIDIA GPU when there is one and on the CPU otherwise.

```sh
uv run --extra clips video-tools clips suggest recording.mp4   # writes output/<name>/clips.yaml
uv run --extra clips video-tools clips make output/<name>/clips.yaml --only clip-01
uv run --extra clips video-tools edit my-edit.yaml
uv run --extra clips video-tools transcribe recording.mp4 --language es
```

`clips suggest` ranks moments by raised voice, reactions and pace. It's a first pass: read `clips.yaml`, fix the times, add titles and delete what you don't want. Clips come out 1080×1920 with word captions. When the recording has separate voice and game tracks, the tool balances them and dips the game while someone talks. With a `camera` rectangle, vertical clips put the camera above the game.

An edit file joins pieces of one or more recordings:

```yaml
source: recording.mp4
format: wide            # wide, vertical or square
captions: lines         # words, lines or none
cut_silence: 1.5        # drop longer pauses, in seconds
audio: {voice: 1, game: 2}
title: {text: My video, seconds: 2.5}
music: {file: song.mp3, volume: -24}
segments:
  - {start: "0:57", end: "1:10"}
  - {start: "2:05", end: "2:12", speed: 2}
output: my-video.mp4
```

## Shorts

A short is a script, a voice, and drawings timed to the words. It belongs to a tenant and needs Node and pnpm.

```sh
uv sync --extra shorts
uv run video-tools --tenant <tenant> short new my-episode "My title" --look paper --language en
uv run video-tools --tenant <tenant> short check my-episode     # script, sources, phrasing
uv run video-tools --tenant <tenant> short voice my-episode     # ElevenLabs, costs credits
uv run video-tools --tenant <tenant> short stills my-episode    # one picture per scene
uv run video-tools --tenant <tenant> short render my-episode --draft
uv run video-tools --tenant <tenant> short render my-episode
```

Use `voice --recording me.wav` for your own recording. A take of the same script is reused, so running `voice` twice is charged once. The final render refuses a narration that matches less than 95% of the script or uses a voice the tenant didn't list. It writes `master.mp4`, a 1440-wide copy, the cover, subtitles and a contact sheet.

Looks live in `remotion/src/looks/`. An episode draws its scenes in `art/<look>.tsx`:

| Look | What it is |
|---|---|
| `paper` | Cut-paper collage |
| `desk` | Objects on a desk, one travelling camera |
| `desk-3d` | The desk in three.js |
| `cinema` | Lit 3D stage behind the type |
| `cardboard` | Type over cardboard dioramas |
| `directed` | Dark technical diagrams |
| `presenter` | Slides with a presenter in front |
| `blueprint`, `doodle` | Square explainers |

`looks` in `episode.json` adds variants: `{"workshop": {"uses": "directed", "props": {"backgroundVideo": "media/workshop.mp4"}}}` draws the `directed` art over a video.

For Blender pictures or video, write `art/blender.py` with the materials and lights in `blender/kit.py`, then run `short blender my-episode`. uv downloads Blender as a Python package the first time (Windows or Apple Silicon). Files land in `output/<episode>/media/`, where any look loads them as `media/<file>`.

The presenter look needs a video with a transparent background. From a green screen:

```sh
ffmpeg -i green.mp4 -vf "chromakey=0x00b140:0.16:0.07,despill=type=green:mix=0.4,scale=800:-2,format=yuva420p" -c:v libvpx-vp9 -pix_fmt yuva420p -auto-alt-ref 0 -crf 20 -b:v 0 presenter.webm
```

An episode can have its own `score.py` with `effects(props, rng)` and `music(props, length)`. Without one it gets a quiet synthesized bed.

## Tenants

A tenant is a brand or client with its own folder in `tenants/`, which this repo ignores:

```text
tenants/<slug>/
  tenant.yaml   brand, voices, clip defaults, walkthrough projects
  .env          its own keys (optional)
  input/        recordings; commands find them by name
  output/       everything generated
  episodes/     its shorts
  assets/       pictures its shorts share
```

`src/video_tools/tenants.py` documents `tenant.yaml`.

```sh
uv run video-tools tenants                              # list them
uv run video-tools run <tenant> -- check <episode>      # run that project's own command
uv run video-tools --tenant <tenant> clips suggest recording.mp4
```

Keys go in `tenants/<slug>/.env`. The `.env` next to this file (copy `.env.example`) fills in whatever a tenant doesn't set.

## Use in a project

Keep episode scripts in `episodes/<slug>/episode.yaml`, browser flows in `scenarios/<name>.py` and branded templates in `slides/`. A scenario exports `run(rec, **params)`. Use YAML for narration, scene ordering and parameters. Keep clicks, waits and assertions in Python. Credentials, recordings and generated audio belong outside source control.

Install the shared code from main with `uv add "narrated-video-tools @ git+https://github.com/luiscosio/video-tools.git@main"`. Commit the resulting uv lockfile. Use `uv lock --upgrade-package narrated-video-tools` to adopt a newer revision.

Existing project CLIs can keep their own module names and configuration. Add `from video_tools import PIPELINE_PATH` and `__path__.append(PIPELINE_PATH)` in the project video package's `__init__.py`. Modules in that directory take precedence. The shared modules resolve relative imports in the same project package, so each client's paths, voice authorization and recording hooks stay scoped to that project. See `src/video_tools/config.py` for a standalone configuration.
