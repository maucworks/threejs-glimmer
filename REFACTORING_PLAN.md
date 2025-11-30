# Glimmer Architecture Refactoring Plan

**Date:** 30 November 2025  
**Status:** **Phase 3 COMPLETE (100%)** - 3/4 phases done  
**Target Version:** v2.0.0  
**Current Version:** v1.x (Post Phase 1-3 implementation)

---

## ✅ Completion Summary (As of 30 Nov 2025)

### Phase 1: Critical Architecture Fixes ✅ COMPLETE
- ✅ EventTarget architecture standardized across all components
- ✅ GlimmerError unified error system implemented
- ✅ Settings.reset() for test isolation added
- **Commit:** 177cb6b

### Phase 2: Viewer Refactoring ✅ COMPLETE
- ✅ OrbitController extracted (174 LOC) - Viewer reduced by 78 LOC
- ✅ RaycastHelper extracted (69 LOC) - Viewer reduced by 9 LOC
- **Total Reduction:** Viewer 468 → 381 LOC (-87 LOC, -19%)
- **Commits:** a419629, 989249c

### Phase 3: Story Architecture Improvements ✅ COMPLETE
- ✅ Annotation renderers extracted (Strategy pattern) - StoryManager reduced by 74 LOC
- ✅ TriggerManager extracted (116 LOC) - StoryManager reduced by 41 LOC
- ✅ SlideTransitionManager extracted (58 LOC) - StoryManager reduced by 6 LOC
- **Total Reduction:** StoryManager 682 → 561 LOC (-121 LOC, -18%)
- **Commits:** 6c86a6d, a748369, 4892b53

### Overall Results (Phases 1-3):
- **Tests:** 181 passing, 1 skipped (100% pass rate)
- **New Architecture Files:** 6 new classes (543 LOC)
- **Total Reduction:** -208 LOC from core classes
- **Build Size:** 346.36 kB (target: <350 kB) ✅
- **Breaking Changes:** Zero ✅
- **Type Safety:** 100% TypeScript strict mode ✅

### Phase 4: Testing & Documentation 🔲 PENDING
- Update ARCHITECTURE_REVIEW.md
- Create EVENTS.md documentation
- Create ERROR_HANDLING.md guide
- Clean up unused imports across codebase

---

## Executive Summary

Based on the comprehensive architecture review (ARCHITECTURE_REVIEW.md), this document outlines a systematic refactoring plan to improve:

1. **Modularity** - Separate concerns into focused, single-responsibility classes
2. **Maintainability** - Standardize patterns across all components  
3. **Stability** - Add comprehensive error handling and event contracts
4. **Testability** - Remove singletons, improve dependency injection

**Overall Goal:** Transform from a 4/5 architecture to a 5/5 production-ready library.

---

## Phase 1: Critical Architecture Fixes (High Priority)

### 1.1 Standardize Event Architecture

**Problem:** Inconsistent event patterns across components
- Settings ✅ extends EventTarget
- StoryManager ✅ extends EventTarget  
- Viewer ❌ no events
- Environment ❌ no events
- ModelManager ❌ no events
- Glimmer ❌ no events

**Solution:** Make all stateful components extend EventTarget

#### Files to Modify:
```
src/viewer/viewer.ts
src/environment/environment.ts
src/model/model_manager.ts
src/glimmer.ts
```

#### Implementation Details:

**viewer.ts**
```typescript
export class Viewer extends EventTarget {
  // Events to emit:
  // - 'resize': { width: number, height: number }
  // - 'camerachange': { position: Vector3, target: Vector3 }
  // - 'orbitstart': {}
  // - 'orbitstop': {}
  
  private onWindowResize() {
    // ... existing code ...
    this.dispatchEvent(new CustomEvent('resize', {
      detail: { width: w, height: h }
    }))
  }
}
```

**environment.ts**
```typescript
export class Environment extends EventTarget {
  // Events to emit:
  // - 'loading': { type: string, url?: string }
  // - 'loaded': { type: string, url?: string, texture?: Texture }
  // - 'error': { error: GlimmerError }
  
  async update(settings) {
    this.dispatchEvent(new CustomEvent('loading', { 
      detail: { type, url } 
    }))
    // ... load ...
    this.dispatchEvent(new CustomEvent('loaded', { 
      detail: { type, url, texture } 
    }))
  }
}
```

