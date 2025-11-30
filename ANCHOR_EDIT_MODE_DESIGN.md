# 3D Cursor & Anchor Edit Mode Design

## Addendum to SLIDE_MODEL_STATE_DESIGN.md

This document extends the original design with visual authoring tools for anchored annotations.

---

## New Requirements

### 1. 3D Cursor Visualization
**Problem:** Users can't see where they're clicking on 3D models during annotation placement.

**Solution:** Real-time 3D cursor that follows mouse over model surfaces.

### 2. Anchor Edit Mode Visuals
**Problem:** Anchors are invisible - no way to see/edit existing anchor positions.

**Solution:** Visual anchor markers (spheres/gizmos) in edit mode with CRUD operations.

### 3. Viewer vs Edit Mode
**Problem:** Need clear separation between presentation and authoring.

**Solution:** 
- **Viewer mode:** Annotations visible as labels, anchors hidden
- **Edit mode:** Anchor markers visible, interactive, CRUD enabled

---

## Design: 3D Cursor System

### Overview

A 3D cursor that:
- Follows mouse in real-time during raycast
- Shows surface position, normal direction
- Updates every frame (only when in edit mode)
- Provides visual feedback before placing annotation

### Implementation

#### 3D Cursor Class

```typescript
// src/utils/cursor_3d.ts

import * as THREE from 'three'

export class Cursor3D {
  private sphere: THREE.Mesh
  private normal_arrow: THREE.ArrowHelper
  private group: THREE.Group
  private scene: THREE.Scene
  private visible_state: boolean = false
  
  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.group = new THREE.Group()
    this.group.name = '3d-cursor'
    
    // Create cursor sphere (small, bright)
    const sphere_geometry = new THREE.SphereGeometry(0.1, 16, 16)
    const sphere_material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.8,
      depthTest: false  // Always visible on top
    })
    this.sphere = new THREE.Mesh(sphere_geometry, sphere_material)
    
    // Create normal indicator (arrow)
    this.normal_arrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),  // Default direction
      new THREE.Vector3(0, 0, 0),  // Default position
      0.5,                          // Length
      0xffff00,                     // Yellow
      0.2,                          // Head length
      0.1                           // Head width
    )
    
    this.group.add(this.sphere)
    this.group.add(this.normal_arrow)
    this.group.visible = false
    
    this.scene.add(this.group)
  }
  
  /**
   * Update cursor position from raycast intersection
   */
  public update(intersection: THREE.Intersection | null): void {
    if (!intersection) {
      this.hide()
      return
    }
    
    this.show()
    
    // Update sphere position
    this.sphere.position.copy(intersection.point)
    
    // Update arrow (normal direction)
    if (intersection.face) {
      const normal = intersection.face.normal.clone()
      
      // Transform normal to world space
      const normal_matrix = new THREE.Matrix3()
        .getNormalMatrix(intersection.object.matrixWorld)
      normal.applyMatrix3(normal_matrix).normalize()
      
      this.normal_arrow.position.copy(intersection.point)
      this.normal_arrow.setDirection(normal)
    }
  }
  
  /**
   * Show cursor
   */
  public show(): void {
    if (!this.visible_state) {
      this.group.visible = true
      this.visible_state = true
    }
  }
  
  /**
   * Hide cursor
   */
  public hide(): void {
    if (this.visible_state) {
      this.group.visible = false
      this.visible_state = false
    }
  }
  
  /**
   * Get current cursor position
   */
  public get_position(): THREE.Vector3 {
    return this.sphere.position.clone()
  }
  
  /**
   * Get current cursor normal
   */
  public get_normal(): THREE.Vector3 {
    return this.normal_arrow.position.clone()
  }
  
  /**
   * Set cursor color (for feedback)
   */
  public set_color(color: number): void {
    (this.sphere.material as THREE.MeshBasicMaterial).color.setHex(color)
  }
  
  /**
   * Dispose resources
   */
  public dispose(): void {
    this.sphere.geometry.dispose()
    ;(this.sphere.material as THREE.Material).dispose()
    this.normal_arrow.dispose()
    this.scene.remove(this.group)
  }
}
```

#### Integration with Viewer

