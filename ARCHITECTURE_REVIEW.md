# Glimmer Architecture Review

**Review Date:** 30 November 2025  
**Codebase:** L100-glimmer  
**Total LOC:** ~2739 (excluding tests)

---

## Executive Summary

**Overall Rating:** ⭐⭐⭐⭐☆ (4/5)

**Strengths:**
- Clean separation of concerns
- Event-driven reactive architecture
- Well-tested (109 passing tests)
- Type-safe with Zod validation
- Clear dependency flow

**Areas for Improvement:**
- Some architectural inconsistencies
- Missing abstractions for common patterns
- Dispose/cleanup could be more robust
- Some coupling between layers

---

## Architecture Overview

### Dependency Graph

```
┌─────────────────────────────────────────────────────────┐
│                       Glimmer                            │
│                    (Orchestrator)                        │
└─────────────────────────────────────────────────────────┘
           │
           ├─────────────────┬──────────────┬──────────────┐
           │                 │              │              │
           ▼                 ▼              ▼              ▼
      ┌─────────┐      ┌─────────┐   ┌───────────┐  ┌──────────┐
      │Settings │◄─────│  Viewer │   │Environment│  │ModelMgr  │
      │(single) │      │         │   │           │  │          │
      └─────────┘      └─────────┘   └───────────┘  └──────────┘
           ▲                │              │              │
           └────────────────┴──────────────┴──────────────┘
                    (All listen to Settings)

      ┌──────────────────┐
      │  StoryManager    │ (Optional add-on)
      │  extends         │
      │  EventTarget     │
      └──────────────────┘
           │
           ├─── Depends on: Glimmer
           └─── Manages: Settings updates, Camera, Annotations
```

### Layer Responsibilities

**Layer 1: Settings (Singleton)**
- Central state management
- Event emitter for state changes
- Zod validation for type safety

**Layer 2: Core Components**
- `Viewer`: Three.js setup, rendering, camera controls
- `Environment`: Scene environment (HDR/Sky/Room)
- `ModelManager`: glTF loading and management
- `Sun`: Directional light with shadow mapping

**Layer 3: Orchestration**
- `Glimmer`: Wires components together, initialization sequence

**Layer 4: Extensions**
- `StoryManager`: Slide-based presentation layer

---

## Detailed Component Review

### 1. Settings (94 LOC)

**Purpose:** Singleton state manager with event-driven updates

#### ✅ Strengths
```typescript
export class Settings extends EventTarget {
  // ✅ Good: Singleton pattern prevents multiple instances
  public static use(initial_settings: Partial<SettingsType> = {}): Settings
  
  // ✅ Good: Type-safe getters
  public get<K extends keyof SettingsType>(key: K): SettingsType[K]
  
  // ✅ Good: Events for reactive updates
  public update(new_settings: Partial<SettingsType>): void {
    // Dispatches 'update' event
  }
}
```

#### ⚠️ Issues
1. **Singleton Anti-pattern for Testing**
   ```typescript
   // ❌ Problem: Hard to reset between tests
   Settings.use({ ... }) // Always returns same instance
   
   // ✅ Better: Add reset method
   public static reset(): void {
     Settings.instance = null
   }
   ```

2. **Automatic Merge on Second `use()` Call**
   ```typescript
   Settings.use({ environment: { type: 'sky' }})
   Settings.use({ models: [...] }) // Merges with previous!
   
   // This is surprising behavior - document it clearly
   ```

3. **Missing Event Types**
   ```typescript
   // ❌ No typed event interface
   settings.addEventListener('update', (e) => {
     // e.detail is 'any'
   })
   
   // ✅ Better: Define event map
   interface SettingsEventMap {
     update: CustomEvent<SettingsType>
     environmentTextureLoaded: CustomEvent<THREE.Texture>
   }
   ```

