# Baked Lightmap Companion — Asset Contract

**Status:** contract only (v1.4.0). No baker, no runtime support yet. This
document fixes the interchange format first, so a companion baker app and the
viewer can be built independently against it.

## Why a companion, not in-browser baking

- Baking is minutes of blocking compute per scene — unacceptable inside an
  interactive viewer session.
- Arbitrary glTF models carry no lightmap UV guarantee; a baker must
  author (or verify) a second UV set, which needs UX and progress reporting.
- Quality control (texel density, seams, denoising) belongs in a tool with
  a preview loop, not in a headless pass.

So: bake elsewhere, consume here.

## Asset layout (sidecar next to the model)

```
zwaluw_site.glb
zwaluw_site.lightmap.ktx2      # baked irradiance, sRGB-ish, compressed
zwaluw_site.lightmap.json      # manifest (this contract, versioned)
```

Manifest (`lightmap.json`, `contractVersion: 1`):

```json
{
  "contractVersion": 1,
  "model": "zwaluw_site.glb",
  "texture": "zwaluw_site.lightmap.ktx2",
  "uvSet": 1,
  "uvBounds": "unit-square, no overlap",
  "intensity": 1.0,
  "bakedAt": "2026-12-03T10:00:00Z",
  "baker": "mauc-baker 0.1.0",
  "sun": { "latitude": 52.09, "longitude": 4.31, "datetime": "2026-06-21T13:00:00Z" }
}
```

Rules:
1. `uvSet` is the TEXCOORD index carrying the lightmap UVs (usually 1 — never
   clobber the base-map UVs on set 0).
2. UVs must be non-overlapping within unit square (baker's responsibility;
   viewer trusts the manifest).
3. `sun` records the baked sun so the viewer can dim its realtime sun to
   match (or warn on mismatch) instead of double-lighting the scene.
4. Texture stays sRGB-transfer; the viewer must NOT apply a second gamma lift.

## Runtime application (viewer side, not yet implemented)

Planned settings shape (proposal — subject to change before implementation):

```typescript
models: [{
  url: '/zwaluw_site.glb',
  baked_lightmap: { url: '/zwaluw_site.lightmap.ktx2', intensity: 1.0 },
}]
```

On load the viewer assigns the texture to `material.lightMap` (with
`material.lightMapIntensity`), using `uvSet` from the manifest. When a model
carries a baked map, the realtime sun for that model dims to ambient-only so
baked + realtime never stack. Time-of-day scrubbing keeps working for
unbaked models; baked ones stay fixed (documented limitation, same as
every baked pipeline).

## Contact-shadow integration note

A future screen-space contact pass plugs into `PostProcessing` (see
`src/viewer/post_processing.ts`, `build_composer` + `depth_texture()`):
it needs the composer's depth texture, which nothing constructs yet on
purpose — no dead runtime until the pass lands.
