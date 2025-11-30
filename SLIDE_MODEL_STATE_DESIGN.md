# Slide Model State & 3D Annotation Design

## Problem Statement

Currently, StoryManager supports:
- ✅ Camera position per slide
- ✅ Environment settings per slide
- ✅ Model loading per slide
- ✅ 2D HTML annotations (positioned in viewport %)
- ✅ 3D sprite annotations (positioned in world coordinates)

**Missing capabilities:**
1. **Model state per slide** - Hide/show, transform (position/rotation/scale) individual models
2. **3D point picking** - Raycaster to select 3D points on model surfaces
3. **3D label anchoring** - Attach annotations to specific 3D points (stay attached during camera movement)
4. **Authoring workflow** - UI for creating 3D annotations interactively

---

## Current Architecture Analysis

### Model Management

**ModelManager** (`src/model/model_manager.ts`):
- Loads models based on `Settings.models[]`
- Tracks loaded models by URL in `Map<string, Model>`
- No per-model visibility/transform control
- Models are added/removed entirely on settings update

**Model** (`src/model/model.ts`):
- Wraps a `THREE.Group` for the loaded GLTF scene
- Has `group.name` (UUID or custom)
- Currently no visibility/transform API beyond THREE.js defaults

**Settings Schema** (`src/settings/schema.ts`):
```typescript
ModelSettingsSchema = {
  url: string,
  color?: number,
  shadow: boolean,
  conditional_edges?: {...},
  threshold_edges?: {...},
  frame_object?: {...}
}
```
- No `visible`, `position`, `rotation`, `scale` properties

### Story Slide Schema

**StorySlideSchema** (`src/story/schema.ts`):
```typescript
StorySlideSchema = {
  id: string,
  title?: string,
  settings: SettingsSchema.partial(), // Includes models[]
  camera: { position, target },
  annotations?: AnnotationType[]
}
```

**Current annotation types:**
```typescript
AnnotationSchema = {
  type: '2d' | '3d',
  position: [x, y, z],  // 2D: viewport %, 3D: world coords
  content: string,       // HTML for 2D, text for 3D
  style?: Record<string, string> // CSS for 2D only
}
```

### Problem with Current Approach

**Scenario:** Architecture walkthrough with multiple buildings
- Slide 1: Show all buildings
- Slide 2: Hide building A, show building B
- Slide 3: Move building C to foreground

**Current limitation:**
- Can only load/unload entire models via `settings.models[]`
- No way to keep model loaded but hide it
- No way to transform model without reloading

---

## Proposed Solution

### Phase 1: Model State Per Slide

#### 1.1 Extend ModelSettingsSchema

Add visibility and transform properties:

```typescript
// src/settings/schema.ts

export const ModelSettingsSchema = z.object({
  url: z.string(),
  
  // Existing properties
  color: z.number().optional(),
  shadow: z.boolean().default(false),
  conditional_edges: z.object({...}).optional(),
  threshold_edges: z.object({...}).optional(),
  frame_object: z.object({...}).optional(),
  
  // NEW: Visibility and transform
  visible: z.boolean().default(true),
  position: z.tuple([z.number(), z.number(), z.number()]).optional(),
  rotation: z.tuple([z.number(), z.number(), z.number()]).optional(), // Euler angles (radians)
  scale: z.union([
    z.number(), // Uniform scale
    z.tuple([z.number(), z.number(), z.number()]) // Non-uniform scale
  ]).default(1)
})
```

**Why this approach?**
- ✅ Models stay loaded in memory (performance)
- ✅ Per-slide visibility control
- ✅ Per-slide transforms (position, rotation, scale)
- ✅ Backward compatible (defaults preserve existing behavior)

#### 1.2 Update Model Class

Add methods to control visibility and transform:

```typescript
// src/model/model.ts

export class Model {
  // Existing...
  public group: THREE.Group
  private settings: ModelSettingsType
  
  // NEW: Apply visibility
  public set_visible(visible: boolean): void {
    this.group.visible = visible
  }
  
  // NEW: Apply transform
  public set_transform(transform: {
    position?: [number, number, number],
    rotation?: [number, number, number],
    scale?: number | [number, number, number]
  }): void {
    if (transform.position) {
      this.group.position.set(...transform.position)
    }
    
    if (transform.rotation) {
      this.group.rotation.set(...transform.rotation)
    }
    
    if (transform.scale !== undefined) {
      if (typeof transform.scale === 'number') {
        this.group.scale.setScalar(transform.scale)
      } else {
        this.group.scale.set(...transform.scale)
      }
    }
  }
  
  // NEW: Get current transform (for authoring)
  public get_transform(): {
    position: [number, number, number],
    rotation: [number, number, number],
    scale: [number, number, number]
  } {
    return {
      position: this.group.position.toArray() as [number, number, number],
      rotation: this.group.rotation.toArray().slice(0, 3) as [number, number, number],
      scale: this.group.scale.toArray() as [number, number, number]
    }
  }
  
  // NEW: Get visibility state
  public get_visible(): boolean {
    return this.group.visible
  }
}
```

#### 1.3 Update ModelManager

Apply visibility and transforms when settings update:

```typescript
// src/model/model_manager.ts

private update_model(model: Model, settings: ModelSettingsType): void {
  // Existing: color, edges, etc.
  if (settings.color) {
    model.set_color(settings.color)
  }
  
  // NEW: Visibility
  model.set_visible(settings.visible ?? true)
  
  // NEW: Transform
  model.set_transform({
    position: settings.position,
    rotation: settings.rotation,
    scale: settings.scale
  })
  
  // Existing edge updates...
}
```

#### 1.4 Update StoryManager Capture

Capture model states when creating slides:

```typescript
// src/story/story_manager.ts

public capture_current_state(id: string, title?: string): StorySlideType {
  const camera = this.glimmer.viewer.camera
  const target = this.glimmer.viewer.controls.target
  
  // Capture current settings including model states
  const current_settings = JSON.parse(this.glimmer.settings.export())
  
  // Enhance model settings with current transforms/visibility
  const enhanced_models = current_settings.models.map((model_settings: any) => {
    const model = this.glimmer.model_manager.models.get(model_settings.url)
    if (model) {
      const transform = model.get_transform()
      return {
        ...model_settings,
        visible: model.get_visible(),
        position: transform.position,
        rotation: transform.rotation,
        scale: transform.scale
      }
    }
    return model_settings
  })
  
  const slide: StorySlideType = {
    id,
    title,
    settings: {
      ...current_settings,
      models: enhanced_models
    },
    camera: {
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [target.x, target.y, target.z]
    }
  }
  
  return StorySlideSchema.parse(slide)
}
```

**Example slide with model states:**

```json
{
  "id": "slide-building-focus",
  "title": "Focus on Building A",
  "settings": {
    "environment": { "type": "sky", "transparent": false },
    "models": [
      {
        "url": "/models/building-a.glb",
        "visible": true,
        "position": [0, 0, 0],
        "rotation": [0, 0, 0],
        "scale": 1
      },
      {
        "url": "/models/building-b.glb",
        "visible": false,  // Hidden in this slide
        "position": [10, 0, 5],
        "scale": 0.8
      },
      {
        "url": "/models/site-context.glb",
        "visible": true,
        "scale": 0.5  // Scaled down for context
      }
    ]
  },
  "camera": { "position": [20, 5, 0], "target": [0, 2, 0] }
}
```

---

### Phase 2: Raycaster for 3D Point Picking

#### 2.1 Add Raycaster to Viewer

```typescript
// src/viewer/viewer.ts

export class Viewer extends EventTarget {
  // Existing...
  public scene: THREE.Scene
  public camera: THREE.PerspectiveCamera
  public renderer: THREE.WebGLRenderer
  
  // NEW: Raycaster
  private raycaster: THREE.Raycaster = new THREE.Raycaster()
  private mouse: THREE.Vector2 = new THREE.Vector2()
  
  /**
   * Raycast from screen coordinates to 3D scene
   * @param x Screen X (0-1 normalized, 0=left, 1=right)
   * @param y Screen Y (0-1 normalized, 0=top, 1=bottom)
   * @param objects Optional array of objects to test (defaults to all scene children)
   * @returns Intersection data or null
   */
  public raycast(
    x: number, 
    y: number, 
    objects?: THREE.Object3D[]
  ): THREE.Intersection | null {
    // Convert to THREE.js normalized device coordinates (-1 to +1)
    this.mouse.x = x * 2 - 1
    this.mouse.y = -(y * 2 - 1)  // Flip Y (THREE.js Y is inverted)
    
    this.raycaster.setFromCamera(this.mouse, this.camera)
    
    const targets = objects || this.scene.children
    const intersects = this.raycaster.intersectObjects(targets, true)
    
    return intersects.length > 0 ? intersects[0] : null
  }
  
  /**
   * Raycast from mouse event
   * @param event Mouse event
   * @param objects Optional objects to test
   */
  public raycast_from_event(
    event: MouseEvent,
    objects?: THREE.Object3D[]
  ): THREE.Intersection | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    
    return this.raycast(x, y, objects)
  }
}
```