#### 🎯 Recommendations
- Add `Settings.reset()` for testing
- Document merge behavior clearly
- Add TypeScript event map for type safety
- Consider factory pattern instead of singleton for better testability

**Rating:** ⭐⭐⭐⭐☆

---

### 2. Viewer (346 LOC)

**Purpose:** Three.js renderer, scene, camera, controls

#### ✅ Strengths
```typescript
// ✅ Good: Clean initialization
constructor(container: HTMLElement, settings: Settings)

// ✅ Good: Extensible animation system
public register_animation_callback(callback: AnimationCallback): void
public register_animation_mixer(mixer: THREE.AnimationMixer): void

// ✅ Good: Auto-orbit with user override
private _setup_orbit_animation_user_override()

// ✅ Good: Proper cleanup
public dispose(): void {
  this.stop_camera_orbit_animation()
  window.removeEventListener('resize', this._resize_handler)
  this.renderer.dispose()
}
```

#### ⚠️ Issues
1. **No Events Emitted**
   ```typescript
   // ❌ Viewer should emit lifecycle events
   // e.g., 'resize', 'render', 'camerachange'
   
   // ✅ Better:
   class Viewer extends EventTarget {
     private onWindowResize() {
       // ...
       this.dispatchEvent(new CustomEvent('resize'))
     }
   }
   ```

2. **Hardcoded Camera Settings**
   ```typescript
   // ❌ Hardcoded FOV, near, far
   this.camera = new THREE.PerspectiveCamera(75, aspect, 0.1, 1000)
   
   // ✅ Better: Accept from settings
   const cam_settings = settings.get('camera') || { fov: 75, near: 0.1, far: 1000 }
   ```

3. **Resolution Material Tracking is Fragile**
   ```typescript
   // ❌ Uses 'any' type and try/catch for disposed materials
   public register_resolution_material(mat: any)
   
   // ✅ Better: Type guard and explicit interface
   interface ResolutionMaterial {
     resolution?: THREE.Vector2
     uniforms?: { resolution: { value: THREE.Vector2 }}
   }
   ```

4. **Orbit Animation State Not Exposed**
   ```typescript
   // ❌ No way to check if orbit is active
   // ✅ Add getter
   public get is_orbiting(): boolean {
     return this._orbit_animation_id !== undefined
   }
   ```

#### 🎯 Recommendations
- Make Viewer extend EventTarget
- Extract camera settings to Settings schema
- Type resolution material interface properly
- Add state getters (is_orbiting, etc.)
- Consider splitting orbit logic into separate class

**Rating:** ⭐⭐⭐⭐☆

---

### 3. StoryManager (408 LOC)

**Purpose:** Slide-based 3D storytelling with camera keyframes and annotations

#### ✅ Strengths
```typescript
// ✅ Excellent: Clean EventTarget extension
export class StoryManager extends EventTarget {
  public goto(index: number): void {
    // ...
    this.dispatchEvent(new CustomEvent('slidechange', {
      detail: { index, prev_index, slide, total }
    }))
  }
}

// ✅ Good: Comprehensive public API
public get current_slide(): StorySlideType
public get total_slides(): number
public capture_current_state(id: string): StorySlideType
public export_story(): string

// ✅ Good: Proper cleanup
public dispose(): void {
  // Removes listeners, DOM elements, disposes 3D objects
}

// ✅ Good: Flexible trigger registration
public register_forward(trigger: HTMLElement | string): void
// Works with both DOM elements and keyboard events
```

#### ⚠️ Issues
1. **Tight Coupling to Glimmer**
   ```typescript
   // ❌ StoryManager knows too much about Glimmer internals
   this.glimmer.viewer.camera
   this.glimmer.viewer.controls.target
   this.glimmer.settings.update()
   
   // ✅ Better: Interface abstraction
   interface StoryTarget {
     get_camera_state(): CameraState
     set_camera_state(state: CameraState): void
     update_settings(settings: Partial<SettingsType>): void
   }
   ```

