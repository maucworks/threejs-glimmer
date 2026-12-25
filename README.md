# Glimmer 3D Viewer

> **Live demo:** https://maucworks.github.io/threejs-glimmer/
> **npm:** https://www.npmjs.com/package/@maucworks/glimmer

A lightweight, interactive 3D model viewer for web applications with full TypeScript support. Drop it into any HTML element and display interactive 3D models with professional lighting and controls.

## Features

✅ **Full TypeScript Support** - Complete type definitions and IntelliSense
✅ **Multiple Formats** - ESM and CommonJS compatibility
✅ **Professional Lighting** - HDR environment maps and dynamic sun positioning
✅ **Interactive Controls** - Built-in orbit controls and model framing
✅ **Story Mode** - Create guided 3D presentations with slides and annotations
✅ **Section Box** - Interactive architectural section cutting with 6-axis clipping planes and filled caps
✅ **Solar Sun** - Algorithmic sun position from latitude, longitude and time (SunCalc) with elevation-based light
✅ **Outlines** - Angle-threshold edge outlines with clipping support for technical visualization
✅ **Transform Gizmos** - Move, rotate, and section-box gizmos for interactive editing
✅ **Edge Rendering** - Conditional and threshold edge detection for technical visualization
✅ **Framework Agnostic** - Works with React, Vue, Angular, or vanilla JavaScript
✅ **Mobile Optimized** - Responsive design with touch controls

## Installation

```bash
npm install @maucworks/glimmer
```

## Basic Implementation

### 1. HTML Setup

Create a container element in your HTML:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My 3D Viewer</title>
  </head>
  <body>
    <div id="model-viewer"></div>
    <script type="module" src="main.js"></script>
  </body>
</html>
```

### 2. TypeScript/JavaScript Implementation

```typescript
import { Glimmer } from '@maucworks/glimmer'

// Get your container element
const container = document.getElementById('model-viewer')!

// Create the viewer with your 3D model
const viewer = new Glimmer(container, {
  models: [
    {
      url: '/path/to/your-model.glb',
    },
  ],
})

// Initialize and you're done!
await viewer.initialize()
```

That's it! Your website now has a fully interactive 3D viewer with complete TypeScript support.

## TypeScript Integration

### Complete Type Safety

```typescript
import { Glimmer, type GlimmerSettings, type ModelSettings } from '@maucworks/glimmer'

// Fully typed configuration
const config: GlimmerSettings = {
  environment: {
    type: 'hdr',
    url: '/studio.hdr',
    transparent: false,
  },
  models: [
    {
      url: '/model.glb',
      color: 0xff0000,
      shadow: true,
      conditional_edges: {
        color: 0x000000,
        line_width: 2,
      },
    },
  ] satisfies ModelSettings[],
}

const viewer = new Glimmer(container, config)
await viewer.initialize()
```

### Available Types

```typescript
import type {
  GlimmerSettings,
  ModelSettings,
  EnvironmentSettings,
  SunSettings,
  EdgeSettings,
  Story,
  StorySlide,
  StoryManager,
  SectionBox,
  SectionBoxBounds,
  SectionCapOptions,
  OutlineMesh,
  OutlineMaterial,
  SectionBoxGizmo,
  SectionBoxManager,
  MoveGizmo,
  RotateGizmo,
} from '@maucworks/glimmer'
```

## Integration Examples

### React Component

```tsx
import React, { useEffect, useRef } from 'react'
import { Glimmer } from '@maucworks/glimmer'

interface ModelViewerProps {
  modelUrl: string
  width?: string
  height?: string
}

export function ModelViewer({ modelUrl, width = '100%', height = '400px' }: ModelViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const glimmerRef = useRef<Glimmer>()

  useEffect(() => {
    if (!containerRef.current) return

    // Create viewer
    glimmerRef.current = new Glimmer(containerRef.current, {
      models: [{ url: modelUrl }],
      environment: { type: 'sky' },
    })

    glimmerRef.current.initialize()

    // Cleanup on unmount
    return () => {
      glimmerRef.current?.dispose()
    }
  }, [modelUrl])

  return <div ref={containerRef} style={{ width, height }} className="model-viewer" />
}