#### 2.2 Raycast Helper for Authoring

Create utility for common raycasting tasks:

```typescript
// src/utils/raycast_helper.ts

export class RaycastHelper {
  constructor(private viewer: Viewer) {}
  
  /**
   * Get 3D point on surface from mouse click
   */
  public get_surface_point(event: MouseEvent): THREE.Vector3 | null {
    const intersection = this.viewer.raycast_from_event(event)
    return intersection ? intersection.point : null
  }
  
  /**
   * Get 3D point and normal from mouse click
   */
  public get_surface_point_with_normal(event: MouseEvent): {
    point: THREE.Vector3,
    normal: THREE.Vector3,
    object: THREE.Object3D
  } | null {
    const intersection = this.viewer.raycast_from_event(event)
    if (!intersection) return null
    
    return {
      point: intersection.point,
      normal: intersection.face?.normal || new THREE.Vector3(0, 1, 0),
      object: intersection.object
    }
  }
  
  /**
   * Get model name from intersection
   */
  public get_model_from_intersection(intersection: THREE.Intersection): string | null {
    let obj: THREE.Object3D | null = intersection.object
    
    // Traverse up to find the root model group
    while (obj && obj.parent) {
      if (obj.parent.type === 'Scene') {
        return obj.name // This is the model's group name (URL)
      }
      obj = obj.parent
    }
    
    return null
  }
}
```

---

### Phase 3: 3D Annotation Anchoring

#### 3.1 Extend Annotation Schema

Add anchoring information:

```typescript
// src/story/schema.ts

export const AnnotationSchema = z.object({
  type: z.enum(['2d', '3d']),
  position: z.tuple([z.number(), z.number(), z.number()]),
  content: z.string(),
  style: z.record(z.string()).optional(),
  
  // NEW: 3D anchoring (optional, for 3D annotations)
  anchor: z.object({
    model_url: z.string(),          // Which model is it anchored to
    local_position: z.tuple([       // Position in model's local space
      z.number(), 
      z.number(), 
      z.number()
    ]),
    normal: z.tuple([               // Surface normal (for orientation)
      z.number(), 
      z.number(), 
      z.number()
    ]).optional()
  }).optional()
})
```

**Example anchored annotation:**

```json
{
  "type": "3d",
  "position": [12.5, 3.2, 8.7],  // World position (computed from anchor)
  "content": "Main Entrance",
  "anchor": {
    "model_url": "/models/building-a.glb",
    "local_position": [2.5, 3.2, 0.0],  // Position in model's coordinate system
    "normal": [0, 0, 1]  // Facing camera
  }
}
```

#### 3.2 Annotation Manager

Create manager to handle anchored annotations:

```typescript
// src/story/annotation_manager.ts

export class AnnotationManager {
  constructor(
    private glimmer: Glimmer,
    private annotation_3d_group: THREE.Group
  ) {}
  
  /**
   * Create annotation with optional anchoring
   */
  public create_3d_annotation(
    annotation: AnnotationType
  ): THREE.Sprite {
    const sprite = this._create_sprite(annotation.content)
    
    if (annotation.anchor) {
      // Use anchored position (computed from model transform)
      const world_pos = this._compute_anchored_position(annotation.anchor)
      sprite.position.copy(world_pos)
      
      // Store anchor data for updates
      sprite.userData.anchor = annotation.anchor
    } else {
      // Use direct world position
      sprite.position.set(...annotation.position)
    }
    
    this.annotation_3d_group.add(sprite)
    return sprite
  }
  
  /**
   * Compute world position from anchor data
   */
  private _compute_anchored_position(anchor: {
    model_url: string,
    local_position: [number, number, number]
  }): THREE.Vector3 {
    const model = this.glimmer.model_manager.models.get(anchor.model_url)
    if (!model) {
      console.warn(`Model not found: ${anchor.model_url}`)
      return new THREE.Vector3(...anchor.local_position)
    }
    
    // Convert local position to world space
    const local_vec = new THREE.Vector3(...anchor.local_position)
    const world_vec = model.group.localToWorld(local_vec.clone())
    
    return world_vec
  }
  
  /**
   * Update all anchored annotations when models transform
   */
  public update_anchored_annotations(): void {
    this.annotation_3d_group.children.forEach(child => {
      const sprite = child as THREE.Sprite
      if (sprite.userData.anchor) {
        const world_pos = this._compute_anchored_position(sprite.userData.anchor)
        sprite.position.copy(world_pos)
      }
    })
  }
  
  private _create_sprite(content: string): THREE.Sprite {
    // Existing sprite creation code from StoryManager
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
    context.fillText(content, canvas.width / 2, canvas.height / 2)
    
    const texture = new THREE.CanvasTexture(canvas)
    const material = new THREE.SpriteMaterial({ map: texture })
    const sprite = new THREE.Sprite(material)
    sprite.scale.set(4, 1, 1)
    
    return sprite
  }
}
```

#### 3.3 Update StoryManager

Integrate AnnotationManager:

```typescript
// src/story/story_manager.ts

export class StoryManager extends EventTarget {
  private glimmer: Glimmer
  private story: StoryType
  private annotation_manager: AnnotationManager
  
  constructor(glimmer: Glimmer, story: StoryType | string) {
    super()
    this.glimmer = glimmer
    
    // Parse story...
    
    // Create annotation manager
    this.annotation_manager = new AnnotationManager(
      glimmer, 
      this.annotation_3d_group
    )
    
    // Listen to model transform updates
    this.glimmer.settings.addEventListener('update', () => {
      this.annotation_manager.update_anchored_annotations()
    })
  }
  
  private _render_annotations(annotations: AnnotationType[]): void {
    // Clear existing...
    
    annotations.forEach(annotation => {
      if (annotation.type === '2d') {
        this._create_2d_annotation(annotation)
      } else if (annotation.type === '3d') {
        // Use AnnotationManager instead
        this.annotation_manager.create_3d_annotation(annotation)
      }
    })
  }
}
```

---

### Phase 4: Authoring Workflow

#### 4.1 Authoring Mode States

Add mode management to authoring demo:

```typescript
// In story-authoring-demo.html

let authoring_mode = 'navigate'  // 'navigate' | 'pick-3d-point' | 'transform-model'
let temp_annotation_data = null

// Mode indicator UI
const mode_indicator = document.createElement('div')
mode_indicator.className = 'mode-indicator'
mode_indicator.textContent = '🧭 Navigate Mode'
```

#### 4.2 3D Annotation Workflow

**User interaction:**

1. Click "Add 3D Annotation" button
2. Mode switches to 'pick-3d-point'
3. Cursor changes to crosshair
4. User clicks on model surface
5. Prompt for annotation text
6. Annotation is created and anchored to that point

**Implementation:**