2. **Constructor Does Too Much**
   ```typescript
   constructor(glimmer: Glimmer, story: StoryType | string) {
     super()
     // Parse story
     // Stop orbit animation
     // Create annotations container
     // Add to scene
     this.goto(0) // ❌ Triggers side effects in constructor
   }
   
   // ✅ Better: Separate init()
   constructor(glimmer: Glimmer, story: StoryType | string) {
     super()
     this.glimmer = glimmer
     this.story = this._parse_story(story)
   }
   
   public async initialize(): Promise<void> {
     this._setup_annotations()
     this.goto(0)
   }
   ```

3. **Annotation System Needs Abstraction**
   ```typescript
   // ❌ Mixing 2D DOM and 3D Three.js in same class
   private _create_2d_annotation(annotation: AnnotationType): void
   private _create_3d_annotation(annotation: AnnotationType): void
   
   // ✅ Better: Strategy pattern
   interface AnnotationRenderer {
     render(annotation: AnnotationType): void
     clear(): void
     dispose(): void
   }
   
   class DOM2DAnnotationRenderer implements AnnotationRenderer { ... }
   class Sprite3DAnnotationRenderer implements AnnotationRenderer { ... }
   ```

4. **Camera Transitions Not Implemented**
   ```typescript
   // Set camera position (instant cut for MVP)
   this._set_camera(slide.camera)
   
   // TODO: Add smooth transitions with GSAP/anime.js
   // This should be configurable per-slide
   ```

5. **No Slide Validation on Add**
   ```typescript
   // ✅ Missing: Add slide to story at runtime
   public add_slide(slide: StorySlideType, index?: number): void {
     const validated = StorySlideSchema.parse(slide)
     if (index !== undefined) {
       this.story.slides.splice(index, 0, validated)
     } else {
       this.story.slides.push(validated)
     }
   }
   
   public remove_slide(index: number): void {
     if (this.story.slides.length <= 1) {
       throw new Error('Cannot remove last slide')
     }
     this.story.slides.splice(index, 1)
   }
   ```

#### 🎯 Recommendations
- Extract interface for Glimmer dependency injection
- Move annotation rendering to separate classes (Strategy pattern)
- Add async `initialize()` method, remove side effects from constructor
- Implement camera transitions (optional, configurable)
- Add slide CRUD operations (add/remove/update)
- Consider adding `Story` as separate class (not inline object)

**Rating:** ⭐⭐⭐⭐☆

---

### 4. Glimmer (47 LOC)

**Purpose:** Orchestrator that wires all components together

#### ✅ Strengths
```typescript
// ✅ Good: Clear initialization sequence
constructor(container: HTMLElement, initialSettings: Partial<SettingsType>) {
  // 1. Settings
  this.settings = Settings.use(initialSettings)
  // 2. Viewer
  this.viewer = new Viewer(container, this.settings)
  // 3. Environment, ModelManager
  this.environment = new Environment(this.viewer, this.settings)
  this.model_manager = new ModelManager(this.viewer, this.settings)
  // 4. Sun (depends on all above)
  this.sun = new Sun(this.viewer, this.settings, this.environment, this.model_manager)
}

// ✅ Good: Async initialization with proper ordering
async initialize() {
  await this.environment.ready
  await this.model_manager.ready
  this.sun.update()
}
```

#### ⚠️ Issues
1. **Incomplete Event Wiring**
   ```typescript
   // ❌ Only wires environment updates, not models
   this.settings.addEventListener('update', (event) => {
     const detail = (event as CustomEvent).detail
     this.environment.update(detail.environment)
     // Sun handles its own updates via settings listener ← Inconsistent!
     // ModelManager handles its own updates ← Inconsistent!
   })
   
   // ✅ Better: Centralize all wiring OR make all components self-wire
   // Option 1: Central wiring (current direction)
   this.settings.addEventListener('update', (event) => {
     const detail = (event as CustomEvent).detail
     this.environment.update(detail.environment)
     this.model_manager.update(detail.models)
     this.sun.update(detail.environment?.sun)
   })
   
   // Option 2: Self-wiring (components listen to settings themselves)
   // Already done in Environment, Sun - standardize it
   ```

