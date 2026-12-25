# Glimmer Event Architecture

**Version:** 2.0.0  
**Last Updated:** 30 November 2025

This document describes all events emitted by Glimmer components. All events use the native browser `EventTarget` API with `CustomEvent` for typed details.

---

## Overview

All stateful Glimmer components extend `EventTarget` and emit lifecycle events. This enables:

- **Loose coupling** - Components communicate without direct dependencies
- **Extensibility** - External code can react to internal state changes
- **Debugging** - Event listeners can log all system activity
- **Testing** - Events can be verified in unit tests

---

## Event Listening Pattern

```typescript
import { Glimmer, StoryManager } from '@maucworks/glimmer'

const glimmer = new Glimmer(container, {/* settings */})

// Listen to Glimmer events
glimmer.addEventListener('ready', (event) => {
  const detail = (event as CustomEvent).detail
  console.log('Glimmer ready:', detail)
})

// Listen to Settings events
glimmer.settings.addEventListener('update', (event) => {
  const detail = (event as CustomEvent<SettingsType>).detail
  console.log('Settings updated:', detail)
})

// Listen to StoryManager events
const story = new StoryManager(glimmer, storyData)
story.addEventListener('slidechange', (event) => {
  const detail = (event as CustomEvent).detail
  console.log(`Navigated to slide ${detail.index}`)
})
```

---

## Component Events

### 1. Glimmer

**Purpose:** Orchestrator lifecycle events

#### `ready`

**Fired when:** Glimmer initialization completes (environment loaded, models loaded)

**Detail:**

```typescript
{
  // Empty detail object
}
```

**Example:**

```typescript
glimmer.addEventListener('ready', () => {
  console.log('Glimmer is ready to render')
  // Safe to interact with viewer, models, environment
})
```

#### `error`

**Fired when:** Critical initialization error occurs

**Detail:**

```typescript
{
  error: GlimmerError // See ERROR_HANDLING.md
}
```

**Example:**

```typescript
glimmer.addEventListener('error', (event) => {
  const { error } = (event as CustomEvent).detail
  console.error(`Glimmer error: ${error.message}`, error.code)
})
```

#### `dispose`

**Fired when:** Glimmer is being disposed/cleaned up

**Detail:**

```typescript
{
  // Empty detail object
}
```

**Example:**

```typescript
glimmer.addEventListener('dispose', () => {
  console.log('Glimmer disposed - cleaning up external resources')
})
```

---

### 2. Settings

**Purpose:** Reactive state change notifications

#### `update`

**Fired when:** Settings are updated via `settings.update()`

**Detail:**

```typescript
{
  environment: EnvironmentSettingsType
  models: ModelSettingsType[]
}
```

**Example:**

```typescript
glimmer.settings.addEventListener('update', (event) => {
  const detail = (event as CustomEvent).detail
  console.log('Environment changed to:', detail.environment.type)
  console.log('Models updated:', detail.models.length, 'models')
})
```

#### `environmentTextureLoaded`

**Fired when:** HDR/environment texture finishes loading

**Detail:**

```typescript
{
  texture: THREE.Texture
}
```

**Example:**

```typescript
glimmer.settings.addEventListener('environmentTextureLoaded', (event) => {
  const { texture } = (event as CustomEvent).detail
  console.log('Environment texture loaded:', texture.source.data.width, 'x', texture.source.data.height)
})
```

---

### 3. Viewer

**Purpose:** Rendering and camera events

#### `resize`

**Fired when:** Viewport is resized

**Detail:**

```typescript
{
  width: number // New width in pixels
  height: number // New height in pixels
}
```

**Example:**

```typescript
glimmer.viewer.addEventListener('resize', (event) => {
  const { width, height } = (event as CustomEvent).detail
  console.log(`Viewport resized to ${width}x${height}`)
})
```

#### `render`

**Fired when:** Frame is rendered (fires every animation frame)

**Detail:**