**model_manager.ts**
```typescript
export class ModelManager extends EventTarget {
  // Events to emit:
  // - 'modeladded': { url: string, model: Model }
  // - 'modelremoved': { url: string }
  // - 'modelupdated': { url: string, model: Model }
  // - 'loading': { url: string }
  // - 'loaded': { url: string, model: Model }
  // - 'error': { error: GlimmerError }
}
```

**glimmer.ts**
```typescript
export class Glimmer extends EventTarget {
  // Events to emit:
  // - 'ready': {}
  // - 'error': { error: GlimmerError }
  // - 'dispose': {}
  
  async initialize() {
    try {
      await this.environment.ready
      await this.model_manager.ready
      this.sun.update()
      this.dispatchEvent(new CustomEvent('ready'))
    } catch (error) {
      const glimmer_error = new GlimmerError(...)
      this.dispatchEvent(new CustomEvent('error', { 
        detail: { error: glimmer_error } 
      }))
      throw glimmer_error
    }
  }
}
```

**Estimated Time:** 4-6 hours  
**Tests Required:** Event emission tests for each component  
**Breaking Changes:** None (additive only)

---

### 1.2 Create Unified Error System

**Problem:** Inconsistent error handling (throw vs log vs silent fail)

**Solution:** Create GlimmerError class and standardized error handling

#### Files to Create:
```
src/utils/error.ts (UPDATE with event emission pattern)
```

#### Implementation:

```typescript
// src/utils/error.ts
export enum ERROR_CODES {
  // Initialization
  RENDERER_INIT_FAILED = 'RENDERER_INIT_FAILED',
  SETTINGS_INVALID = 'SETTINGS_INVALID',
  
  // Loading
  HDR_LOAD_FAILED = 'HDR_LOAD_FAILED',
  MODEL_LOAD_FAILED = 'MODEL_LOAD_FAILED',
  GLTF_PARSE_FAILED = 'GLTF_PARSE_FAILED',
  
  // Story
  INVALID_STORY_JSON = 'INVALID_STORY_JSON',
  INVALID_SLIDE_INDEX = 'INVALID_SLIDE_INDEX',
  
  // Runtime
  DISPOSED_INSTANCE = 'DISPOSED_INSTANCE',
  INVALID_STATE = 'INVALID_STATE',
}

export class GlimmerError extends Error {
  constructor(
    message: string,
    public component: string,
    public code: ERROR_CODES,
    public details?: any
  ) {
    super(`[${component}] ${message}`)
    this.name = 'GlimmerError'
    Error.captureStackTrace?.(this, GlimmerError)
  }
  
  toJSON() {
    return {
      name: this.name,
      message: this.message,
      component: this.component,
      code: this.code,
      details: this.details,
      stack: this.stack,
    }
  }
}
```

#### Usage Pattern:

```typescript
// All async methods:
try {
  // operation
} catch (error) {
  const glimmer_error = new GlimmerError(
    `Failed to load HDR from ${url}`,
    'Environment',
    ERROR_CODES.HDR_LOAD_FAILED,
    { url, error }
  )
  
  this.dispatchEvent(new CustomEvent('error', {
    detail: { error: glimmer_error }
  }))
  
  throw glimmer_error
}
```

**Files to Update:**
```
src/environment/environment.ts
src/model/model_loader.ts
src/model/model_manager.ts
src/story/story_manager.ts
src/glimmer.ts
```

**Estimated Time:** 3-4 hours  
**Tests Required:** Error handling tests for each component  
**Breaking Changes:** Error types change (document migration)

---

### 1.3 Fix Settings Singleton for Testing

**Problem:** Singleton makes tests interdependent

**Solution:** Add reset() method and improve documentation

#### Files to Modify:
```
src/settings/settings.ts
```

#### Implementation:

```typescript
export class Settings extends EventTarget {
  private static instance: Settings | undefined
  
  /**
   * Reset the singleton instance (primarily for testing)
   * WARNING: This will invalidate all existing references to the Settings instance
   */
  public static reset(): void {
    if (Settings.instance) {
      // Clear any event listeners by creating a new instance internally
      Settings.instance = undefined
    }
  }
  
  public static use(initial_settings: Partial<SettingsType> = {}): Settings {
    if (!Settings.instance) {
      Settings.instance = new Settings(initial_settings)
    } else {
      // NOTE: Second call merges with existing instance
      Settings.instance.update(initial_settings)
    }
    return Settings.instance
  }
}
```

#### Test Pattern:

```typescript
import { Settings } from '../settings'

describe('MyComponent', () => {
  beforeEach(() => {
    Settings.reset() // Ensure clean state
  })
  
  it('should work with fresh settings', () => {
    const settings = Settings.use({ ... })
    // Test in isolation
  })
})
```

**Estimated Time:** 1 hour  
**Tests Required:** Update all existing tests to use reset()  
**Breaking Changes:** None (additive)

---

## Phase 2: Viewer Refactoring (Separation of Concerns)

### 2.1 Extract OrbitController

**Problem:** Viewer.ts has 466 lines, including ~100 LOC of orbit logic

**Solution:** Extract to dedicated class

#### Files to Create:
```
src/viewer/orbit_controller.ts
```

#### Implementation:

```typescript
// src/viewer/orbit_controller.ts
import * as THREE from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'

export interface OrbitControllerOptions {
  duration_seconds?: number
  clockwise?: boolean
  ease_in_seconds?: number
  restart_delay_ms?: number
}

export class OrbitController extends EventTarget {
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private renderer: THREE.WebGLRenderer
  
  private animation_id?: number
  private restart_timeout_id?: number
  private duration_seconds: number = 45
  private clockwise: boolean = true
  private restart_delay_ms: number = 5000
  
  constructor(
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    renderer: THREE.WebGLRenderer,
    options?: OrbitControllerOptions
  ) {
    super()
    this.camera = camera
    this.controls = controls
    this.renderer = renderer
    
    if (options) {
      this.duration_seconds = options.duration_seconds ?? this.duration_seconds
      this.clockwise = options.clockwise ?? this.clockwise
      this.restart_delay_ms = options.restart_delay_ms ?? this.restart_delay_ms
    }
    
    this.setup_user_override()
  }
  
  public start(duration_seconds?: number, clockwise?: boolean, ease_in_seconds = 1): void {
    // Move orbit animation logic here
  }
  
  public stop(): void {
    // Move stop logic here
  }
  
  public schedule_restart(timeout_ms?: number): void {
    // Move schedule logic here
  }
  
  public get is_active(): boolean {
    return this.animation_id !== undefined
  }
  
  private setup_user_override(): void {
    this.controls.addEventListener('start', () => {
      this.stop()
      if (this.restart_timeout_id) {
        clearTimeout(this.restart_timeout_id)
        this.restart_timeout_id = undefined
      }
      this.dispatchEvent(new CustomEvent('orbitstart'))
    })
    
    this.controls.addEventListener('end', () => {
      this.schedule_restart()
      this.dispatchEvent(new CustomEvent('orbitstop'))
    })
  }
  
  public dispose(): void {
    this.stop()
    if (this.restart_timeout_id) {
      clearTimeout(this.restart_timeout_id)
    }
  }
}
```

#### Viewer Integration:

```typescript
// src/viewer/viewer.ts
import { OrbitController } from './orbit_controller'

export class Viewer extends EventTarget {
  private orbit_controller: OrbitController
  
  constructor(container: HTMLElement, settings: Settings) {
    super()
    // ... setup camera, controls, renderer ...
    
    this.orbit_controller = new OrbitController(
      this.camera,
      this.controls,
      this.renderer
    )
    
    // Forward events
    this.orbit_controller.addEventListener('orbitstart', () => {
      this.dispatchEvent(new CustomEvent('orbitstart'))
    })
    this.orbit_controller.addEventListener('orbitstop', () => {
      this.dispatchEvent(new CustomEvent('orbitstop'))
    })
  }
  
  public start_camera_orbit_animation(duration?: number, clockwise?: boolean): void {
    this.orbit_controller.start(duration, clockwise)
  }
  
  public stop_camera_orbit_animation(): void {
    this.orbit_controller.stop()
  }
  
  public get is_orbiting(): boolean {
    return this.orbit_controller.is_active
  }
  
  public dispose(): void {
    this.orbit_controller.dispose()
    // ... rest of cleanup ...
  }
}
```