2. **No Glimmer Events**
   ```typescript
   // ❌ Glimmer doesn't emit events
   // ✅ Should emit: 'ready', 'error', 'dispose'
   
   class Glimmer extends EventTarget {
     async initialize() {
       await this.environment.ready
       await this.model_manager.ready
       this.sun.update()
       this.dispatchEvent(new CustomEvent('ready'))
     }
   }
   ```

3. **Public Component Access**
   ```typescript
   // ❌ All components are public - breaks encapsulation
   glimmer.viewer.camera.position.set(...)
   glimmer.environment.texture = ...
   
   // ✅ Better: Facade pattern with controlled API
   public get_camera(): THREE.Camera { return this.viewer.camera }
   public set_camera_position(x: number, y: number, z: number): void {
     this.viewer.camera.position.set(x, y, z)
     this.dispatchEvent(new CustomEvent('camerachange'))
   }
   ```

4. **No Error Handling**
   ```typescript
   async initialize() {
     // ❌ No try/catch, errors bubble up silently
     await this.environment.ready
     await this.model_manager.ready
   }
   
   // ✅ Better:
   async initialize() {
     try {
       await this.environment.ready
       await this.model_manager.ready
       this.sun.update()
     } catch (error) {
       this.dispatchEvent(new CustomEvent('error', { detail: error }))
       throw error
     }
   }
   ```

#### 🎯 Recommendations
- Make Glimmer extend EventTarget
- Emit lifecycle events ('ready', 'error', 'dispose')
- Standardize event wiring (all in constructor OR all self-wired)
- Add facade methods for common operations
- Add comprehensive error handling
- Consider making component access private with controlled API

**Rating:** ⭐⭐⭐☆☆

---

## Cross-Cutting Concerns

### 1. Event Architecture

**Current State:**
```
Settings     → extends EventTarget ✅
Viewer       → No events ❌
Environment  → No events ❌
Sun          → No events ❌
ModelManager → No events ❌
StoryManager → extends EventTarget ✅
Glimmer      → No events ❌
```

**Problem:** Inconsistent event patterns make it hard to reason about reactive flow.

**Recommendation:**
```typescript
// ✅ Standard: All stateful components extend EventTarget
class Viewer extends EventTarget {
  // Emit: resize, render, camerachange, orbitstart, orbitstop
}

class Environment extends EventTarget {
  // Emit: loading, loaded, error, textureloaded
}

class ModelManager extends EventTarget {
  // Emit: modeladded, modelremoved, loading, loaded, error
}

class Glimmer extends EventTarget {
  // Emit: ready, error, dispose
}
```

**Rating:** ⭐⭐⭐☆☆

---

### 2. Dispose/Cleanup Pattern

**Current State:**
```typescript
// ✅ Good: Most components have dispose()
viewer.dispose()
environment.dispose()
model_manager.dispose()
story_manager.dispose()

// ⚠️ Issue: Not always called in correct order
glimmer.dispose() // Calls each component, but order matters for Three.js
```

**Problems:**
1. No dispose event to notify listeners
2. No validation that components are disposed only once
3. Potential memory leaks if dispose order is wrong

**Recommendation:**
```typescript
class Disposable extends EventTarget {
  private _disposed = false
  
  public dispose(): void {
    if (this._disposed) {
      log.warn('Already disposed')
      return
    }
    
    this._dispose_implementation()
    this._disposed = true
    this.dispatchEvent(new CustomEvent('disposed'))
  }
  
  protected abstract _dispose_implementation(): void
  
  public get is_disposed(): boolean {
    return this._disposed
  }
}

// All components extend Disposable
class Viewer extends Disposable { ... }
```