```typescript
{
  delta: number // Time since last frame in seconds
}
```

**Example:**

```typescript
glimmer.viewer.addEventListener('render', (event) => {
  const { delta } = (event as CustomEvent).detail
  const fps = Math.round(1 / delta)
  console.log(`Rendering at ${fps} FPS`)
})
```

#### `camerachange`

**Fired when:** Camera position or target changes

**Detail:**

```typescript
{
  position: THREE.Vector3
  target: THREE.Vector3
}
```

**Example:**

```typescript
glimmer.viewer.addEventListener('camerachange', (event) => {
  const { position, target } = (event as CustomEvent).detail
  console.log('Camera moved to:', position.toArray())
})
```

#### `orbitstart`

**Fired when:** Automatic orbit animation starts

**Detail:**

```typescript
{
  // Empty detail object
}
```

#### `orbitstop`

**Fired when:** Automatic orbit animation stops (user interaction or manual stop)

**Detail:**

```typescript
{
  // Empty detail object
}
```

**Example:**

```typescript
glimmer.viewer.addEventListener('orbitstart', () => {
  console.log('Camera orbit started')
})

glimmer.viewer.addEventListener('orbitstop', () => {
  console.log('Camera orbit stopped - user took control')
})
```

---

### 4. Environment

**Purpose:** Environment/background loading events

#### `loading`

**Fired when:** Environment resource starts loading

**Detail:**

```typescript
{
  type: 'sky' | 'hdr' | 'ultra' | 'room' | 'none'
  url?: string  // Present for HDR/texture types
}
```

**Example:**

```typescript
glimmer.environment.addEventListener('loading', (event) => {
  const { type, url } = (event as CustomEvent).detail
  console.log(`Loading ${type} environment${url ? `: ${url}` : ''}`)
})
```

#### `loaded`

**Fired when:** Environment resource finishes loading

**Detail:**

```typescript
{
  type: 'sky' | 'hdr' | 'ultra' | 'room' | 'none'
  url?: string
  texture?: THREE.Texture  // Present for HDR types
}
```

**Example:**

```typescript
glimmer.environment.addEventListener('loaded', (event) => {
  const { type, texture } = (event as CustomEvent).detail
  console.log(`${type} environment loaded`, texture ? 'with texture' : '')
})
```

#### `error`

**Fired when:** Environment loading fails

**Detail:**

```typescript
{
  error: GlimmerError
  type: string
  url?: string
}
```

**Example:**

```typescript
glimmer.environment.addEventListener('error', (event) => {
  const { error, url } = (event as CustomEvent).detail
  console.error(`Failed to load environment from ${url}:`, error.message)
})
```

#### `textureloaded`

**Fired when:** Environment texture specifically loads (HDR, etc.)

**Detail:**

```typescript
{
  texture: THREE.Texture
}
```

---

### 5. ModelManager

**Purpose:** Model loading and lifecycle events

#### `loading`

**Fired when:** Model starts loading

**Detail:**

```typescript
{
  url: string
  index: number // Index in models array
}
```

**Example:**

```typescript
glimmer.model_manager.addEventListener('loading', (event) => {
  const { url, index } = (event as CustomEvent).detail
  console.log(`Loading model ${index}: ${url}`)
})
```

#### `loaded`

**Fired when:** Model finishes loading

**Detail:**

```typescript
{
  url: string
  index: number
  model: Model // Loaded Model instance
}
```

**Example:**

```typescript
glimmer.model_manager.addEventListener('loaded', (event) => {
  const { url, model } = (event as CustomEvent).detail
  console.log(`Model loaded: ${url}`, model.group)
})
```

#### `error`

**Fired when:** Model loading fails

**Detail:**

```typescript
{
  error: GlimmerError
  url: string
  index: number
}
```

**Example:**

```typescript
glimmer.model_manager.addEventListener('error', (event) => {
  const { error, url } = (event as CustomEvent).detail
  console.error(`Failed to load model ${url}:`, error.message)
})
```