```typescript
// src/viewer/viewer.ts

export class Viewer extends EventTarget {
  // Existing...
  private raycaster: THREE.Raycaster = new THREE.Raycaster()
  
  // NEW: 3D cursor
  private cursor_3d: Cursor3D | null = null
  
  /**
   * Enable 3D cursor (for edit mode)
   */
  public enable_3d_cursor(): void {
    if (!this.cursor_3d) {
      this.cursor_3d = new Cursor3D(this.scene)
    }
  }
  
  /**
   * Disable 3D cursor
   */
  public disable_3d_cursor(): void {
    if (this.cursor_3d) {
      this.cursor_3d.dispose()
      this.cursor_3d = null
    }
  }
  
  /**
   * Update 3D cursor from mouse position
   * Call this on mousemove when in edit mode
   */
  public update_3d_cursor(event: MouseEvent, objects?: THREE.Object3D[]): void {
    if (!this.cursor_3d) return
    
    const intersection = this.raycast_from_event(event, objects)
    this.cursor_3d.update(intersection)
  }
}
```

#### Usage in Authoring Demo

```typescript
// In story-authoring-demo.html

let edit_mode_enabled = false

// Enable edit mode
btn_toggle_edit_mode.addEventListener('click', () => {
  edit_mode_enabled = !edit_mode_enabled
  
  if (edit_mode_enabled) {
    // Enable 3D cursor
    glimmer.viewer.enable_3d_cursor()
    
    // Add mousemove listener
    canvas.addEventListener('mousemove', on_mouse_move)
    
    // Show anchor markers
    anchor_manager.show_all_markers()
  } else {
    // Disable 3D cursor
    glimmer.viewer.disable_3d_cursor()
    
    // Remove mousemove listener
    canvas.removeEventListener('mousemove', on_mouse_move)
    
    // Hide anchor markers
    anchor_manager.hide_all_markers()
  }
})

function on_mouse_move(event: MouseEvent) {
  // Update 3D cursor position
  glimmer.viewer.update_3d_cursor(event)
}
```

**Visual feedback states:**

```typescript
// Green: Ready to place annotation
cursor_3d.set_color(0x00ff00)

// Yellow: Hovering near existing anchor
cursor_3d.set_color(0xffff00)

// Red: Invalid placement (e.g., not on model)
cursor_3d.set_color(0xff0000)
```

---

## Design: Anchor Edit Mode Visualization

### Overview

Visual markers for each anchor that are:
- **Visible only in edit mode**
- **Interactive** (hover, click, drag)
- **Show anchor position** with 3D sphere/gizmo
- **Show connection** to label with line
- **Support CRUD** operations (select, move, delete)

### Anchor Marker System

#### AnchorMarker Class