// Usage in your React app
function ProductPage() {
  return (
    <div>
      <h1>Our Latest Product</h1>
      <ModelViewer modelUrl="/products/chair.glb" height="500px" />
    </div>
  )
}
```

### Vue Component

```vue
<template>
  <div ref="container" class="model-viewer" :style="{ width, height }" />
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { Glimmer } from '@maucworks/glimmer'

interface Props {
  modelUrl: string
  width?: string
  height?: string
}

const props = withDefaults(defineProps<Props>(), {
  width: '100%',
  height: '400px',
})

const container = ref<HTMLDivElement>()
let glimmer: Glimmer

onMounted(async () => {
  if (!container.value) return

  glimmer = new Glimmer(container.value, {
    models: [{ url: props.modelUrl }],
    environment: { type: 'hdr', url: '/lighting.hdr' },
  })

  await glimmer.initialize()
})

onUnmounted(() => {
  glimmer?.dispose()
})
</script>

<style scoped>
.model-viewer {
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}
</style>
```

### Vanilla JavaScript (ES6)

```html
<!DOCTYPE html>
<html>
  <head>
    <style>
      .viewer {
        width: 100%;
        height: 500px;
        border: 1px solid #ddd;
        border-radius: 8px;
      }
    </style>
  </head>
  <body>
    <div id="viewer" class="viewer"></div>

    <script type="module">
      import { Glimmer } from '@maucworks/glimmer'

      const container = document.getElementById('viewer')

      const glimmer = new Glimmer(container, {
        environment: {
          type: 'sky',
          sun: { intensity: 1.5 },
        },
        models: [
          {
            url: './models/demo.glb',
            shadow: true,
          },
        ],
      })

      glimmer.initialize().then(() => {
        console.log('3D viewer ready!')
      })
    </script>
  </body>
</html>
```

### Multiple Models

```typescript
const glimmer = new Glimmer(container, {
  environment: {
    type: 'hdr',
    url: '/studio-lighting.hdr',
  },
  models: [
    {
      url: '/models/chair.glb',
      color: 0x8b4513, // Brown chair
    },
    {
      url: '/models/table.glb',
      color: 0x654321, // Dark brown table
    },
  ],
})

await glimmer.initialize()
```

### Dynamic Model Loading

```typescript
// Start with empty viewer
const glimmer = new Glimmer(container)
await glimmer.initialize()

// Load models dynamically based on user selection
function showProduct(productId) {
  const modelUrl = `/products/${productId}.glb`
  glimmer.model_manager.clear_all()
  glimmer.model_manager.load_model(modelUrl)
}

// Example usage
document.getElementById('product-1').onclick = () => showProduct('chair')
document.getElementById('product-2').onclick = () => showProduct('table')
```

## StoryManager: Interactive 3D Presentations

Create guided 3D tours, architectural walkthroughs, and interactive presentations with the StoryManager. Think PowerPoint but for 3D scenes.

### Quick Example

```typescript
import { Glimmer, StoryManager } from '@maucworks/glimmer'

// Initialize Glimmer
const glimmer = new Glimmer(container, {
  models: [{ url: '/building.glb' }],
})
await glimmer.initialize()

// Create a story with multiple slides
const story = {
  title: 'Building Walkthrough',
  description: 'Guided tour of our architectural design',
  slides: [
    {
      title: 'Welcome',
      description: 'Overview of the entire building',
      camera: {
        position: [50, 30, 50],
        target: [0, 0, 0],
      },
      settings: {
        environment: { type: 'sky' },
      },
      annotations: [
        {
          type: '2d',
          position: [50, 50, 0],
          content: '<h2>Welcome!</h2><p>Use arrow keys to navigate</p>',
        },
      ],
    },
    {
      title: 'Main Entrance',
      description: 'Front facade with detail callouts',
      camera: {
        position: [20, 5, 0],
        target: [0, 3, 0],
      },
      settings: {
        environment: {
          type: 'sky',
          sun: { position: [10, 10, 5], intensity: 1.2 },
        },
      },
      annotations: [
        {
          type: '3d',
          position: [0, 3, 0],
          content: 'Main Entrance',
        },
      ],
    },
  ],
}

// Create StoryManager
const story_manager = new StoryManager(glimmer, story)

// Register navigation controls
story_manager.register_forward('#next-button')
story_manager.register_backward('#prev-button')
story_manager.register_home('#home-button')