**Estimated Time:** 3-4 hours  
**Tests Required:** OrbitController unit tests  
**Breaking Changes:** None (internal refactor)

---

### 2.2 Extract RaycastHelper

**Problem:** Raycasting logic mixed with Viewer

**Solution:** Extract to utility class

#### Files to Create:
```
src/viewer/raycast_helper.ts
```

#### Implementation:

```typescript
// src/viewer/raycast_helper.ts
import * as THREE from 'three'

export interface RaycastOptions {
  objects?: THREE.Object3D[]
  recursive?: boolean
  filter_meshes?: boolean
}

export class RaycastHelper {
  private raycaster: THREE.Raycaster
  
  constructor() {
    this.raycaster = new THREE.Raycaster()
  }
  
  /**
   * Perform raycast from mouse event
   */
  public from_event(
    event: MouseEvent,
    camera: THREE.Camera,
    canvas: HTMLCanvasElement,
    options?: RaycastOptions
  ): THREE.Intersection | null {
    const rect = canvas.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    
    return this.from_mouse(mouse, camera, options)
  }
  
  /**
   * Perform raycast from normalized mouse coordinates
   */
  public from_mouse(
    mouse: THREE.Vector2,
    camera: THREE.Camera,
    options?: RaycastOptions
  ): THREE.Intersection | null {
    this.raycaster.setFromCamera(mouse, camera)
    
    const targets = options?.objects ?? []
    const recursive = options?.recursive ?? true
    const intersections = this.raycaster.intersectObjects(targets, recursive)
    
    // Filter meshes if requested
    let valid = intersections
    if (options?.filter_meshes) {
      valid = intersections.filter(i => (i.object as THREE.Mesh).isMesh)
    }
    
    return valid.length > 0 ? valid[0] : null
  }
  
  /**
   * Set raycaster parameters
   */
  public set_params(params: Partial<THREE.Raycaster['params']>): void {
    Object.assign(this.raycaster.params, params)
  }
}
```

#### Viewer Integration:

```typescript
// src/viewer/viewer.ts
import { RaycastHelper } from './raycast_helper'

export class Viewer extends EventTarget {
  private raycast_helper: RaycastHelper
  
  constructor(container: HTMLElement, settings: Settings) {
    super()
    // ...
    this.raycast_helper = new RaycastHelper()
  }
  
  public raycast_from_event(
    event: MouseEvent,
    objects?: THREE.Object3D[]
  ): THREE.Intersection | null {
    return this.raycast_helper.from_event(
      event,
      this.camera,
      this.renderer.domElement,
      { objects, filter_meshes: true }
    )
  }
}
```

**Estimated Time:** 2 hours  
**Tests Required:** RaycastHelper unit tests  
**Breaking Changes:** None (internal refactor)

---

## Phase 3: Story Architecture Improvements

### 3.1 Extract Annotation Rendering Strategy

**Problem:** StoryManager mixes 2D DOM and 3D rendering logic

**Solution:** Strategy pattern for renderers

#### Files to Create:
```
src/story/renderers/annotation_renderer.ts (interface)
src/story/renderers/dom_2d_renderer.ts
src/story/renderers/sprite_3d_renderer.ts
```

#### Implementation:

```typescript
// src/story/renderers/annotation_renderer.ts
import type { AnnotationType } from '../schema'

export interface AnnotationRenderer {
  render(annotation: AnnotationType): void
  clear(): void
  dispose(): void
  get container(): HTMLElement | THREE.Group
}
```