#### `modeladded`

**Fired when:** Model is added to the scene

**Detail:**

```typescript
{
  url: string
  model: Model
}
```

#### `modelremoved`

**Fired when:** Model is removed from the scene

**Detail:**

```typescript
{
  url: string
}
```

---

### 6. StoryManager

**Purpose:** Story navigation and slide events

#### `slidechange`

**Fired when:** Navigation to a new slide occurs

**Detail:**

```typescript
{
  index: number // New slide index
  prev_index: number // Previous slide index
  slide: StorySlideType // Full slide data
  total: number // Total slides in story
}
```

**Example:**

```typescript
story.addEventListener('slidechange', (event) => {
  const { index, total, slide } = (event as CustomEvent).detail
  console.log(`Slide ${index + 1}/${total}: ${slide.title}`)

  // Update UI indicators
  updateProgressBar(index, total)
  updateSlideTitle(slide.title)
})
```

#### `storychange`

**Fired when:** Story structure changes (add/delete/reorder slides)

**Detail:**

```typescript
{
  action: 'add' | 'update' | 'delete' | 'reorder'
  slides: StorySlideType[]
  affected_index?: number  // Index of affected slide (if applicable)
}
```

**Example:**

```typescript
story.addEventListener('storychange', (event) => {
  const { action, slides, affected_index } = (event as CustomEvent).detail
  console.log(`Story ${action} at index ${affected_index}. Total slides: ${slides.length}`)
})
```

---

### 7. SlideTransitionManager

**Purpose:** Slide transition lifecycle events

#### `transitionstart`

**Fired when:** Slide transition begins

**Detail:**

```typescript
{
  slide: StorySlideType // Target slide being transitioned to
}
```

**Example:**

```typescript
story.transition_manager.addEventListener('transitionstart', (event) => {
  const { slide } = (event as CustomEvent).detail
  console.log('Transitioning to:', slide.title)
  // Show loading indicator, fade out UI, etc.
})
```

#### `transitionend`

**Fired when:** Slide transition completes (or is aborted by a newer transition)

**Detail:**

```typescript
{
  slide: StorySlideType // Slide that transition completed to
  cancelled: boolean // True when superseded by a newer transition
}
```

**Example:**

```typescript
story.transition_manager.addEventListener('transitionend', (event) => {
  const { slide } = (event as CustomEvent).detail
  console.log('Transition complete:', slide.title)
  // Hide loading indicator, fade in UI, etc.
})
```

**Note:** Duration `0` (or no transition configured) keeps the previous instant-cut behavior. Animated transitions emit `transitionend` on arrival; navigating mid-flight aborts the running transition and reports it as cancelled.

---

### 8. OrbitController

**Purpose:** Camera orbit animation events

#### `orbitstart`

**Fired when:** Orbit animation begins

**Detail:**

```typescript
{
  // Empty detail object
}
```

#### `orbitstop`

**Fired when:** Orbit animation stops

**Detail:**

```typescript
{
  // Empty detail object
}
```

---

## Event Flow Diagrams

### Initialization Flow

```
User calls: new Glimmer(container, settings)
    │
    ├─→ Settings initialized
    ├─→ Viewer initialized
    │   └─→ OrbitController created
    ├─→ Environment initialized
    │   └─→ environment:loading (if HDR)
    └─→ ModelManager initialized
        └─→ modelmanager:loading (for each model)

User calls: glimmer.initialize()
    │
    ├─→ environment:loaded (HDR loaded)
    │   └─→ settings:environmentTextureLoaded
    ├─→ modelmanager:loaded (each model)
    │   └─→ modelmanager:modeladded
    └─→ glimmer:ready ✅
```

### Settings Update Flow

