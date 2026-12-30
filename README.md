# OHAO Engine

**The site: https://qervas.github.io/ohao_engine_showcase/** · **The book: https://qervas.github.io/ohao_engine_showcase/book/**

**A C++20 / Vulkan game engine built to be driven by AI agents, with a real-time renderer checked against its own path
tracer.**

<p align="center">
  <img src="images/after-rain.webp" width="100%" alt="Moonlight Arcade after rain, rendered with OHAO’s real-time path tracer">
  <br>
  <sub>After Rain. <a href="https://qervas.github.io/ohao_engine_showcase/#after-rain">Compare Hybrid and real-time path tracing from the crossing</a>.</sub>
</p>

## What it is

- **Made for agents.** Every authoring operation goes through one typed API with undo. Scenes are canonical files with
  a published schema. Worlds step deterministically and replay exactly. A live session is driven over MCP.
- **A renderer with a referee.** One material model, OpenPBR Surface, runs in both the hybrid deferred frame and the
  path tracer. The path tracer is held to closed-form results, and the deferred frame is held to the path tracer.
- **Games as modules.** A game is a library built against the engine's SDK, loaded at start and reloaded live with its
  state carried across.

## Showcase

All images are rendered by OHAO.

### The Dancer

[![A woman in a red dress spins in shallow black water](film/the-dancer-loop.webp)](https://qervas.github.io/ohao_engine_showcase/#the-dancer)

A 36-second short film. The dress, the hair and the water are simulated, and the offline path tracer rendered every frame
on one laptop. [Watch it with sound](https://qervas.github.io/ohao_engine_showcase/#the-dancer); the credits are below the film.

### After Rain

| Night delivery | Midnight oden |
| --- | --- |
| ![Neon on the cab of a delivery truck](images/after-rain-cab-pt.webp) | ![A lantern-lit food stall](images/after-rain-food-pt.webp) |

The cover and both close-ups use OHAO’s real-time path tracer with DLSS Ray Reconstruction.
[Drag across the wet road](https://qervas.github.io/ohao_engine_showcase/#after-rain) to compare the two renderers at the same instant.

### First light

![Ferns in low morning light under a canopy of trees](images/forest-morning.webp)

The forest floor in the real-time renderer. [Watch the camera drift through the mist](images/forest-drift.webp)
or [compare motion blur off and on](https://qervas.github.io/ohao_engine_showcase/#forest).

### Materials and lighting

<table>

  <tr>
    <td><img src="images/showcase_glass_deferred.jpg" alt="Glass, deferred"></td>
    <td><img src="images/showcase_glass_pt.jpg" alt="Glass, path traced"></td>
  </tr>
  <tr>
    <td><sub><b>Glass, real time.</b> Clear, frosted, amber, a thin-walled bubble with a thin film, and anodised metal.
    Each fragment traces its way through the solid with ray queries.</sub></td>
    <td><sub><b>The same glass, path traced</b> at 256 samples per pixel with no denoiser: the reference the real-time
    image is judged against.</sub></td>
  </tr>
  <tr>
    <td><img src="images/showcase_subsurface.jpg" alt="Subsurface materials"></td>
    <td><img src="images/showcase_materials_pt.jpg" alt="Layered OpenPBR materials, path traced"></td>
  </tr>
  <tr>
    <td><sub><b>Subsurface:</b> skin-like, marble, jade and a diffuse reference.</sub></td>
    <td><sub><b>OpenPBR's layers, path traced:</b> car paint (coat), velvet (fuzz), brushed metal (anisotropy) and
    lacquered wood.</sub></td>
  </tr>
  <tr>
    <td><img src="images/showcase_boombox.jpg" alt="The Boom Box in a room"></td>
    <td><img src="images/showcase_slice_hud.jpg" alt="The first-person combat slice"></td>
  </tr>
  <tr>
    <td><sub><b>The Boom Box</b> in a lit room: its emissive panel, two lamps, TAA and bloom.</sub></td>
    <td><sub><b>A first-person combat slice:</b> two skinned enemies, the player's arms and rifle, and the HUD.</sub></td>
  </tr>
</table>

## Source and licence

The engine is in active development. Its source is not public.

It is licensed under the **OHAO Engine License** (source-available, not open source):
- free for games and apps that show "Made with OHAO";
- no competing engine;
- no use for machine learning.

For access or licensing, contact [@Qervas](https://github.com/Qervas).

## Credits

- After Rain uses Epic Games’ MetaHuman characters and Noto Sans JP and Noto Serif JP for signage.
- The forest uses Epic Games’ Megaplants. Ground materials powered by [Poly Haven](https://polyhaven.com/).
- The following models come from the Khronos glTF sample library:
  - FlightHelmet: CC0, donated by Microsoft.
  - Boom Box: CC0, Microsoft.
- OHAO rendered the scenes and lighting shown here.

Text and images © 2024-2026 Qervas. All rights reserved, except the third-party models credited above, which remain
under their own licences.

<!-- OHAO-CANARY 31ddf043-1d61-4c30-b35c-ae50b9efec32 -->