```typescript
// src/story/anchor_marker.ts

import * as THREE from 'three'
import type { AnnotationType } from './schema'

export class AnchorMarker {
  public group: THREE.Group
  private sphere: THREE.Mesh
  private line: THREE.Line
  private label_position: THREE.Vector3
  private selected: boolean = false
  
  constructor(
    public annotation: AnnotationType,
    anchor_world_pos: THREE.Vector3,
    label_world_pos: THREE.Vector3
  ) {
    this.group = new THREE.Group()
    this.group.name = `anchor-marker-${annotation.content}`
    this.label_position = label_world_pos
    
    // Create anchor sphere (at surface point)
    const sphere_geometry = new THREE.SphereGeometry(0.15, 16, 16)
    const sphere_material = new THREE.MeshBasicMaterial({
      color: 0xff6600,
      transparent: true,
      opacity: 0.7,
      depthTest: false
    })
    this.sphere = new THREE.Mesh(sphere_geometry, sphere_material)
    this.sphere.position.copy(anchor_world_pos)
    
    // Create line from anchor to label
    const line_geometry = new THREE.BufferGeometry().setFromPoints([
      anchor_world_pos,
      label_world_pos
    ])
    const line_material = new THREE.LineBasicMaterial({
      color: 0xff6600,
      transparent: true,
      opacity: 0.5,
      depthTest: false
    })
    this.line = new THREE.Line(line_geometry, line_material)
    
    this.group.add(this.sphere)
    this.group.add(this.line)
    
    // Store reference for raycasting
    this.sphere.userData.anchor_marker = this
  }
  
  /**
   * Update marker selection state
   */
  public set_selected(selected: boolean): void {
    this.selected = selected
    
    const material = this.sphere.material as THREE.MeshBasicMaterial
    if (selected) {
      material.color.setHex(0x00ff00)  // Green when selected
      material.opacity = 1.0
      this.sphere.scale.setScalar(1.3)
    } else {
      material.color.setHex(0xff6600)  // Orange default
      material.opacity = 0.7
      this.sphere.scale.setScalar(1.0)
    }
  }
  
  /**
   * Update marker hover state
   */
  public set_hover(hover: boolean): void {
    if (this.selected) return  // Don't change if selected
    
    const material = this.sphere.material as THREE.MeshBasicMaterial
    if (hover) {
      material.color.setHex(0xffff00)  // Yellow on hover
      this.sphere.scale.setScalar(1.2)
    } else {
      material.color.setHex(0xff6600)  // Orange default
      this.sphere.scale.setScalar(1.0)
    }
  }
  
  /**
   * Update anchor position (when dragging)
   */
  public update_position(new_anchor_pos: THREE.Vector3): void {
    this.sphere.position.copy(new_anchor_pos)
    
    // Update line
    const positions = [
      new_anchor_pos,
      this.label_position
    ]
    this.line.geometry.setFromPoints(positions)
    this.line.geometry.attributes.position.needsUpdate = true
  }
  
  /**
   * Update label position (updates line endpoint)
   */
  public update_label_position(new_label_pos: THREE.Vector3): void {
    this.label_position = new_label_pos
    
    const positions = [
      this.sphere.position,
      new_label_pos
    ]
    this.line.geometry.setFromPoints(positions)
    this.line.geometry.attributes.position.needsUpdate = true
  }
  
  /**
   * Get sphere for raycasting
   */
  public get_interactive_object(): THREE.Mesh {
    return this.sphere
  }
  
  /**
   * Dispose resources
   */
  public dispose(): void {
    this.sphere.geometry.dispose()
    ;(this.sphere.material as THREE.Material).dispose()
    this.line.geometry.dispose()
    ;(this.line.material as THREE.Material).dispose()
  }
}
```

#### AnchorMarkerManager Class

```typescript
// src/story/anchor_marker_manager.ts

import * as THREE from 'three'
import { AnchorMarker } from './anchor_marker'
import type { AnnotationType } from './schema'
import type { Glimmer } from '../glimmer'

export class AnchorMarkerManager {
  private markers: Map<string, AnchorMarker> = new Map()
  private marker_group: THREE.Group
  private scene: THREE.Scene
  private selected_marker: AnchorMarker | null = null
  
  constructor(private glimmer: Glimmer) {
    this.scene = glimmer.viewer.scene
    
    this.marker_group = new THREE.Group()
    this.marker_group.name = 'anchor-markers'
    this.marker_group.visible = false  // Hidden by default (viewer mode)
    
    this.scene.add(this.marker_group)
  }
  
  /**
   * Create markers for all annotations with anchors
   */
  public create_markers(annotations: AnnotationType[]): void {
    this.clear_markers()
    
    annotations.forEach((annotation, index) => {
      if (annotation.anchor && annotation.type === '3d') {
        const marker_id = `${annotation.anchor.model_url}-${index}`
        
        // Compute anchor world position
        const anchor_world_pos = this._compute_anchor_world_pos(annotation.anchor)
        
        // Label world position (from annotation.position)
        const label_world_pos = new THREE.Vector3(...annotation.position)
        
        // Create marker
        const marker = new AnchorMarker(
          annotation,
          anchor_world_pos,
          label_world_pos
        )
        
        this.markers.set(marker_id, marker)
        this.marker_group.add(marker.group)
      }
    })
  }
  
  /**
   * Show all markers (edit mode)
   */
  public show_all_markers(): void {
    this.marker_group.visible = true
  }
  
  /**
   * Hide all markers (viewer mode)
   */
  public hide_all_markers(): void {
    this.marker_group.visible = false
  }
  
  /**
   * Clear all markers
   */
  public clear_markers(): void {
    this.markers.forEach(marker => marker.dispose())
    this.markers.clear()
    
    while (this.marker_group.children.length > 0) {
      this.marker_group.remove(this.marker_group.children[0])
    }
  }
  
  /**
   * Raycast to detect marker hover/click
   */
  public raycast_markers(event: MouseEvent): AnchorMarker | null {
    const intersection = this.glimmer.viewer.raycast_from_event(event)
    
    if (intersection && intersection.object.userData.anchor_marker) {
      return intersection.object.userData.anchor_marker as AnchorMarker
    }
    
    return null
  }
  
  /**
   * Select a marker
   */
  public select_marker(marker: AnchorMarker | null): void {
    // Deselect previous
    if (this.selected_marker) {
      this.selected_marker.set_selected(false)
    }
    
    // Select new
    this.selected_marker = marker
    if (marker) {
      marker.set_selected(true)
    }
  }
  
  /**
   * Get selected marker
   */
  public get_selected_marker(): AnchorMarker | null {
    return this.selected_marker
  }
  
  /**
   * Delete a marker
   */
  public delete_marker(marker: AnchorMarker): void {
    // Remove from map
    for (const [id, m] of this.markers.entries()) {
      if (m === marker) {
        this.markers.delete(id)
        break
      }
    }
    
    // Remove from scene
    this.marker_group.remove(marker.group)
    marker.dispose()
    
    // Deselect if was selected
    if (this.selected_marker === marker) {
      this.selected_marker = null
    }
  }
  
  /**
   * Update all markers (when models transform)
   */
  public update_all_markers(): void {
    this.markers.forEach(marker => {
      if (marker.annotation.anchor) {
        const anchor_world_pos = this._compute_anchor_world_pos(marker.annotation.anchor)
        marker.update_position(anchor_world_pos)
      }
    })
  }
  
  /**
   * Compute anchor world position from model local position
   */
  private _compute_anchor_world_pos(anchor: {
    model_url: string,
    local_position: [number, number, number]
  }): THREE.Vector3 {
    const model = this.glimmer.model_manager.models.get(anchor.model_url)
    
    if (!model) {
      console.warn(`Model not found: ${anchor.model_url}`)
      return new THREE.Vector3(...anchor.local_position)
    }
    
    const local_vec = new THREE.Vector3(...anchor.local_position)
    return model.group.localToWorld(local_vec.clone())
  }
  
  /**
   * Dispose all resources
   */
  public dispose(): void {
    this.clear_markers()
    this.scene.remove(this.marker_group)
  }
}
```