**Rating:** ⭐⭐⭐⭐☆

---

### 3. Error Handling

**Current State:**
```typescript
// ❌ Inconsistent error handling
// Some throw, some log.error(), some silently fail

// Environment.ts
if (!url) return // ❌ Silent failure
throw new Error(`Failed...`) // ❌ No error event

// StoryManager.ts
log.error(`Invalid slide index...`) // ❌ Only logs
return // ❌ Doesn't throw
```

**Recommendation:**
```typescript
class GlimmerError extends Error {
  constructor(
    message: string,
    public component: string,
    public code: string,
    public details?: any
  ) {
    super(message)
    this.name = 'GlimmerError'
  }
}

// Usage:
throw new GlimmerError(
  'Failed to load HDR',
  'Environment',
  'HDR_LOAD_FAILED',
  { url, error }
)

// Components emit error events:
this.dispatchEvent(new CustomEvent('error', {
  detail: new GlimmerError(...)
}))
```

**Rating:** ⭐⭐☆☆☆

---

### 4. Testing

**Current State:**
- ✅ 109 passing tests (1 skipped)
- ✅ Good coverage of core functionality
- ✅ Uses Vitest + happy-dom

**Issues:**
1. Settings singleton makes tests interdependent
2. No integration tests for full StoryManager flow
3. Missing tests for error cases
4. No visual regression tests

**Recommendations:**
```typescript
// 1. Add Settings.reset() for test isolation
beforeEach(() => {
  Settings.reset()
})

// 2. Add integration tests
describe('StoryManager integration', () => {
  it('should navigate through all slides', async () => {
    // Full flow test
  })
})

// 3. Test error cases
it('should handle invalid HDR URL gracefully', async () => {
  await expect(
    environment.set_hdr_environment('invalid-url')
  ).rejects.toThrow(GlimmerError)
})
```

**Rating:** ⭐⭐⭐⭐☆

---

## Architectural Patterns Analysis

### Current Patterns

1. **Singleton (Settings)**
   - ✅ Ensures single source of truth
   - ❌ Makes testing harder
   - ❌ Global state anti-pattern

2. **Dependency Injection (Constructor)**
   - ✅ Clear dependencies
   - ✅ Testable with mocks
   - ⭐⭐⭐⭐⭐

3. **Event-Driven (EventTarget)**
   - ✅ Loose coupling
   - ❌ Inconsistently applied
   - ⭐⭐⭐☆☆

4. **Reactive Updates (Settings → Components)**
   - ✅ Automatic propagation
   - ❌ Mixed wiring strategies
   - ⭐⭐⭐⭐☆

### Missing Patterns

1. **Factory Pattern** (for complex object creation)
   ```typescript
   // ✅ Recommended
   class AnnotationFactory {
     static create(type: '2d' | '3d', config: AnnotationConfig): Annotation {
       if (type === '2d') return new DOM2DAnnotation(config)
       if (type === '3d') return new Sprite3DAnnotation(config)
     }
   }
   ```

2. **Strategy Pattern** (for swappable algorithms)
   ```typescript
   // ✅ Recommended for camera transitions
   interface CameraTransition {
     execute(from: CameraState, to: CameraState, duration: number): Promise<void>
   }
   
   class InstantTransition implements CameraTransition { ... }
   class SmoothTransition implements CameraTransition { ... }
   ```

3. **Command Pattern** (for undo/redo in story editing)
   ```typescript
   interface Command {
     execute(): void
     undo(): void
   }
   
   class GotoSlideCommand implements Command {
     execute() { story_manager.goto(this.index) }
     undo() { story_manager.goto(this.prev_index) }
   }
   ```

---

## Code Quality Metrics