// Or use keyboard shortcuts (arrow keys by default, customizable)
story_manager.register_keyboard()
// Custom keys:
story_manager.register_keyboard({ forward: ['ArrowRight', ' '], backward: ['ArrowLeft'], home: ['Home'] })
```

### Navigation Methods

```typescript
// Programmatic navigation
story_manager.next() // Go to next slide
story_manager.prev() // Go to previous slide
story_manager.home() // Go to first slide
story_manager.goto(2) // Go to specific slide (0-based)

// Get current state
const current = story_manager.current_slide // Index of current slide
const total = story_manager.total_slides // Total number of slides
```

### Animated Transitions

Slides cut instantly by default. Set a `transition` (per slide, or story-wide
default) for eased camera flights — the sun travels along when both slides
carry a solar datetime:

```typescript
const story = {
  title: 'Walkthrough',
  transition: { duration: 1500, easing: 'ease-in-out' },
  slides: [
    {
      id: 'morning',
      camera: { position: [50, 30, 50], target: [0, 0, 0] },
      settings: {
        environment: {
          type: 'sky',
          sun: { solar: { latitude: 52.09, longitude: 4.31, datetime: '2026-06-21T09:00:00Z' } },
        },
      },
    },
    {
      id: 'evening',
      camera: { position: [20, 5, 0], target: [0, 3, 0] },
      settings: {
        environment: {
          type: 'sky',
          sun: { solar: { latitude: 52.09, longitude: 4.31, datetime: '2026-06-21T18:00:00Z' } },
        },
      },
    },
  ],
}
```

Easings: `linear`, `ease-in`, `ease-out`, `ease-in-out` (unknown names fall
back to linear). Navigating mid-flight aborts the running transition;
`transitionend` reports `{ slide, cancelled }`.

### Story Events

Listen for slide changes to update your UI (events fire on the StoryManager itself):

```typescript
story_manager.addEventListener('slidechange', (event) => {
  const { current_slide, total_slides, slide } = (event as CustomEvent).detail

  // Update UI
  document.getElementById('title').textContent = slide.title
  document.getElementById('description').textContent = slide.description
  document.getElementById('counter').textContent = `${current_slide + 1} / ${total_slides}`
})
```

### Authoring Stories

Create stories programmatically by capturing the current view:

```typescript
// User positions camera and adjusts settings
// Then capture current state as a new slide
const new_slide = story_manager.capture_current_state('New View', 'Description of this perspective')

// Export the entire story as JSON
const story_json = story_manager.export_story()
console.log(JSON.stringify(story_json, null, 2))

// Save for later use
localStorage.setItem('my-story', story_json)
```

### Story JSON Format

Stories can be loaded from JSON files:

```json
{
  "title": "Architecture Walkthrough",
  "description": "A guided tour of the building",
  "slides": [
    {
      "id": "slide-1",
      "title": "Slide Title",
      "description": "Slide description",
      "camera": {
        "position": [x, y, z],
        "target": [x, y, z]
      },
      "settings": {
        "environment": {
          "type": "sky",
          "transparent": false,
          "sun": {
            "position": [x, y, z],
            "intensity": 1.0,
            "color": 16777215,
            "shadow": false
          }
        }
      },
      "annotations": [
        {
          "type": "2d",
          "position": [x, y, 0],
          "content": "<h3>HTML Content</h3>"
        },
        {
          "type": "3d",
          "position": [x, y, z],
          "content": "Label Text"
        }
      ]
    }
  ]
}
```

Load from JSON:

```typescript
const response = await fetch('/stories/walkthrough.json')
const story_data = await response.json()
const story_manager = new StoryManager(glimmer, story_data)
```

### Annotation Types

**2D Annotations** - HTML overlays positioned on screen:

```typescript
{
  type: '2d',
  position: [50, 80, 0],  // x%, y% from top-left, z unused (set to 0)
  content: '<p><strong>Title</strong><br/>Description</p>'
}
```

**3D Annotations** - Sprite labels positioned in 3D space:

```typescript
{
  type: '3d',
  position: [10, 5, 0],  // x, y, z in world coordinates
  content: 'Point of Interest'
}
```

### Example: Architecture Presentation

See `examples/story-demo.html` for a complete working example with:

- Navigation UI with buttons and keyboard shortcuts
- Slide counter and title display
- Styled 2D and 3D annotations
- Responsive layout

### Cleanup

```typescript
// Dispose StoryManager when done
story_manager.dispose()
```

## Solar Sun: Algorithmic Daylight

Instead of an HDR environment map, drive the sun from real-world coordinates. Give latitude, longitude and a timestamp — Glimmer computes the true solar position (via SunCalc) and derives light direction, intensity and color from the solar altitude. Light dims and warms toward sunrise/sunset and switches off at night.

```typescript
const glimmer = new Glimmer(container, {
  environment: {
    type: 'sky',
    sun: {
      color: 0xffffff, // midday reference color
      intensity: 2.2, // midday reference intensity
      solar: {
        latitude: 52.09,
        longitude: 4.31,
        datetime: '2026-06-21T13:00:00Z', // UTC unless an offset is included
      },
    },
  },
  models: [{ url: '/zwaluw_smooth.glb' }],
})

