# Section Box CSG Implementation - Critical Bug Fix

## Problem Description

### The Bug
When implementing the CSG (Constructive Solid Geometry) section box feature, ALL mesh intersections returned **0 vertices**, even though the section box bounds correctly encompassed the model geometry.

### Symptoms
- Section box bounds were calculated correctly using `setFromObject()`
- Box brush and mesh brush were both positioned correctly in world space
- CSG INTERSECTION operation returned empty geometries (0 vertices) for every mesh
- Some meshes threw errors: `TypeError: can't access property "array", aAttr is undefined`

### Root Cause
The bug was caused by **in-place geometry modification** without cloning:

```typescript
// ❌ BROKEN CODE
const mesh_brush = new Brush(mesh.geometry, mesh.material)
mesh_brush.applyMatrix4(mesh.matrixWorld)  // Modifies mesh.geometry IN PLACE!
```

The `applyMatrix4()` method **permanently modifies the geometry's vertex positions**. This meant:
1. First call: Transforms geometry to world space (works)
2. Second call: Transforms already-transformed geometry again (double transformation = wrong positions)
3. Original mesh geometry is destroyed

## The Fix

### Solution
**Always clone geometry before applying transformations:**

```typescript
// ✅ CORRECT CODE
const cloned_geometry = mesh.geometry.clone()
const mesh_brush = new Brush(cloned_geometry, mesh.material)
mesh_brush.applyMatrix4(mesh.matrixWorld)  // Only modifies the clone
mesh_brush.updateMatrixWorld()
```

### Why This Works
1. **Preserves Original**: The original `mesh.geometry` remains untouched
2. **Reusable**: Can apply section box multiple times without breaking
3. **Correct Transforms**: Each CSG operation starts with fresh, unmodified geometry
4. **No Side Effects**: Scene meshes remain visible and functional

## Implementation Details

### CSG Workflow
```
1. Create section box brush (BoxGeometry translated to center)
2. For each mesh in model:
   a. Clone mesh.geometry ← CRITICAL STEP
   b. Create Brush from cloned geometry
   c. Apply mesh.matrixWorld to transform to world space
   d. Perform CSG INTERSECTION(mesh_brush, box_brush)
   e. Add result to output group (if vertices > 0)
3. Return group with sectioned meshes
```

### Code Location
**File**: `src/section/section_box.ts`  
**Method**: `apply_to_model(model: THREE.Group | THREE.Mesh): THREE.Group`  
**Line**: ~118 (geometry cloning)

## Testing

### Unit Tests
Added comprehensive CSG tests in `src/__tests__/section_box.test.ts`:

1. **Simple cube intersection** - Verifies basic CSG works
2. **Sphere intersection** - Tests with curved geometry
3. **Empty intersection** - Mesh outside bounds returns empty group
4. **Multiple meshes** - Handles groups correctly
5. **Geometry preservation** - Verifies original geometry unchanged

### Manual Testing
Created `examples/section-box-test.html` for visual CSG verification:
- Interactive test with cube and sphere
- Visual confirmation of intersection results
- Real-time CSG operation feedback

### Test Results
```
✓ Cube intersection: 84 vertices
✓ Sphere intersection: 2568 vertices  
✓ Original geometry: unchanged (24 vertices before/after)
```

## Lessons Learned

### Three.js Geometry Mutations
**Key Principle**: Many Three.js geometry methods modify in-place:
- `geometry.applyMatrix4()` - Transforms vertices
- `geometry.translate()` - Moves vertices
- `geometry.rotateX/Y/Z()` - Rotates vertices
- `geometry.scale()` - Scales vertices

**Always clone when**:
- Passing geometry to external libraries (CSG, etc.)
- Applying transforms for temporary operations
- Needing to preserve original state

### CSG Library Quirks (three-bvh-csg)
- Brushes operate in **world space**
- `applyMatrix4()` modifies the brush's **geometry**, not its position
- Brush position remains `(0, 0, 0)` even after transformation
- Both brushes must be in the same coordinate space for intersection

### Debugging Process
1. ✓ Verified section box bounds were correct
2. ✓ Confirmed meshes were inside bounds
3. ✓ Checked brush positions (misleading - always 0,0,0)
4. ✓ Created isolated CSG test (revealed library works fine)
5. ✓ Identified geometry modification as root cause
6. ✓ Added cloning → Fixed!

## Best Practices

### When Using CSG in Three.js
```typescript
// ✅ DO: Clone geometry before CSG operations
const clone = mesh.geometry.clone()
const brush = new Brush(clone, material)

// ❌ DON'T: Use original geometry directly
const brush = new Brush(mesh.geometry, material)

// ✅ DO: Update matrix world after transforms
brush.applyMatrix4(mesh.matrixWorld)
brush.updateMatrixWorld()

// ✅ DO: Handle empty results gracefully
if (result.geometry.attributes.position.count > 0) {
  scene.add(result)
}
```

### Performance Considerations
- Cloning geometry has minimal overhead compared to CSG operations
- CSG is the expensive part (O(n²) complexity)
- Geometry cloning is O(n) where n = vertex count
- Trade-off is acceptable for correctness

## References

- **CSG Library**: [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg)
- **Three.js Docs**: [BufferGeometry.clone()](https://threejs.org/docs/#api/en/core/BufferGeometry.clone)
- **Related**: `SECTION_BOX_IMPLEMENTATION.md` - Original feature design

## Timeline

- **2024-12-01**: Initial implementation with geometry modification bug
- **2024-12-01**: Bug discovered - all intersections return 0 vertices
- **2024-12-01**: Isolated test confirms CSG library works
- **2024-12-01**: Root cause identified - missing geometry clone
- **2024-12-01**: Fix implemented and tested ✅

---

**Status**: ✅ RESOLVED  
**Impact**: CRITICAL - Feature was completely non-functional  
**Fix Complexity**: Simple (1 line) - Add `geometry.clone()`  
**Prevention**: Added unit tests to catch regressions
