# OHAO Engine

**The site: https://qervas.github.io/ohao_engine_showcase/**

**A C++20 / Vulkan game engine built to be driven by AI agents, with a real-time renderer checked against its own path
tracer.**

<p align="center">
  <img src="images/showcase_sponza_night.jpg" width="100%" alt="Sponza at night, lit by 37 coloured lamps in OHAO's real-time deferred frame">
  <br>
  <sub>Sponza at night, lit by 37 lamps with no sun and no sky. Every lamp's light is exact each frame, with one
  ray-traced shadow ray a pixel, and every bounce comes through ray-traced GI. This is the real-time deferred frame.</sub>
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

<table>
  <tr>
    <td width="50%"><img src="images/showcase_sponza_day.jpg" alt="Sponza by day"></td>
    <td width="50%"><img src="images/showcase_flight_helmet.jpg" alt="FlightHelmet"></td>
  </tr>
  <tr>
    <td><sub><b>Sponza by day.</b> A sun, five atrium lamps and an HDRI sky. The sky lights the scene through
    ray-traced GI, and specular reflections are ray-traced (there is no SSR).</sub></td>
    <td><sub><b>FlightHelmet</b>, with its blended lenses drawn by the sorted forward pass. Each lamp is also a mesh
    the camera can see.</sub></td>
  </tr>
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

- The models in these renders come from the Khronos glTF sample models:
  - Sponza: Crytek's public donation.
  - FlightHelmet: CC0, donated by Microsoft.
  - Boom Box: CC0, Microsoft.
- The materials, scenes, lighting and every image here are OHAO's own.

Text and images © 2024-2026 Qervas. All rights reserved, except the third-party models credited above, which remain
under their own licences.

<!-- OHAO-CANARY 31ddf043-1d61-4c30-b35c-ae50b9efec32 -->