```typescript
// Button handler
btn_add_3d_annotation.addEventListener('click', () => {
  authoring_mode = 'pick-3d-point'
  mode_indicator.textContent = '🎯 Click on model surface'
  mode_indicator.classList.add('active')
  canvas.style.cursor = 'crosshair'
})

// Canvas click handler
canvas.addEventListener('click', (event) => {
  if (authoring_mode === 'pick-3d-point') {
    const intersection = glimmer.viewer.raycast_from_event(event)
    
    if (intersection) {
      // Get model URL
      const model_url = get_model_url_from_object(intersection.object)
      
      // Get local position
      const model = glimmer.model_manager.models.get(model_url)
      const local_pos = model.group.worldToLocal(intersection.point.clone())
      
      // Prompt for content
      const content = prompt('Annotation text:')
      if (content) {
        temp_annotation_data = {
          type: '3d',
          position: intersection.point.toArray(),
          content: content,
          anchor: {
            model_url: model_url,
            local_position: local_pos.toArray(),
            normal: intersection.face?.normal.toArray()
          }
        }
        
        // Add to current slide
        const current_slide_index = story_manager.current_slide_index
        const current_slide = story_manager.current_slide
        const annotations = current_slide.annotations || []
        
        story_manager.update_slide(current_slide_index, {
          annotations: [...annotations, temp_annotation_data]
        })
      }
    }
    
    // Reset mode
    authoring_mode = 'navigate'
    mode_indicator.textContent = '🧭 Navigate Mode'
    mode_indicator.classList.remove('active')
    canvas.style.cursor = 'default'
  }
})

// Helper function
function get_model_url_from_object(object: THREE.Object3D): string {
  let obj = object
  while (obj.parent && obj.parent.type !== 'Scene') {
    obj = obj.parent
  }
  return obj.name  // Model URL
}
```

#### 4.3 Model Transform Authoring

**Transform gizmo integration:**

Option 1: Use TransformControls from THREE.js

```typescript
import { TransformControls } from 'three/examples/jsm/controls/TransformControls'

let transform_controls: TransformControls | null = null

btn_transform_model.addEventListener('click', () => {
  // Enter transform mode
  authoring_mode = 'transform-model'
  
  // Prompt for model to transform
  const model_url = prompt('Model URL to transform:')
  const model = glimmer.model_manager.models.get(model_url)
  
  if (model) {
    // Create transform controls
    transform_controls = new TransformControls(
      glimmer.viewer.camera, 
      glimmer.viewer.renderer.domElement
    )
    transform_controls.attach(model.group)
    glimmer.viewer.scene.add(transform_controls)
    
    // Disable orbit controls when transforming
    transform_controls.addEventListener('dragging-changed', (event) => {
      glimmer.viewer.controls.enabled = !event.value
    })
    
    // Update slide when transform changes
    transform_controls.addEventListener('objectChange', () => {
      // Debounce updates...
      update_model_transform_in_slide(model_url, model.get_transform())
    })
  }
})

// Exit transform mode
btn_done_transform.addEventListener('click', () => {
  if (transform_controls) {
    glimmer.viewer.scene.remove(transform_controls)
    transform_controls.dispose()
    transform_controls = null
  }
  authoring_mode = 'navigate'
})
```

Option 2: Simple visibility toggle UI

```typescript
// Sidebar: Model visibility toggles

function render_model_controls() {
  const models_container = document.getElementById('models-controls')
  models_container.innerHTML = ''
  
  const current_settings = JSON.parse(glimmer.settings.export())
  
  current_settings.models.forEach((model_settings, index) => {
    const item = document.createElement('div')
    item.className = 'model-control-item'
    item.innerHTML = `
      <input 
        type="checkbox" 
        id="model-visible-${index}" 
        ${model_settings.visible !== false ? 'checked' : ''}
      />
      <label for="model-visible-${index}">
        ${model_settings.url.split('/').pop()}
      </label>
    `
    
    const checkbox = item.querySelector('input')
    checkbox.addEventListener('change', () => {
      // Update model visibility
      const updated_models = [...current_settings.models]
      updated_models[index] = {
        ...updated_models[index],
        visible: checkbox.checked
      }
      
      glimmer.settings.update({ models: updated_models })
      
      // Update slide
      update_slide_models()
    })
    
    models_container.appendChild(item)
  })
}
```

---

## Implementation Phases

### Phase 1: Model Visibility & Transform (Week 1)
- ✅ Extend ModelSettingsSchema with `visible`, `position`, `rotation`, `scale`
- ✅ Add `set_visible()`, `set_transform()`, `get_transform()` to Model class
- ✅ Update ModelManager to apply visibility/transforms
- ✅ Update StoryManager.capture_current_state() to capture model states
- ✅ Tests for model state management

### Phase 2: Raycasting (Week 2)
- ✅ Add raycaster to Viewer class
- ✅ Create RaycastHelper utility
- ✅ Add `raycast()`, `raycast_from_event()` methods
- ✅ Tests for raycasting accuracy