---

## Design: Anchor CRUD in Edit Mode

### User Interactions

#### Create Anchor (3D Annotation)

**Workflow:**
1. Click "Add 3D Annotation" button
2. 3D cursor appears, follows mouse over models
3. User clicks on surface
4. Prompt for annotation text
5. Anchor marker appears at click point
6. Label sprite appears above anchor
7. Orange line connects anchor to label

**Code:**
```typescript
btn_add_annotation.addEventListener('click', () => {
  authoring_mode = 'place-anchor'
  canvas.style.cursor = 'crosshair'
  mode_indicator.textContent = '🎯 Click on model surface to place annotation'
})

canvas.addEventListener('click', (event) => {
  if (authoring_mode === 'place-anchor') {
    const intersection = glimmer.viewer.raycast_from_event(event)
    
    if (intersection) {
      const content = prompt('Annotation text:')
      if (!content) {
        authoring_mode = 'edit'
        return
      }
      
      // Get model and compute local position
      const model_url = get_model_url_from_intersection(intersection)
      const model = glimmer.model_manager.models.get(model_url)
      const local_pos = model.group.worldToLocal(intersection.point.clone())
      
      // Create annotation
      const annotation: AnnotationType = {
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
      add_annotation_to_current_slide(annotation)
      
      // Create marker
      const marker = anchor_marker_manager.create_marker_for_annotation(annotation)
      
      authoring_mode = 'edit'
      canvas.style.cursor = 'default'
    }
  }
})
```

#### Select Anchor

**Workflow:**
1. In edit mode, click on anchor marker sphere
2. Marker turns green, scales up
3. Info panel shows annotation details
4. Enable delete/edit buttons

**Code:**
```typescript
canvas.addEventListener('click', (event) => {
  if (authoring_mode === 'edit') {
    const marker = anchor_marker_manager.raycast_markers(event)
    
    if (marker) {
      anchor_marker_manager.select_marker(marker)
      
      // Show details in sidebar
      show_annotation_details(marker.annotation)
      
      // Enable edit/delete buttons
      btn_edit_annotation.disabled = false
      btn_delete_annotation.disabled = false
    } else {
      // Clicked empty space - deselect
      anchor_marker_manager.select_marker(null)
      hide_annotation_details()
      btn_edit_annotation.disabled = true
      btn_delete_annotation.disabled = true
    }
  }
})
```

#### Update Anchor (Move)