```typescript
// src/story/renderers/dom_2d_renderer.ts
import DOMPurify from 'dompurify'
import type { AnnotationType } from '../schema'
import type { AnnotationRenderer } from './annotation_renderer'

export class DOM2DRenderer implements AnnotationRenderer {
  private _container: HTMLElement
  private annotation_pool: Map<string, HTMLElement> = new Map()
  
  constructor(parent: HTMLElement) {
    this._container = document.createElement('div')
    this._container.className = 'glimmer-annotations-2d'
    this._container.style.cssText = `
      position: absolute;
      top: 0; left: 0;
      width: 100%; height: 100%;
      pointer-events: none;
      z-index: 1000;
    `
    parent.appendChild(this._container)
  }
  
  public render(annotation: AnnotationType): void {
    const key = annotation.id || annotation.content.substring(0, 50)
    let el = this.annotation_pool.get(key)
    
    if (!el) {
      el = document.createElement('div')
      el.className = 'glimmer-annotation-2d'
      this.annotation_pool.set(key, el)
    }
    
    // Sanitize HTML
    el.innerHTML = DOMPurify.sanitize(annotation.content)
    el.style.position = 'absolute'
    el.style.pointerEvents = 'auto'
    el.style.left = `${annotation.position[0]}%`
    el.style.top = `${annotation.position[1]}%`
    el.style.transform = 'translate(-50%, -50%)'
    
    if (annotation.style) {
      Object.assign(el.style, annotation.style)
    }
    
    this._container.appendChild(el)
  }
  
  public clear(): void {
    this._container.innerHTML = ''
  }
  
  public dispose(): void {
    this.clear()
    this._container.remove()
    this.annotation_pool.clear()
  }
  
  public get container(): HTMLElement {
    return this._container
  }
}
```

```typescript
// src/story/renderers/sprite_3d_renderer.ts
import * as THREE from 'three'
import type { AnnotationType } from '../schema'
import type { AnnotationRenderer } from './annotation_renderer'

export class Sprite3DRenderer implements AnnotationRenderer {
  private _group: THREE.Group
  private sprite_pool: Map<string, THREE.Sprite> = new Map()
  
  constructor(scene: THREE.Scene) {
    this._group = new THREE.Group()
    this._group.name = 'story-annotations-3d'
    scene.add(this._group)
  }
  
  public render(annotation: AnnotationType): void {
    const key = annotation.id || annotation.content.substring(0, 50)
    let sprite = this.sprite_pool.get(key)
    
    if (!sprite) {
      const texture = this.create_texture(annotation.content)
      const material = new THREE.SpriteMaterial({ map: texture })
      sprite = new THREE.Sprite(material)
      this.sprite_pool.set(key, sprite)
    }
    
    sprite.position.set(...annotation.position)
    sprite.scale.set(4, 1, 1)
    
    this._group.add(sprite)
  }
  
  private create_texture(text: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')!
    
    canvas.width = 512
    canvas.height = 128
    
    context.fillStyle = 'rgba(0, 0, 0, 0.7)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.font = '32px Arial'
    context.fillStyle = 'white'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, canvas.width / 2, canvas.height / 2)
    
    return new THREE.CanvasTexture(canvas)
  }
  
  public clear(): void {
    while (this._group.children.length > 0) {
      const child = this._group.children[0]
      this._group.remove(child)
      if ((child as THREE.Sprite).isSprite) {
        const sprite = child as THREE.Sprite
        sprite.material.dispose()
        if (sprite.material.map) {
          sprite.material.map.dispose()
        }
      }
    }
  }
  
  public dispose(): void {
    this.clear()
    this._group.parent?.remove(this._group)
    this.sprite_pool.clear()
  }
  
  public get container(): THREE.Group {
    return this._group
  }
}
```

#### StoryManager Integration:

```typescript
// src/story/story_manager.ts
import { DOM2DRenderer } from './renderers/dom_2d_renderer'
import { Sprite3DRenderer } from './renderers/sprite_3d_renderer'

export class StoryManager extends EventTarget {
  private renderer_2d: DOM2DRenderer
  private renderer_3d: Sprite3DRenderer
  
  constructor(glimmer: Glimmer, story: StoryType | string) {
    super()
    // ...
    
    const parent = glimmer.viewer.renderer.domElement.parentElement!
    this.renderer_2d = new DOM2DRenderer(parent)
    this.renderer_3d = new Sprite3DRenderer(glimmer.viewer.scene)
  }
  
  private _render_annotations(annotations: AnnotationType[]): void {
    this.renderer_2d.clear()
    this.renderer_3d.clear()
    
    for (const annotation of annotations) {
      if (annotation.type === '2d') {
        this.renderer_2d.render(annotation)
      } else if (annotation.type === '3d') {
        this.renderer_3d.render(annotation)
      }
    }
  }
  
  public dispose(): void {
    this.renderer_2d.dispose()
    this.renderer_3d.dispose()
    // ...
  }
}
```