### Complexity
```
viewer.ts:           High   (346 LOC, many responsibilities)
story_manager.ts:    High   (408 LOC, many responsibilities)
model.ts:            High   (408 LOC)
sun.ts:              Medium (219 LOC)
environment.ts:      Medium (155 LOC)
model_manager.ts:    Medium (145 LOC)
settings.ts:         Low    (94 LOC, simple)
glimmer.ts:          Low    (47 LOC, orchestrator)
```

**Recommendation:** Split large files:
- `viewer.ts` → Extract orbit animation to separate class
- `story_manager.ts` → Extract annotation system
- `model.ts` → Extract edge generation

### Naming Conventions

**✅ Good:**
- snake_case for methods/properties
- PascalCase for classes/types
- UPPER_SNAKE_CASE for constants
- Private methods prefixed with `_`

**❌ Inconsistencies:**
```typescript
// Settings.ts
public static use() // ❌ Should be get_instance() or instance()

// Viewer.ts  
private _resolution_materials // ✅ Good
public register_resolution_material() // ✅ Good

// StoryManager.ts
public goto() // ✅ Good
private _set_camera() // ✅ Good
```

Overall naming: ⭐⭐⭐⭐☆

### Documentation

**✅ Good:**
- TSDoc comments on public methods
- README with examples
- Architecture docs (AGENTS.md, STORY_EVENT_ARCHITECTURE.md)

**❌ Missing:**
- API reference docs (consider TypeDoc)
- Architecture diagrams
- Migration guides
- Performance benchmarks

Documentation: ⭐⭐⭐☆☆

---

## Security & Performance

### Security
- ✅ No eval() or dangerous patterns
- ✅ Input validation via Zod
- ⚠️ XSS risk in annotation HTML (`innerHTML`)
  ```typescript
  // ❌ Potential XSS
  el.innerHTML = annotation.content
  
  // ✅ Better: Sanitize or use textContent for plain text
  el.innerHTML = DOMPurify.sanitize(annotation.content)
  ```

Security: ⭐⭐⭐⭐☆

### Performance
- ✅ RAF-based animation loop
- ✅ Proper disposal of Three.js resources
- ✅ Texture caching in Environment
- ⚠️ No lazy loading for large models
- ⚠️ No LOD (Level of Detail) support
- ⚠️ Annotation DOM nodes recreated on every slide change

**Recommendations:**
```typescript
// Reuse annotation DOM nodes
private _annotation_pool: Map<string, HTMLElement> = new Map()

private _create_2d_annotation(annotation: AnnotationType): void {
  const key = annotation.id || annotation.content
  let el = this._annotation_pool.get(key)
  
  if (!el) {
    el = document.createElement('div')
    this._annotation_pool.set(key, el)
  }
  
  // Update content and position
  el.innerHTML = annotation.content
  el.style.left = `${annotation.position[0]}%`
  // ...
}
```

Performance: ⭐⭐⭐⭐☆

---

## Recommendations by Priority

### 🔴 High Priority (Do First)

1. **Standardize Event Architecture**
   - Make all stateful components extend EventTarget
   - Define typed event interfaces
   - Document event contracts

2. **Fix Settings Singleton for Testing**
   - Add `Settings.reset()` method
   - Document merge behavior

3. **Add Comprehensive Error Handling**
   - Create `GlimmerError` class
   - Emit error events consistently
   - Add try/catch in all async methods

4. **XSS Protection in Annotations**
   - Sanitize HTML content
   - Or use safe alternatives (textContent, template literals)

### 🟡 Medium Priority (Do Soon)

5. **Extract Abstractions**
   - Annotation rendering strategy pattern
   - Camera transition strategy pattern
   - Orbit animation as separate class

6. **Improve Glimmer API**
   - Make Glimmer extend EventTarget
   - Add facade methods
   - Hide component internals

7. **Add Missing CRUD Operations**
   - StoryManager: add_slide(), remove_slide(), update_slide()
   - ModelManager: remove_model(), update_model()

8. **Performance Optimizations**
   - Annotation DOM pooling
   - Model lazy loading
   - LOD support