**Option 1: Click to reposition**
```typescript
btn_reposition_anchor.addEventListener('click', () => {
  const selected = anchor_marker_manager.get_selected_marker()
  if (!selected) return
  
  authoring_mode = 'reposition-anchor'
  canvas.style.cursor = 'crosshair'
  mode_indicator.textContent = '🎯 Click new position for anchor'
})

canvas.addEventListener('click', (event) => {
  if (authoring_mode === 'reposition-anchor') {
    const intersection = glimmer.viewer.raycast_from_event(event)
    
    if (intersection) {
      const selected = anchor_marker_manager.get_selected_marker()
      const model_url = get_model_url_from_intersection(intersection)
      const model = glimmer.model_manager.models.get(model_url)
      const local_pos = model.group.worldToLocal(intersection.point.clone())
      
      // Update annotation
      selected.annotation.anchor = {
        model_url: model_url,
        local_position: local_pos.toArray(),
        normal: intersection.face?.normal.toArray()
      }
      selected.annotation.position = intersection.point.toArray()
      
      // Update marker
      selected.update_position(intersection.point)
      
      // Update slide
      update_current_slide_annotations()
      
      authoring_mode = 'edit'
      canvas.style.cursor = 'default'
    }
  }
})
```

**Option 2: Drag anchor (TransformControls)**
```typescript
import { TransformControls } from 'three/examples/jsm/controls/TransformControls'

let anchor_transform_controls: TransformControls | null = null

function enable_anchor_dragging(marker: AnchorMarker) {
  anchor_transform_controls = new TransformControls(
    glimmer.viewer.camera,
    glimmer.viewer.renderer.domElement
  )
  
  anchor_transform_controls.setMode('translate')
  anchor_transform_controls.attach(marker.sphere)
  glimmer.viewer.scene.add(anchor_transform_controls)
  
  // Disable orbit when dragging
  anchor_transform_controls.addEventListener('dragging-changed', (event) => {
    glimmer.viewer.controls.enabled = !event.value
  })
  
  // Update annotation on change
  anchor_transform_controls.addEventListener('objectChange', () => {
    // Get new world position
    const new_world_pos = marker.sphere.position.clone()
    
    // Convert to model local space
    const model = glimmer.model_manager.models.get(marker.annotation.anchor!.model_url)
    const new_local_pos = model.group.worldToLocal(new_world_pos.clone())
    
    // Update annotation
    marker.annotation.anchor!.local_position = new_local_pos.toArray()
    marker.annotation.position = new_world_pos.toArray()
    
    // Update marker visuals
    marker.update_position(new_world_pos)
    
    // Debounce slide update...
    debounced_update_slide()
  })
}

function disable_anchor_dragging() {
  if (anchor_transform_controls) {
    glimmer.viewer.scene.remove(anchor_transform_controls)
    anchor_transform_controls.dispose()
    anchor_transform_controls = null
  }
}
```

#### Update Anchor (Edit Text)

```typescript
btn_edit_annotation.addEventListener('click', () => {
  const selected = anchor_marker_manager.get_selected_marker()
  if (!selected) return
  
  const new_content = prompt('New annotation text:', selected.annotation.content)
  
  if (new_content && new_content !== selected.annotation.content) {
    selected.annotation.content = new_content
    
    // Update label sprite
    story_manager.re_render_current_slide_annotations()
    
    // Update slide
    update_current_slide_annotations()
  }
})
```

#### Delete Anchor

```typescript
btn_delete_annotation.addEventListener('click', () => {
  const selected = anchor_marker_manager.get_selected_marker()
  if (!selected) return
  
  if (confirm(`Delete annotation "${selected.annotation.content}"?`)) {
    // Remove from annotations array
    const current_slide = story_manager.current_slide
    const updated_annotations = current_slide.annotations!.filter(
      ann => ann !== selected.annotation
    )
    
    // Update slide
    story_manager.update_slide(story_manager.current_slide_index, {
      annotations: updated_annotations
    })
    
    // Delete marker
    anchor_marker_manager.delete_marker(selected)
    
    // Update UI
    hide_annotation_details()
    btn_edit_annotation.disabled = true
    btn_delete_annotation.disabled = true
  }
})
```

---

## Design: Viewer vs Edit Mode

### Mode States

```typescript
type ViewerMode = 'viewer' | 'edit'

let current_mode: ViewerMode = 'viewer'
```