await glimmer.initialize()

// Scrub through the day: the sun follows automatically
glimmer.settings.update({
  environment: {
    type: 'sky',
    sun: {
      color: 0xffffff,
      intensity: 2.2,
      solar: { latitude: 52.09, longitude: 4.31, datetime: '2026-06-21T18:30:00Z' },
    },
  },
})
```

Notes:

- `solar` overrides both the static `position` and any HDR-based sun inference.
- Computed values are never written back to settings, so repeated updates can't drift.
- Helpers `solar_position()` and `solar_light()` are exported for custom use.

### Crisp shadows with CSM

On large sites a single shadow map spreads its texels too thin (blocky or
streaky shadows). Add a `csm` block to switch the sun to cascaded shadow maps —
tight per-cascade frustums that follow the camera:

```typescript
sun: {
  color: 0xffffff,
  intensity: 2.2,
  solar: { latitude: 52.09, longitude: 4.31, datetime: '2026-06-21T13:00:00Z' },
  csm: { cascades: 4, shadow_map_size: 4096, max_far: 600, split_mode: 'logarithmic' },
}
```

`max_far` is in meters; `0` (default) auto-fits the loaded models, so the
cascades always match the architectural scale of the scene. Set an explicit
value only to override. `split_mode` distributes the cascade range:
`logarithmic` (default) concentrates resolution near the camera, `practical`
blends logarithmic and uniform, `uniform` spreads evenly. The cascades refresh
every frame, so the shadows stay crisp while orbiting or scrubbing the time of
day. Omit `csm` to keep the classic single shadow map.

### Frozen shadow maps

Shadow maps live in light space, so orbiting never invalidates them. With
`shadow_frozen: true` they render once and are reused until the sun or the
models change — a big win with large maps on static scenes:

```typescript
sun: {
  color: 0xffffff,
  intensity: 2.2,
  solar: { latitude: 52.09, longitude: 4.31, datetime: '2026-06-21T13:00:00Z' },
  shadow_frozen: true,
},
```

### Shadow algorithms

Pick the algorithm with `shadow_type` (default: PCFSoft). VSM blurs acne away
entirely but can leak light through thin geometry — great for massive concrete,
risky for filigree like the zwaluw frame:

```typescript
sun: { color: 0xffffff, intensity: 2.2, shadow_type: 'vsm' } // 'basic' | 'pcf' | 'pcfsoft' | 'vsm'
```

### SSAO / GTAO contact grounding

Screen-space ambient occlusion darkens crevices and contact zones (pillar feet,
deck edges) where sun shadows can't reach. Strictly opt-in via post-processing
(`ssao`, `gtao`, or both):

```typescript
const glimmer = new Glimmer(container, {
  environment: { type: 'sky', sun: { color: 0xffffff, intensity: 2.2 } },
  models: [{ url: '/zwaluw_smooth.glb' }],
  postprocessing: {
    ssao: { enabled: true, kernel_radius: 16, min_distance: 0.1, max_distance: 2 },
  },
})
```

Distances are in world units — scale `max_distance` (SSAO) or `radius`
(GTAO) to your scene (meters for architecture).

> **GTAO + edge overlays don't mix.** GTAO's normal prepass reads garbage
> from fat-line overlays (`LineSegments2` has no surface normals), producing
> black blobs — worst on thin, distant or animated geometry. three.js hides
> plain lines from that prepass but has no hook for fat lines, and patching
> around it would mean forking three internals. Prefer **SSAO** (depth-only,
> unaffected) for any scene with edge decoration, and reserve GTAO for plain,
> edge-free models.

## Configuration for Common Scenarios

### E-commerce Product Display

```typescript
const glimmer = new Glimmer(container, {
  environment: {
    type: 'hdr',
    url: '/assets/studio.hdr', // Professional product lighting
    transparent: false,
  },
  models: [
    {
      url: '/products/item.glb',
      shadow: true,
      color: 0xffffff, // Let original materials show
    },
  ],
})
```

### Architectural Visualization

```typescript
const glimmer = new Glimmer(container, {
  environment: {
    type: 'sky',
    sun: {
      intensity: 2.0,
      position: [100, 100, 50], // Natural daylight
      shadow: true,
    },
  },
  models: [
    {
      url: '/buildings/house.glb',
      threshold_edges: {
        color: 0x333333, // Architectural edge lines
        threshold_angle: 30,
        line_width: 1,
      },
    },
  ],
})
```

### Technical Documentation

```typescript
const glimmer = new Glimmer(container, {
  environment: {
    type: 'none',
    transparent: true, // Clean background
    background_color: 0xffffff,
  },
  models: [
    {
      url: '/technical/part.glb',
      conditional_edges: {
        color: 0x000000, // Technical drawing style
        line_width: 2,
        threshold_angle: 1,
      },
    },
  ],
})
```

## Styling and Layout

### CSS Styling

```css
.model-viewer {
  width: 100%;
  height: 400px;
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
  overflow: hidden;
  background: #f5f5f5;
}

