# Section Box Implementation Plan

## Overview

Add interactive architectural section box functionality to Glimmer using `three-bvh-csg` library. Section boxes use INTERSECTION operation to show only geometry inside a bounding box, with 6 draggable plane handles for editing. Section box state is serializable to story slides.

## Architecture

```
Geometry → BoundingBox → 6 Planes → Each plane has normal-aligned drag gizmo
Operation: INTERSECTION (show only what's INSIDE the box)
State: Stored per slide in story JSON
```

## Milestones

### Milestone 1: Core Infrastructure ✅
- [x] Install three-bvh-csg and three-mesh-bvh
- [x] Create src/section/ module structure
- [x] Basic PlaneHandle class
- [x] Basic SectionBox class with INTERSECTION

**Success Criteria:** Can programmatically create section box and cut a model

### Milestone 2: Interactive Editing 🎯
- [ ] PlaneHandle drag interactions
- [ ] Box3Helper visualization
- [ ] Live preview during drag
- [ ] Enter/exit edit mode

**Success Criteria:** Can drag handles to adjust section box bounds in real-time

### Milestone 3: Story Integration 📖
- [ ] Extend slide schema with section_box field
- [ ] StoryManager.goto_slide() applies section box
- [ ] Authoring mode: save section box to slide
- [ ] Serialize/deserialize section box state

**Success Criteria:** Section boxes persist in story JSON and restore correctly

### Milestone 4: Polish & Testing ✨
- [ ] Unit tests for bounds management
- [ ] Unit tests for handle positioning
- [ ] Demo example
- [ ] Documentation
- [ ] Bundle size verification

**Success Criteria:** 100% test coverage, working demo, docs complete

## Implementation Tasks

### Phase 1: Dependencies & Structure
- [x] Install three-bvh-csg@^0.0.17
- [x] Install three-mesh-bvh@^0.6.6
- [x] Create src/section/index.ts
- [x] Create src/section/plane_handle.ts
- [x] Create src/section/section_box.ts
- [ ] Create src/section/schema.ts

### Phase 2: PlaneHandle Class
- [ ] Gizmo mesh creation (cone geometry)
- [ ] Axis color coding (X=red, Y=green, Z=blue)
- [ ] update_from_bounds() positioning
- [ ] get_normal() helper
- [ ] Dispose method

### Phase 3: SectionBox Class
- [ ] Bounds management (THREE.Box3)
- [ ] create_box_brush() using three-bvh-csg
- [ ] apply_to_model() with INTERSECTION operation
- [ ] fit_to_model() auto-sizing
- [ ] enter_edit_mode() - show helpers
- [ ] exit_edit_mode() - hide helpers
- [ ] Drag interaction setup
- [ ] get_bounds() / set_bounds() serialization
- [ ] Event emission (boundschanged, sectionapplied)

### Phase 4: Story Schema Extension
- [ ] Add SectionBoxBoundsSchema (min/max {x,y,z})
- [ ] Add section_box field to SlideSchema
- [ ] Add section_box_enabled boolean to SlideSchema
- [ ] Update story type exports

### Phase 5: StoryManager Integration
- [ ] goto_slide() applies section box if enabled
- [ ] enter_section_box_edit_mode() method
- [ ] exit_section_box_edit_mode() saves to slide
- [ ] Live preview during editing
- [ ] Handle section box cleanup on slide change

### Phase 6: Testing
- [ ] SectionBox bounds get/set tests
- [ ] PlaneHandle positioning tests
- [ ] fit_to_model() tests
- [ ] INTERSECTION operation tests
- [ ] Story serialization round-trip tests

### Phase 7: Examples & Documentation
- [ ] Create examples/section-box-demo.html
- [ ] Add section box API to README.md
- [ ] Document authoring workflow
- [ ] Add screenshots/GIFs

## Technical Details

### Dependencies
```json
{
  "three-bvh-csg": "^0.0.17",
  "three-mesh-bvh": "^0.6.6"
}
```

### File Structure
```
src/section/
├── index.ts               # Exports
├── plane_handle.ts        # Drag gizmo for each box plane
├── section_box.ts         # Main section box class
└── schema.ts              # Zod schemas for serialization
```

### Key Classes

**PlaneHandle:**
- Visual gizmo (cone mesh) for each box plane
- Color-coded by axis (RGB)
- Position updates based on Box3
- Simple drag along normal axis

**SectionBox:**
- Manages THREE.Box3 bounds
- Creates Brush for CSG INTERSECTION
- 6 PlaneHandles for editing
- Box3Helper for visualization
- Serializes to/from story slide JSON

### Events
```typescript
'boundschanged': { bounds: SectionBoxBounds }
'sectionapplied': { bounds: SectionBoxBounds, result: THREE.Mesh }
```

### Story JSON Example
```json
{
  "slides": [
    {
      "id": "floor-plan-section",
      "section_box_enabled": true,
      "section_box": {
        "min": { "x": -10, "y": 0, "z": -10 },
        "max": { "x": 10, "y": 5, "z": 10 }
      }
    }
  ]
}
```

## Testing Strategy

### Unit Tests
- `section_box.test.ts`: Bounds management, fit_to_model, serialization
- `plane_handle.test.ts`: Positioning, normal calculation, axis projection

### Integration Tests
- Story round-trip: save section box → load story → verify bounds
- CSG operation: verify INTERSECTION produces correct geometry
- Multi-model: section box applies to correct model

### Manual Testing
- Drag handles smoothly
- Box updates in real-time
- Section persists across slide transitions
- Edit mode enter/exit works correctly

## Performance Considerations

### Bundle Size Impact
- three-bvh-csg: ~50 kB
- three-mesh-bvh: ~80 kB
- Total addition: ~130 kB (+38% from 346 kB → 476 kB)

### Runtime Performance
- BVH acceleration: O(log n) triangle intersection
- INTERSECTION operation faster than SUBTRACTION
- Debounce live preview during drag (100ms)
- Use evaluator.consolidateGroups = true

## Future Enhancements

- [ ] Multiple section boxes per slide
- [ ] Section box presets (floor plan, elevation, detail)
- [ ] Transition animations (box morphing)
- [ ] Snap to grid for precise positioning
- [ ] Numerical input for exact values
- [ ] Export 2D section to SVG/DXF
- [ ] Section depth cueing (fade distant geometry)
- [ ] Material-specific section colors

## Success Metrics

✅ Can create section box programmatically
✅ Can drag 6 handles to adjust bounds
✅ Section box state saves to story JSON
✅ Section box restores from story JSON
✅ All tests passing
✅ Demo example works
✅ Bundle size < 500 kB
✅ Documentation complete

## Timeline Estimate

- Phase 1-2 (Core): 2-3 hours
- Phase 3-4 (Integration): 2 hours  
- Phase 5-6 (Testing): 1-2 hours
- Phase 7 (Polish): 1 hour

**Total: 6-8 hours**

## Notes

- Use existing RaycastHelper for handle click detection
- No custom raycaster needed - just vector math
- INTERSECTION cleaner than SUBTRACTION conceptually
- Leverage BufferGeometryUtils already in codebase
- Follow Glimmer event architecture (EventTarget pattern)
- Maintain snake_case naming convention