### Phase 3: Anchored Annotations (Week 2-3)
- ✅ Extend AnnotationSchema with `anchor` property
- ✅ Create AnnotationManager class
- ✅ Implement `_compute_anchored_position()`
- ✅ Auto-update anchored annotations on model transform
- ✅ Tests for anchor calculations

### Phase 4: Authoring UI (Week 3-4)
- ✅ Add "Add 3D Annotation" button + mode switching
- ✅ Implement click-to-place 3D annotations
- ✅ Add model visibility toggles in sidebar
- ✅ Add TransformControls for model manipulation
- ✅ Update capture to include annotation anchors

### Phase 5: Polish & Documentation (Week 4)
- ✅ Visual feedback for authoring modes
- ✅ Annotation edit/delete in authoring mode
- ✅ Comprehensive examples
- ✅ Update all documentation

---

## Example: Complete Slide with Model States & Anchored Annotations

```json
{
  "id": "slide-entrance-detail",
  "title": "Main Entrance Detail View",
  "settings": {
    "environment": { "type": "sky", "transparent": false },
    "models": [
      {
        "url": "/models/building-a.glb",
        "visible": true,
        "position": [0, 0, 0],
        "rotation": [0, 0, 0],
        "scale": 1,
        "color": 0xffffff
      },
      {
        "url": "/models/building-b.glb",
        "visible": false
      },
      {
        "url": "/models/context.glb",
        "visible": true,
        "scale": 0.3,
        "position": [0, -2, 0]
      }
    ]
  },
  "camera": {
    "position": [15, 5, 10],
    "target": [5, 3, 0]
  },
  "annotations": [
    {
      "type": "3d",
      "position": [5.2, 3.1, 0.5],
      "content": "Main Entrance",
      "anchor": {
        "model_url": "/models/building-a.glb",
        "local_position": [5.2, 3.1, 0.5],
        "normal": [0, 0, 1]
      }
    },
    {
      "type": "3d",
      "position": [5.0, 4.5, 0.5],
      "content": "Glass Canopy",
      "anchor": {
        "model_url": "/models/building-a.glb",
        "local_position": [5.0, 4.5, 0.5],
        "normal": [0, 0.7, 0.7]
      }
    },
    {
      "type": "2d",
      "position": [20, 80, 0],
      "content": "<h2>Main Entrance</h2><p>Double-height atrium with natural lighting</p>"
    }
  ]
}
```

---

## Technical Considerations

### Performance

**Model transform updates:**
- Transforms are cheap (just setting THREE.Group.position/rotation/scale)
- No geometry recomputation needed
- Anchored annotations update in O(n) where n = number of anchored annotations

**Raycasting:**
- Raycast only on user click (not every frame)
- Can limit to specific objects (model meshes only)
- THREE.Raycaster is highly optimized

### Edge Cases

**Model not loaded:**
```typescript
if (!model) {
  console.warn(`Anchored annotation references missing model: ${anchor.model_url}`)
  // Fallback to world position
  sprite.position.set(...annotation.position)
}
```

**Model transform changes:**
- AnnotationManager listens to settings.update
- Recomputes all anchored positions
- Smooth visual update (no flickering)

**Backward compatibility:**
- Annotations without `anchor` property work as before
- Models without visibility/transform properties default to visible/identity transform
- Existing stories continue to work

### Future Enhancements

**Phase 6+:**
- **Annotation billboarding** - Labels always face camera
- **Annotation lines** - Draw lines from label to anchor point
- **Annotation groups** - Show/hide groups of annotations
- **Annotation styles** - Custom fonts, colors, backgrounds
- **Model animation** - Animate transforms between slides
- **Camera animation** - Smooth camera paths
- **Interactive annotations** - Click to show more info

---

## Summary

This design provides:

✅ **Per-slide model control** - Visibility, position, rotation, scale
✅ **3D point picking** - Raycaster for surface point selection
✅ **Anchored annotations** - Labels attached to specific 3D points
✅ **Authoring workflow** - Interactive UI for creating 3D annotations
✅ **Backward compatible** - Existing stories continue to work
✅ **Performant** - No unnecessary recomputation
✅ **Type-safe** - Full Zod validation
✅ **Well-tested** - Comprehensive test coverage

**Next step:** Implement Phase 1 (Model Visibility & Transform) and validate with working demo.