/* Responsive sizing */
@media (max-width: 768px) {
  .model-viewer {
    height: 300px;
  }
}

/* Full screen viewer */
.fullscreen-viewer {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: 1000;
}
```

### Grid Layout Integration

```html
<div class="product-grid">
  <div class="product-info">
    <h2>Product Name</h2>
    <p>Description...</p>
    <button>Add to Cart</button>
  </div>

  <div class="model-viewer-container">
    <div id="viewer"></div>
  </div>
</div>

<style>
  .product-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2rem;
    align-items: center;
  }

  @media (max-width: 768px) {
    .product-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
```

## User Interaction

### Custom Controls

```typescript
const glimmer = new Glimmer(container, {
  models: [{ url: '/model.glb' }],
})

await glimmer.initialize()

// Add custom buttons
document.getElementById('zoom-in').onclick = () => {
  // Glimmer uses OrbitControls - zoom programmatically
  glimmer.viewer.controls.dollyIn(1.2)
  glimmer.viewer.controls.update()
}

document.getElementById('reset-view').onclick = () => {
  glimmer.viewer.frame_model() // Reset to default view
}

document.getElementById('animate').onclick = () => {
  glimmer.viewer.animate_orbit(true) // Start rotation
}
```

### Loading States

```typescript
// Show loading indicator
const loadingDiv = document.getElementById('loading')
loadingDiv.style.display = 'block'

try {
  const glimmer = new Glimmer(container, {
    models: [{ url: '/large-model.glb' }],
  })

  await glimmer.initialize()
  loadingDiv.style.display = 'none'
} catch (error) {
  loadingDiv.innerHTML = 'Error loading 3D model'
  console.error('Failed to load model:', error)
}
```

## Performance Tips

### Optimize for Mobile

```typescript
const glimmer = new Glimmer(container, {
  environment: {
    type: 'color', // Simpler than HDR on mobile
    background_color: 0xf0f0f0,
  },
  models: [
    {
      url: '/models/optimized.glb', // Use lower-poly models
      shadow: window.innerWidth > 768, // Disable shadows on mobile
    },
  ],
})
```

### Memory Management

```typescript
// Clean up when navigating away or hiding viewer
window.addEventListener('beforeunload', () => {
  glimmer.dispose()
})

// Or for Single Page Applications
function hideViewer() {
  glimmer.dispose()
  glimmer = null
}
```

## File Preparation

### Supported Formats

- **glTF 2.0** (.glb recommended) - Best performance and compatibility
- **HDR** environment maps for professional lighting

### Optimization Tips

- Keep models under 10MB for web performance
- Use glTF 2.0 binary format (.glb) for fastest loading
- Optimize textures (1024px max recommended for web)
- Use Draco compression when possible
- Test on mobile devices for performance validation

## Browser Support

- **Chrome 80+** ✅ Full support
- **Firefox 75+** ✅ Full support
- **Safari 13+** ✅ Full support
- **Edge 80+** ✅ Full support
- **Mobile browsers** ✅ Touch controls included

_Requires WebGL 2.0 support_

## Troubleshooting

### Model Not Loading

```typescript
// Check if model URL is accessible
try {
  const response = await fetch('/path/to/model.glb')
  if (!response.ok) {
    console.error('Model file not found:', response.status)
  }
} catch (error) {
  console.error('Network error:', error)
}
```

### TypeScript Errors

Ensure you have the correct import paths:

```typescript
// ✅ Correct
import { Glimmer } from '@maucworks/glimmer'

// ❌ Incorrect
import { Glimmer } from '@maucworks/glimmer/dist/index.js'
```

### CORS Issues

Ensure your 3D models are served from the same domain or with proper CORS headers:

```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET
```

### Performance Issues

- Reduce model complexity and polygon count
- Disable shadows on mobile devices
- Use simpler lighting (type: 'color' instead of 'hdr')
- Consider model optimization tools like gltfpack

## Package Structure

```
@maucworks/glimmer@1.5.2
├── dist/
│   ├── index.d.ts          # Main TypeScript declarations
│   ├── vite/
│   │   ├── glimmer.mjs     # ESM build
│   │   └── glimmer.umd.js  # CommonJS/UMD build
│   └── **/*.d.ts           # Complete type definitions
├── LICENSE
└── README.md
```

The package supports both ESM and CommonJS with complete TypeScript declarations.

## Version History

### v1.5.2 (Current)

- ✅ Maintenance release validating OIDC trusted publishing under `@maucworks/glimmer` (no code changes)

### v1.5.1

- ✅ **Moved to `@maucworks/glimmer`** - restored the `@maucworks` npm org scope (the `@maucwerk` package is deprecated)
- ✅ Edge overlays no longer cast shadows (LineSegments2 fat lines produced striped artefacts, worst on thin animated geometry)

### v1.5.0

- ✅ **Animated story transitions** - eased camera flights (per-slide or story default) with abort-on-navigate
- ✅ **Solar time scrubbing** - the sun travels with the camera when slides carry solar datetimes
- ✅ **Keyboard navigation** (`register_keyboard`) - real arrow-key support for stories
- ✅ Fixed stale README event example + demo keyboard wiring

### v1.4.2

- ✅ Composer render target is multisampled (4x MSAA like direct rendering) - no more aliased bright fringes in post modes

### v1.4.1

- ✅ Same content as 1.4.0 — republished because the split commits skipped the version gate (no action needed)

### v1.4.0

- ✅ **ShadowRig split** - Sun is a thin coordinator; Classic/CSM rigs behind one interface (WebGPU-ready)
- ✅ **GTAO** (`postprocessing.gtao`) - depth-aware AO next to SSAO, meter-scale radius
- ✅ Baked-lightmap companion contract (`docs/LIGHTMAP_CONTRACT.md`)

### v1.3.2

- ✅ CSM shadow maps default to 4096px per cascade

### v1.3.1

- ✅ Shadow rig anchored to the scene (target on model center, light pulled past scene extent) - no more vanishing shadows on off-center scenes

### v1.3.0

- ✅ **Frozen shadow maps** (`sun.shadow_frozen`) - render once, reuse until sun/models change
- ✅ **Shadow algorithms** (`sun.shadow_type`: basic/pcf/pcfsoft/vsm)
- ✅ **SSAO** (`postprocessing.ssao`) - opt-in contact grounding via EffectComposer

### v1.2.12

- ✅ Demo back on the classic single shadow map (crisp, no cascade artefacts); CSM stays opt-in for large scenes

### v1.2.11

- ✅ Logarithmic cascade splits (default) for maximum near-field resolution

### v1.2.10

- ✅ Shadow bias back to 0.0002 (0.01 washed out all shadows — bias is in depth units, not meters; use normal_bias for meter-scale tuning)

### v1.2.9

- ✅ 4 cascades by default in the demo (matches 200m+ architectural scenes); fade hides the transitions

### v1.2.8

- ✅ Shadow bias default 0.01 — negligible at architectural meter scale, kills the striping

### v1.2.7

- ✅ Higher shadow bias (0.002) against stripe artefacts; normal bias stays conservative for thin geometry

### v1.2.6

- ✅ CSM range auto-fits the scene in meters (`max_far: 0`); explicit value still wins

### v1.2.5

- ✅ Higher shadow bias (less acne striping); demo bird relies on the edge overlay instead of dense triangulation lines

### v1.2.4

- ✅ CSM reliability: shadow maps enabled in CSM mode, normal-bias control, tighter shadow camera depth range

### v1.2.3

- ✅ CSM cascade fading: no more visible transitions between cascades

### v1.2.2

- ✅ CSM actually renders: shadow maps enabled, materials registered, bias controls; bird edges tuned for readability

### v1.2.1

- ✅ CSM fix: materials are registered with the cascade rig (setupMaterial), so shadows actually render

### v1.2.0

- ✅ **CSM shadows** - Opt-in cascaded shadow maps (`sun.csm`) for crisp shadows on large sites

### v1.1.3

- ✅ Sky ambient dimmed to fill level (0.4) — no more blown-out midday; HDR/room keep full strength

### v1.1.2

- ✅ Sky dome sun disc follows the light, and image-based ambient light is rebuilt from the sky (no more black shadow sides)

### v1.1.1

- ✅ Sky dome sun disc follows the light (solar, explicit or HDR-inferred position)

### v1.1.0

- ✅ **Solar sun** - True sun position from latitude/longitude/datetime via SunCalc; intensity dims and color warms toward the horizon, off at night
- ✅ Sun keeps its configured position when no HDR environment is loaded

### v1.0.15

- ✅ Sun keeps its configured position when no HDR environment is loaded (no more reset to straight above)

### v1.0.14

- ✅ First release validated through GitHub OIDC trusted publishing (no tokens)

### v1.0.13

- ✅ **Renamed to `@maucwerk/glimmer`** - new npm scope under the maucwerk org (moved back to `@maucworks/glimmer` in v1.5.1)
- ✅ Clipping-plane section box, outlines, gizmos (see v1.0.12)
- ✅ GitHub-based release workflow (build, test, type-check, publish)

### v1.0.12

- ✅ **Section Box (clipping planes)** - Live 6-plane clipping with earcut-filled section caps
- ✅ **Outline** - Angle-threshold outlines (`OutlineMesh` / `OutlineMaterial`) with clipping support
- ✅ **Gizmos** - `SectionBoxGizmo`, `SectionBoxManager`, `MoveGizmo`, `RotateGizmo` public API
- ✅ Removed `CSGSectionOperator` and `three-bvh-csg` / `three-mesh-bvh` dependencies
- ✅ Comprehensive test suite (200 tests passing)
- ✅ Complete TypeScript support with full type definitions
- ✅ Dual package format (ESM + CommonJS)

### v1.0.10

- ✅ **StoryManager** - Interactive 3D presentations with slides and annotations
- ✅ Comprehensive test suite (107 tests passing)
- ✅ Story authoring tools (capture, export, import)
- ✅ 2D HTML and 3D sprite annotations
- ✅ Complete TypeScript support with full type definitions
- ✅ Dual package format (ESM + CommonJS)

### v1.0.8

- ✅ Complete TypeScript support with full type definitions
- ✅ Dual package format (ESM + CommonJS)
- ✅ Comprehensive test suite (48 tests)
- ✅ Improved build process and development workflow
- ✅ Enhanced documentation and examples

## License & Legal

### MIT License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

### Disclaimers

**Third-Party Dependencies:** This software uses Three.js and other open-source libraries. Users are responsible for compliance with all dependency licenses.

**Asset Rights:** Users must ensure they have proper rights to any 3D models, textures, or environment maps used with this library. The example assets in this repository are for demonstration only.

**Browser Compatibility:** While we support modern browsers, WebGL performance and compatibility vary across devices. Test thoroughly on your target platforms.

**Performance:** 3D rendering performance depends on device capabilities, model complexity, and browser implementation. No performance guarantees are provided.

**Production Use:** This library may be used in production, but users assume all responsibility for testing and validation in their specific environments.

### Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed guidelines.

---

**Ready to add 3D to your website? Start with the basic example above!**