```
User calls: glimmer.settings.update({ environment: { type: 'hdr', url: '...' }})
    │
    ├─→ settings:update
    │   └─→ detail: { environment, models }
    │
    ├─→ environment:loading
    │   └─→ detail: { type: 'hdr', url: '...' }
    │
    ├─→ environment:loaded
    │   └─→ detail: { type: 'hdr', url: '...', texture }
    │
    └─→ settings:environmentTextureLoaded
        └─→ detail: { texture }
```

### Story Navigation Flow

```
User calls: story.goto(2)
    │
    ├─→ slideTransition:transitionstart
    │   └─→ detail: { slide: slides[2] }
    │
    ├─→ settings:update (if slide.settings defined)
    │   └─→ detail: { environment, models }
    │
    ├─→ slideTransition:transitionend
    │   └─→ detail: { slide: slides[2] }
    │
    └─→ story:slidechange
        └─→ detail: { index: 2, prev_index: 1, slide, total }
```

---

## Best Practices

### 1. Type-Safe Event Listeners

```typescript
// ❌ Avoid: No type safety
glimmer.addEventListener('ready', (event) => {
  const detail = event.detail // 'any' type
})

// ✅ Better: Cast to CustomEvent
glimmer.addEventListener('ready', (event) => {
  const detail = (event as CustomEvent).detail // Typed
})

// ✅ Best: Define event handler with types
const handleReady = (event: CustomEvent<{/* detail type */}>) => {
  const {/* typed properties */} = event.detail
}
glimmer.addEventListener('ready', handleReady as EventListener)
```

### 2. Cleanup Event Listeners

```typescript
// ✅ Always remove listeners when component unmounts
const handleSlideChange = (event: Event) => {
  const { index } = (event as CustomEvent).detail
  updateUI(index)
}

story.addEventListener('slidechange', handleSlideChange)

// Later, on cleanup:
story.removeEventListener('slidechange', handleSlideChange)
```

### 3. Avoid Event Loops

```typescript
// ❌ Avoid: Event triggers itself
glimmer.settings.addEventListener('update', (event) => {
  glimmer.settings.update({/* changes */}) // Infinite loop!
})

// ✅ Better: Use flags or conditions
let isUpdating = false
glimmer.settings.addEventListener('update', (event) => {
  if (isUpdating) return
  isUpdating = true
  glimmer.settings.update({/* changes */})
  isUpdating = false
})
```

### 4. Event Debugging

```typescript
// ✅ Log all events in development
if (import.meta.env.DEV) {
  const logEvent = (name: string) => (event: Event) => {
    console.log(`[Event: ${name}]`, (event as CustomEvent).detail)
  }

  glimmer.addEventListener('ready', logEvent('glimmer:ready'))
  glimmer.settings.addEventListener('update', logEvent('settings:update'))
  story.addEventListener('slidechange', logEvent('story:slidechange'))
}
```

---

## Migration from v1.x

### Breaking Changes: None

All events are additive. Existing code continues to work.

### New Events Available

If you were polling for state changes, you can now use events:

```typescript
// Before (v1.x): Polling
setInterval(() => {
  if (glimmer.viewer.is_orbiting) {
    console.log('Still orbiting...')
  }
}, 100)

// After (v2.x): Event-driven
glimmer.viewer.addEventListener('orbitstart', () => {
  console.log('Orbit started')
})
glimmer.viewer.addEventListener('orbitstop', () => {
  console.log('Orbit stopped')
})
```

---

## Related Documentation

- [ERROR_HANDLING.md](./ERROR_HANDLING.md) - Error system and GlimmerError reference
- [ARCHITECTURE_REVIEW.md](../ARCHITECTURE_REVIEW.md) - Overall architecture patterns
- [README.md](../README.md) - Getting started guide

---

## Questions or Issues?

If events are not firing as expected, check:

1. Component extends `EventTarget`
2. Event listener added before event fires (e.g., listen to `ready` before calling `initialize()`)
3. Event name spelled correctly (case-sensitive)
4. Browser console for errors

Report issues at: https://github.com/maucworks/threejs-glimmer/issues