**Estimated Time:** 4-5 hours  
**Tests Required:** Renderer tests  
**Breaking Changes:** None (internal refactor)

---

## Phase 4: Testing & Documentation

### 4.1 Update All Tests

**Files to Update:**
```
src/__tests__/viewer.test.ts
src/__tests__/environment.test.ts
src/__tests__/model_manager.test.ts
src/__tests__/glimmer.test.ts
src/__tests__/story_manager.test.ts
src/__tests__/settings.test.ts
```

**Add Tests For:**
- Event emission (all components)
- Error handling (all async operations)
- OrbitController
- RaycastHelper
- Annotation renderers
- Settings.reset()

**Estimated Time:** 6-8 hours

---

### 4.2 Update Documentation

**Files to Update:**
```
README.md
ARCHITECTURE_REVIEW.md
CONTRIBUTING.md
```

**Files to Create:**
```
docs/EVENTS.md (Event contracts documentation)
docs/ERROR_HANDLING.md (Error handling guide)
docs/MIGRATION_V2.md (Migration guide from v1 to v2)
```

**Estimated Time:** 4-6 hours

---

## Summary

### Total Estimated Time: 40-50 hours

### Phase Breakdown:
1. **Phase 1: Critical Architecture Fixes** - 10-12 hours
2. **Phase 2: Viewer Refactoring** - 8-10 hours  
3. **Phase 3: Story Improvements** - 6-8 hours
4. **Phase 4: Testing & Docs** - 12-16 hours

### Expected Outcomes:
- ✅ All components emit lifecycle events
- ✅ Consistent error handling across codebase
- ✅ Viewer reduced from 466 LOC to ~250 LOC
- ✅ StoryManager reduced from 682 LOC to ~400 LOC
- ✅ Better test isolation with Settings.reset()
- ✅ Improved maintainability and extensibility
- ✅ Zero breaking changes to public API

### Success Metrics:
- All existing tests pass
- New test coverage > 90%
- Build size < 350 kB
- TypeScript strict mode clean
- Zero ESLint warnings

---

## Implementation Order

**Week 1: Foundation**
1. Create GlimmerError class
2. Add Settings.reset()
3. Make Glimmer extend EventTarget
4. Update all tests to use Settings.reset()

**Week 2: Event Architecture**
5. Make Viewer extend EventTarget
6. Make Environment extend EventTarget
7. Make ModelManager extend EventTarget
8. Add event tests

**Week 3: Viewer Refactoring**
9. Extract OrbitController
10. Extract RaycastHelper
11. Update Viewer tests

**Week 4: Story & Cleanup**
12. Extract annotation renderers
13. Add comprehensive error handling
14. Update documentation
15. Final testing and review

---

## Risk Assessment

### Low Risk:
- Adding EventTarget (additive only)
- Creating new utility classes
- Settings.reset() method

### Medium Risk:
- Error handling changes (affects error types)
- Annotation renderer extraction (complex logic)

### Mitigation:
- Comprehensive test suite
- Incremental rollout
- Backward compatibility where possible
- Clear migration documentation

---

## Rollout Strategy

### v1.9.x (Current)
- All features from Phase 1-5

### v2.0.0-alpha.1
- Phase 1 complete (Event architecture + Error handling)

### v2.0.0-beta.1
- Phase 2 complete (Viewer refactoring)

### v2.0.0-rc.1
- Phase 3 complete (Story improvements)

### v2.0.0
- All phases complete
- Full documentation
- Migration guide

---

**Next Steps:** Review and approve this plan, then begin Phase 1 implementation.