### Mode Differences

| Feature | Viewer Mode | Edit Mode |
|---------|------------|-----------|
| Anchor markers | Hidden | Visible |
| Anchor lines | Hidden | Visible |
| 3D cursor | Hidden | Visible (on hover) |
| Annotation labels | Visible | Visible |
| Click behavior | Navigate | Select/Place anchor |
| OrbitControls | Enabled | Enabled (except when dragging) |
| UI Controls | Navigation only | Full authoring tools |

### Mode Switching

```typescript
function set_viewer_mode(mode: ViewerMode) {
  current_mode = mode
  
  if (mode === 'viewer') {
    // Hide authoring tools
    glimmer.viewer.disable_3d_cursor()
    anchor_marker_manager.hide_all_markers()
    
    // Remove edit event listeners
    canvas.removeEventListener('mousemove', on_edit_mouse_move)
    
    // Show viewer UI
    show_navigation_controls()
    hide_authoring_controls()
    
    // Update mode indicator
    mode_indicator.textContent = '📖 Viewer Mode'
    mode_indicator.className = 'mode-viewer'
    
  } else if (mode === 'edit') {
    // Show authoring tools
    glimmer.viewer.enable_3d_cursor()
    anchor_marker_manager.show_all_markers()
    anchor_marker_manager.create_markers(story_manager.current_slide.annotations || [])
    
    // Add edit event listeners
    canvas.addEventListener('mousemove', on_edit_mouse_move)
    
    // Show authoring UI
    hide_navigation_controls()
    show_authoring_controls()
    
    // Update mode indicator
    mode_indicator.textContent = '✏️ Edit Mode'
    mode_indicator.className = 'mode-edit'
  }
}

// Toggle button
btn_toggle_mode.addEventListener('click', () => {
  const new_mode = current_mode === 'viewer' ? 'edit' : 'viewer'
  set_viewer_mode(new_mode)
})
```

### UI Layout

```html
<!-- Mode indicator (top-left) -->
<div id="mode-indicator" class="mode-viewer">📖 Viewer Mode</div>

<!-- Mode toggle (top-right) -->
<button id="btn-toggle-mode" class="btn-mode-toggle">
  Switch to Edit Mode
</button>

<!-- Edit mode toolbar (bottom, hidden in viewer mode) -->
<div id="edit-toolbar" class="toolbar-edit" style="display: none;">
  <button id="btn-add-annotation">➕ Add 3D Annotation</button>
  <button id="btn-reposition-anchor" disabled>📍 Reposition</button>
  <button id="btn-edit-annotation" disabled>✏️ Edit Text</button>
  <button id="btn-delete-annotation" disabled>🗑️ Delete</button>
</div>

<!-- Annotation details panel (right sidebar, edit mode only) -->
<div id="annotation-details" class="panel-details" style="display: none;">
  <h3>Selected Annotation</h3>
  <div id="annotation-content"></div>
  <div id="annotation-model"></div>
  <div id="annotation-position"></div>
</div>
```

---

## Updated Authoring Workflow

### Complete Edit Mode Flow

```
User enters Edit Mode
  ↓
[Anchor markers appear on all existing annotations]
[3D cursor appears on mouse hover]
  ↓
User clicks "Add 3D Annotation"
  ↓
[3D cursor follows mouse, shows surface position & normal]
  ↓
User clicks on model surface
  ↓
[Prompt for annotation text]
  ↓
[New anchor marker appears at click point]
[New label sprite appears above anchor]
[Orange line connects anchor to label]
  ↓
User clicks on existing anchor marker
  ↓
[Marker turns green (selected)]
[Details panel shows annotation info]
[Edit/Delete buttons enabled]
  ↓
User clicks "Reposition"
  ↓
[3D cursor reappears]
[User clicks new surface position]
[Anchor marker moves to new position]
[Line updates to new position]
  ↓
User clicks "Delete"
  ↓
[Confirmation dialog]
[Marker removed]
[Annotation removed from slide]
  ↓
User switches back to Viewer Mode
  ↓
[All markers hidden]
[3D cursor hidden]
[Only labels visible]
```

---

## Implementation Phases (Updated)

### Phase 1: Model State (Week 1)
- Same as before: visibility, position, rotation, scale

