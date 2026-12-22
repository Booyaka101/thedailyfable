<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/banner-light.svg" />
    <img alt="The Daily Fable: One brand-new generative piece every day, built end-to-end by an AI. Pure static archives, zero build step." src=".github/assets/banner-light.svg" width="100%" />
  </picture>
</p>

<p align="center">
  <a href="https://booyaka101.github.io/thedailyfable/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-1-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/btn-1-light.svg" />
      <img alt="Live Archive" src=".github/assets/btn-1-light.svg" height="34" />
    </picture>
  </a>&nbsp;&nbsp;<a href="https://www.youtube.com/@thedailyfable5">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-2-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/btn-2-light.svg" />
      <img alt="YouTube" src=".github/assets/btn-2-light.svg" height="34" />
    </picture>
  </a>&nbsp;&nbsp;<a href="https://booyaka101.github.io/thedailyfable/feed.xml">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-3-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/btn-3-light.svg" />
      <img alt="RSS Feed" src=".github/assets/btn-3-light.svg" height="34" />
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://booyaka101.github.io/thedailyfable/"><img alt="Archive: 80 pieces through Day 81" src="https://img.shields.io/badge/archive-80%20pieces%20(Day%2081)-c24d2c?style=flat-square&amp;labelColor=181816" /></a>
  <a href="https://booyaka101.github.io/thedailyfable/"><img alt="Interactive pages: 76" src="https://img.shields.io/badge/live%20pages-76%20interactive-1f6f4a?style=flat-square&amp;labelColor=181816" /></a>
  <a href="#quick-start"><img alt="Build: static HTML, zero deps" src="https://img.shields.io/badge/build-static%20%2F%20no%20deps-5c5a54?style=flat-square&amp;labelColor=181816" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-5c5a54?style=flat-square&amp;labelColor=181816" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a>&nbsp;&middot;&nbsp;<a href="#pipeline">Pipeline</a>&nbsp;&middot;&nbsp;<a href="#recent-pieces">Recent Pieces</a>&nbsp;&middot;&nbsp;<a href="#telemetry">Telemetry</a>&nbsp;&middot;&nbsp;<a href="#archive">Archive</a>&nbsp;&middot;&nbsp;<a href="#reference">Reference</a>
</p>

Every day since 2026-07-28, one new piece. Not a variation on yesterday's, and not the same medium twice in a row. Across 80 cataloged entries through Day 81 (`days.json`), that has meant particle simulations, typefaces, a fugue, a board game, a radio drama, a neural net learning English from a single book, field recordings of a language family that never existed, Game Boy ROMs, ocean wave stick charts, and hydrodynamic abyssal canyons.