### 🟢 Low Priority (Nice to Have)

9. **Camera Transitions**
   - Implement smooth transitions with GSAP
   - Make configurable per-slide

10. **Command Pattern for Undo/Redo**
    - Enable story authoring with undo/redo
    - Implement command history

11. **API Documentation**
    - Generate TypeDoc
    - Add architecture diagrams
    - Create migration guides

12. **Visual Regression Tests**
    - Screenshot testing for rendering
    - E2E tests with Playwright

---

## Final Verdict

### Overall Architecture: ⭐⭐⭐⭐☆ (4/5)

**What's Working Well:**
- Clean separation of concerns
- Event-driven reactive updates
- Type-safe with Zod validation
- Well-tested core functionality
- Clear initialization sequence
- Proper disposal patterns

**What Needs Improvement:**
- Inconsistent event patterns across components
- Singleton Settings makes testing harder
- Missing error handling strategy
- Large classes need refactoring
- API surface too exposed (public components)
- Some performance optimizations needed

**Overall Assessment:**

Dit is een **solide, goed doordachte architectuur** voor een 3D viewer library. De code is professioneel geschreven, goed getest, en volgt de meeste best practices. De StoryManager integratie is een excellent voorbeeld van hoe je features kunt toevoegen zonder de core te vervuilen.

De grootste verbetering zou zijn om de **event architectuur te standaardiseren** - maak alle components EventTargets en definieer duidelijke event contracts. Dit maakt de codebase voorspelbaarder en makkelijker uit te breiden.

Voor een MVP/v1.0 is dit **production-ready**. Voor enterprise use zou ik de High Priority items eerst aanpakken.

---

## Code Examples: Before/After

### Example 1: Standardized Events

**Before:**
```typescript
// settings.ts
class Settings extends EventTarget { } ✅

// viewer.ts  
class Viewer { } ❌

// environment.ts
class Environment { } ❌
```

**After:**
```typescript
// All extend EventTarget
class Settings extends EventTarget {
  // Emits: 'update', 'environmentTextureLoaded'
}

class Viewer extends EventTarget {
  // Emits: 'resize', 'render', 'camerachange'
}

class Environment extends EventTarget {
  // Emits: 'loading', 'loaded', 'error'
}

class Glimmer extends EventTarget {
  // Emits: 'ready', 'error', 'dispose'
}
```

### Example 2: Error Handling

**Before:**
```typescript
// Inconsistent
if (!url) return // Silent fail
log.error('Error') // Only logs
throw new Error('Failed') // Generic error
```

**After:**
```typescript
class GlimmerError extends Error {
  constructor(
    message: string,
    public component: string,
    public code: string,
    public details?: any
  ) {
    super(message)
  }
}

// Consistent usage
if (!url) {
  const error = new GlimmerError(
    'HDR URL is required',
    'Environment',
    'MISSING_URL'
  )
  this.dispatchEvent(new CustomEvent('error', { detail: error }))
  throw error
}
```

### Example 3: Facade Pattern for Glimmer

**Before:**
```typescript
// Direct access to internals
glimmer.viewer.camera.position.set(x, y, z)
glimmer.viewer.controls.target.set(x, y, z)
glimmer.environment.texture = ...
```

**After:**
```typescript
// Controlled API
class Glimmer extends EventTarget {
  public set_camera_position(x: number, y: number, z: number): void {
    this.viewer.camera.position.set(x, y, z)
    this.dispatchEvent(new CustomEvent('camerachange'))
  }
  
  public set_camera_target(x: number, y: number, z: number): void {
    this.viewer.controls.target.set(x, y, z)
    this.viewer.controls.update()
  }
  
  public get_camera_state(): CameraState {
    return {
      position: this.viewer.camera.position.toArray(),
      target: this.viewer.controls.target.toArray()
    }
  }
}
```

---

**End of Review**