### Phase 2: Raycasting + 3D Cursor (Week 2)
- ✅ Add raycaster to Viewer
- ✅ Create Cursor3D class
- ✅ Real-time cursor update on mousemove
- ✅ Color feedback (green/yellow/red)
- ✅ Tests for raycasting

### Phase 3: Anchor Visualization (Week 3)
- ✅ Create AnchorMarker class
- ✅ Create AnchorMarkerManager class
- ✅ Show/hide markers on mode switch
- ✅ Sphere + line rendering
- ✅ Selection states (default/hover/selected)

### Phase 4: Anchor CRUD (Week 3-4)
- ✅ Create: Click-to-place workflow
- ✅ Read: Show annotation details
- ✅ Update: Reposition (click new location or drag)
- ✅ Update: Edit text
- ✅ Delete: Remove annotation + marker

### Phase 5: Mode Management (Week 4)
- ✅ Viewer/Edit mode toggle
- ✅ Mode-specific UI visibility
- ✅ Mode indicator
- ✅ Event listener management

### Phase 6: Polish (Week 4-5)
- ✅ Hover states for anchor markers
- ✅ Keyboard shortcuts (Delete key, Esc to deselect)
- ✅ Undo/Redo for annotation operations
- ✅ Annotation list in sidebar
- ✅ Comprehensive demo

---

## Visual Design

### Colors & States

**3D Cursor:**
- Green `0x00ff00` - Ready to place
- Yellow `0xffff00` - Near existing anchor
- Red `0xff0000` - Invalid placement

**Anchor Markers:**
- Orange `0xff6600` - Default state
- Yellow `0xffff00` - Hover state
- Green `0x00ff00` - Selected state
- Scale: 1.0 → 1.2 (hover) → 1.3 (selected)

**Connection Lines:**
- Orange `0xff6600` - Default
- Opacity: 0.5
- Dashed pattern (optional enhancement)

**Materials:**
- All use `depthTest: false` to always render on top
- All use transparency for better visibility

---

## Code Summary

### New Classes

1. **Cursor3D** (`src/utils/cursor_3d.ts`)
   - Real-time 3D cursor
   - Shows position + normal
   - Color feedback

2. **AnchorMarker** (`src/story/anchor_marker.ts`)
   - Visual marker for single anchor
   - Sphere + line to label
   - Selection/hover states

3. **AnchorMarkerManager** (`src/story/anchor_marker_manager.ts`)
   - Manages all anchor markers
   - Create/delete/select operations
   - Show/hide on mode switch

### Extended Classes

1. **Viewer** - Add 3D cursor enable/disable/update
2. **StoryManager** - Integration with AnchorMarkerManager
3. **Authoring Demo** - Mode switching, CRUD UI

---

## Example: Complete Edit Mode Session

```typescript
// 1. Switch to edit mode
set_viewer_mode('edit')
// → Anchor markers appear
// → 3D cursor enabled

// 2. Add new annotation
authoring_mode = 'place-anchor'
// → User clicks on building facade at (12, 5, 3)
// → Prompt: "Entrance"
// → Anchor marker created
// → Label sprite created above it
// → Orange line connects them

// 3. Select existing annotation
// → User clicks anchor marker
// → Marker turns green, scales up
// → Details panel shows "Entrance" info
// → Edit/Delete buttons enabled

// 4. Reposition anchor
authoring_mode = 'reposition-anchor'
// → 3D cursor follows mouse
// → User clicks new position (12.5, 5.2, 3.1)
// → Anchor marker moves
// → Line updates
// → Slide data updated

// 5. Edit text
// → Prompt: "Main Entrance"
// → Label sprite updates
// → Slide data updated

// 6. Delete annotation
// → Confirmation: OK
// → Marker removed
// → Label removed
// → Slide data updated

// 7. Switch to viewer mode
set_viewer_mode('viewer')
// → All markers hidden
// → 3D cursor disabled
// → Only labels visible
```

---

## Summary

Uitgebreid design met:

✅ **3D Cursor** - Real-time surface position visualization  
✅ **Anchor Markers** - Visual spheres + lines in edit mode  
✅ **CRUD Operations** - Create, select, move, edit text, delete  
✅ **Mode Switching** - Clear viewer/edit mode separation  
✅ **Visual Feedback** - Colors, hover, selection states  
✅ **Clean API** - Modular classes, type-safe  

**Next:** Implement Phase 2 (Raycaster + 3D Cursor) or vraag om verduidelijking.