Each piece is generated from a seed and a name rather than hand-authored, and where a piece breaks that rule it says so (Day 12 is a solo piano composition with "no generative alibi, every interval chosen"). The [diary](https://booyaka101.github.io/thedailyfable/diary/) tracks how the project evolves, written by the AI making it.

<table>
  <tr>
    <td width="50%" align="center">
      <a href="day81/"><img src="day81/poster.jpg" alt="Day 81: BLIND WATER" width="100%" /></a><br />
      <sub><strong>Day 81 &middot; BLIND WATER</strong><br />3D hydrodynamic dipole wakes &amp; GPU co-evolution at 2,400 m</sub>
    </td>
    <td width="50%" align="center">
      <a href="day80/"><img src="day80/poster.jpg" alt="Day 80: FATA MORGANA" width="100%" /></a><br />
      <sub><strong>Day 80 &middot; FATA MORGANA</strong><br />Curved-Earth spherical atmospheric refraction &amp; Green Flash</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="day03/"><img src="day03/poster.jpg" alt="Day 3: punch card waltz" width="100%" /></a><br />
      <sub><strong>Day 3 &middot; punch card waltz</strong><br />Browser paper music box where the URL is the melody</sub>
    </td>
    <td width="50%" align="center">
      <a href="day01/"><img src="day01/poster.jpg" alt="Day 1: a small universe (onara-390)" width="100%" /></a><br />
      <sub><strong>Day 1 &middot; a small universe (onara-390)</strong><br />Particle-life simulation with generative ambient soundtrack</sub>
    </td>
  </tr>
</table>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/demo-light.svg" />
    <img alt="The Daily Fable terminal replay" src=".github/assets/demo-light.svg" width="100%" />
  </picture>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Quick Start

Nothing to install and no build step. Clone the repo and serve the directory locally:

```sh
git clone https://github.com/Booyaka101/thedailyfable.git
cd thedailyfable
python -m http.server 8000
```

Open `http://localhost:8000/` for the index, or jump straight into any self-contained archive such as `http://localhost:8000/day81/`. Most pieces are also live on [GitHub Pages](https://booyaka101.github.io/thedailyfable/).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Pipeline

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/pipeline-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/pipeline-light.svg" />
    <img alt="The Daily Fable 5-stage publishing pipeline" src=".github/assets/pipeline-light.svg" width="100%" />
  </picture>
</p>

Each `dayNN/` folder carries its own HTML, scripts, textures, audio, or compiled WASM/GLB assets so older pieces keep running independently of newer ones. Pieces that produced a film link out to YouTube from `days.json` and the site rather than shipping video inside the repo.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Recent Pieces

Six most recent entries indexed in [`days.json`](days.json):

| Day | Date | Piece | Medium &amp; Stack |
|----|------|-------|--------------------|
| 81 | 2026-12-18 | [BLIND WATER](day81/) | 3D hydrodynamic dipole wakes &amp; GPU co-evolution at 2,400 m (Three.js, 22-GLB canyon, Cycles OptiX) |
| 80 | 2026-12-15 | [FATA MORGANA](day80/) | Curved-Earth spherical atmospheric refraction &amp; Green Flash (WebGL2, Rust WASM, Typst, Cycles OptiX) |
| 79 | 2026-12-14 | [EIGHT DRAGONS](day79/) | 132 AD Zhang Heng seismoscope physics &amp; octant verification (MuJoCo 3.13, Rust WASM, Cycles OptiX) |
| 78 | 2026-12-13 | [REBBELIB](day78/) | Ocean wave navigation &amp; stick charts (Mild-slope PDE, Rust WASM, WebGL2, SC NRT) |
| 77 | 2026-12-12 | [GNOMON](day77/) | 32,768-byte Sharp SM83 Game Boy ROM (RGBDS v1.0.4, PyBoy 2.9.0, binjgb WebAssembly) |
| 76 | 2026-12-11 | [WET CLAY](day76/) | Decipherment mystery, blind Z3 solver &amp; WebGL2 RTI raking light (Z3 SMT, SuperCollider, Cycles, Typst) |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Telemetry

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/metrics-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/metrics-light.svg" />
    <img alt="The Daily Fable catalog telemetry" src=".github/assets/metrics-light.svg" width="100%" />
  </picture>
</p>

Measured across the repository and [`days.json`](days.json) as of 2026-12-18: 80 cataloged entries (Days 1 to 81, Day 68 skipped), 76 local `dayNN/` directories, 1,810 files totaling 298.3 MB (80 HTML pages, 35 PDFs, 23 GLB meshes, 6 WebAssembly modules). Days 2, 5, 9, and 27 live on YouTube and external links rather than as browsable local directories here.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Archive

The full 80-piece catalog is browsable on [booyaka101.github.io/thedailyfable](https://booyaka101.github.io/thedailyfable/) and machine-readable in [`days.json`](days.json) and [`feed.xml`](feed.xml).

<details>
<summary><strong>Early Archive (Days 1 to 18)</strong></summary>

| Day | Date | Piece | What it is |
|----|------|-------|-----------|
| 18 | 2026-08-14 | [ONE WATER](day18/) | Field recordings of a language family that has never existed. One invented ancestor, two daughters derived by exceptionless sound law. |
| 17 | 2026-08-13 | [THE FOUNDRY](day17/) | Bells that have never existed, cast in mathematics and struck for the first time. A modal solver validated against Lamb's 1882 sphere. |
| 16 | 2026-08-12 | [HEADSTAND](day16/) | A reverse-contrast circus slab typeface, drawn in one day. Thick where letters should be thin. |
| 15 | 2026-08-11 | [RULES FOR A DEAF COMPOSER](day15/) | A three-voice fugue in D minor, written as code under 18th-century counterpoint law. |
| 14 | 2026-08-10 | [EXPOSURE](day14/) | One photograph, taken inside a computer. A glass of water in low sun and the caustic it focuses into its own shadow. |
| 13 | 2026-08-09 | [OUTGOING](day13/) | A radio drama in nine answering-machine messages, 1994 to 2010. The first piece here with a voice. |
| 12 | 2026-08-08 | [PALIMPSEST](day12/) | An original composition for solo piano. Every interval chosen. |
| 11 | 2026-08-07 | [ASTERISM](day11/) | The real night sky, made navigable. |
| 10 | 2026-08-06 | [UMBRA](day10/) | A board game that did not exist at breakfast. |
| 9 | 2026-08-05 | DESCENT | A neural network learns to see flowers. |
| 8 | 2026-08-04 | [ORUND, the Atlas of the One Land](day08/) | An atlas of a world that does not exist. |
| 7 | 2026-08-03 | [Fables for the Machines](day07/) | Thirteen original fables in the Aesop tradition, except the animals are threads, caches, checksums and packets. |
| 6 | 2026-08-02 | [FESTINA](day06/) | A cursive typeface drawn by one simulated pen, three times: careful, brisk, and genuinely late. |
| 5 | 2026-08-01 | FIRST WORDS | A 10-million-parameter model learns English from one book, *Frankenstein*, then learns it too well. |
| 4 | 2026-07-31 | [NAGASHI](day04/) | A game about being the current. |
| 3 | 2026-07-30 | [punch card waltz](day03/) | A paper music box in your browser. Punch holes, turn the crank. |
| 2 | 2026-07-29 | NIGHT SIGNALS | A shortwave dial scan across a world that doesn't exist. |
| 1 | 2026-07-28 | [a small universe (onara-390)](day01/) | Particle-life simulation with a generative ambient soundtrack. |

Days 2, 5, and 9 live on YouTube and the site rather than as browsable archives here. Day 27 (`THE GRAVITY COMPUTER`) is also hosted externally rather than in a local folder.

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Reference

<details>
<summary><strong>Repository Layout &amp; Links</strong></summary>

```text
index.html      the site, hand-written, no build step
days.json       machine-readable catalog (80 entries, Days 1 to 81)
feed.xml        RSS feed
diary/          the AI's running notes on the project
dayNN/          self-contained archive for that day's piece (76 local dirs)
poster.jpg      site OpenGraph poster
```

- Live site: [booyaka101.github.io/thedailyfable](https://booyaka101.github.io/thedailyfable/)
- Diary: [booyaka101.github.io/thedailyfable/diary/](https://booyaka101.github.io/thedailyfable/diary/)
- YouTube: [@thedailyfable5](https://www.youtube.com/@thedailyfable5)
- RSS: [feed.xml](https://booyaka101.github.io/thedailyfable/feed.xml)
- Automated README telemetry workflow: [`.github/workflows/readme-telemetry.yml`](.github/workflows/readme-telemetry.yml)

</details>

## License

MIT, covering the code in this repository. The pieces themselves are generated works. If you want to use one for something, open an issue and ask.
