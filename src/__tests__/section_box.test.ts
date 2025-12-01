import { describe, it, expect, beforeEach } from 'vitest'
import { SectionBox } from '../section/section_box'
import * as THREE from 'three'

describe('SectionBox', () => {
  let section_box: SectionBox

  beforeEach(() => {
    section_box = new SectionBox()
  })

  describe('bounds management', () => {
    it('should initialize with empty bounds when no initial bounds provided', () => {
      const bounds = section_box.get_bounds()
      expect(bounds).toBeDefined()
      expect(bounds.min).toBeDefined()
      expect(bounds.max).toBeDefined()
    })

    it('should initialize with provided bounds', () => {
      const initial_bounds = {
        min: { x: -5, y: -5, z: -5 },
        max: { x: 5, y: 5, z: 5 }
      }

      const box = new SectionBox(initial_bounds)
      const bounds = box.get_bounds()

      expect(bounds.min.x).toBe(-5)
      expect(bounds.min.y).toBe(-5)
      expect(bounds.min.z).toBe(-5)
      expect(bounds.max.x).toBe(5)
      expect(bounds.max.y).toBe(5)
      expect(bounds.max.z).toBe(5)
    })

    it('should set bounds correctly', () => {
      const new_bounds = {
        min: { x: -10, y: -10, z: -10 },
        max: { x: 10, y: 10, z: 10 }
      }

      section_box.set_bounds(new_bounds)
      const bounds = section_box.get_bounds()

      expect(bounds.min.x).toBe(-10)
      expect(bounds.max.x).toBe(10)
    })

    it('should return Box3 from get_box3()', () => {
      const initial_bounds = {
        min: { x: -1, y: -2, z: -3 },
        max: { x: 4, y: 5, z: 6 }
      }

      const box = new SectionBox(initial_bounds)
      const box3 = box.get_box3()

      expect(box3).toBeInstanceOf(THREE.Box3)
      expect(box3.min.x).toBe(-1)
      expect(box3.min.y).toBe(-2)
      expect(box3.min.z).toBe(-3)
      expect(box3.max.x).toBe(4)
      expect(box3.max.y).toBe(5)
      expect(box3.max.z).toBe(6)
    })

    it('should fit to model bounds', () => {
      // Create a simple test mesh
      const geometry = new THREE.BoxGeometry(10, 20, 30)
      const material = new THREE.MeshBasicMaterial()
      const mesh = new THREE.Mesh(geometry, material)

      // Box geometry is centered at origin, so bounds should be ±half size
      section_box.fit_to_model(mesh)
      const bounds = section_box.get_bounds()

      // BoxGeometry(10, 20, 30) has bounds from (-5,-10,-15) to (5,10,15)
      expect(bounds.min.x).toBeCloseTo(-5, 1)
      expect(bounds.min.y).toBeCloseTo(-10, 1)
      expect(bounds.min.z).toBeCloseTo(-15, 1)
      expect(bounds.max.x).toBeCloseTo(5, 1)
      expect(bounds.max.y).toBeCloseTo(10, 1)
      expect(bounds.max.z).toBeCloseTo(15, 1)
    })
  })

  describe('events', () => {
    it('should emit boundschanged event when set_bounds() is called', () => {
      let event_fired = false
      
      section_box.addEventListener('boundschanged', (event: Event) => {
        const custom_event = event as CustomEvent
        expect(custom_event.detail.bounds).toBeDefined()
        event_fired = true
      })

      section_box.set_bounds({
        min: { x: 0, y: 0, z: 0 },
        max: { x: 1, y: 1, z: 1 }
      })

      expect(event_fired).toBe(true)
    })

    it('should emit boundschanged event when fit_to_model() is called', () => {
      const geometry = new THREE.BoxGeometry(5, 5, 5)
      const material = new THREE.MeshBasicMaterial()
      const mesh = new THREE.Mesh(geometry, material)

      let event_fired = false

      section_box.addEventListener('boundschanged', () => {
        event_fired = true
      })

      section_box.fit_to_model(mesh)

      expect(event_fired).toBe(true)
    })
  })

  describe('serialization', () => {
    it('should serialize and deserialize bounds correctly', () => {
      const original_bounds = {
        min: { x: -3, y: -4, z: -5 },
        max: { x: 6, y: 7, z: 8 }
      }

      section_box.set_bounds(original_bounds)
      const serialized = section_box.get_bounds()

      // Create new section box from serialized data
      const new_box = new SectionBox(serialized)
      const deserialized = new_box.get_bounds()

      expect(deserialized).toEqual(original_bounds)
    })
  })

  describe('CSG operations', () => {
    it('should perform CSG intersection with a simple cube', () => {
      // Create a cube at position (0, 1, 0)
      const geometry = new THREE.BoxGeometry(2, 2, 2)
      const material = new THREE.MeshBasicMaterial()
      const cube = new THREE.Mesh(geometry, material)
      cube.position.set(0, 1, 0)
      cube.updateMatrixWorld()

      // Set section box bounds to cut the cube in half
      section_box.set_bounds({
        min: { x: -1, y: 0, z: -1 },
        max: { x: 1, y: 1.5, z: 1 }
      })

      // Apply section box
      const result = section_box.apply_to_model(cube)

      // Should have vertices in the result
      expect(result).toBeDefined()
      expect(result.children.length).toBeGreaterThan(0)
      
      const first_mesh = result.children[0] as THREE.Mesh
      expect(first_mesh.geometry.attributes.position.count).toBeGreaterThan(0)
    })

    it('should perform CSG intersection with a sphere', () => {
      // Create a sphere at position (0, 1, 0)
      const geometry = new THREE.SphereGeometry(1.5, 32, 32)
      const material = new THREE.MeshBasicMaterial()
      const sphere = new THREE.Mesh(geometry, material)
      sphere.position.set(0, 1, 0)
      sphere.updateMatrixWorld()

      // Set section box bounds
      section_box.set_bounds({
        min: { x: -1, y: 0, z: -1 },
        max: { x: 1, y: 1.5, z: 1 }
      })

      // Apply section box
      const result = section_box.apply_to_model(sphere)

      // Should have vertices in the result
      expect(result).toBeDefined()
      expect(result.children.length).toBeGreaterThan(0)
      
      const first_mesh = result.children[0] as THREE.Mesh
      expect(first_mesh.geometry.attributes.position.count).toBeGreaterThan(0)
    })

    it('should return empty group when mesh is outside section box', () => {
      // Create a cube far away from section box
      const geometry = new THREE.BoxGeometry(1, 1, 1)
      const material = new THREE.MeshBasicMaterial()
      const cube = new THREE.Mesh(geometry, material)
      cube.position.set(100, 100, 100)
      cube.updateMatrixWorld()

      // Set section box at origin
      section_box.set_bounds({
        min: { x: -1, y: -1, z: -1 },
        max: { x: 1, y: 1, z: 1 }
      })

      // Apply section box
      const result = section_box.apply_to_model(cube)

      // Should return empty group (no intersection)
      expect(result).toBeDefined()
      expect(result.children.length).toBe(0)
    })

    it('should handle multiple meshes in a group', () => {
      const group = new THREE.Group()

      // Add two cubes at different positions
      const cube1 = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial()
      )
      cube1.position.set(0, 0.5, 0)
      
      const cube2 = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial()
      )
      cube2.position.set(2, 0.5, 0)

      group.add(cube1, cube2)
      group.updateMatrixWorld(true)

      // Section box that contains both cubes
      section_box.set_bounds({
        min: { x: -1, y: 0, z: -1 },
        max: { x: 3, y: 1, z: 1 }
      })

      const result = section_box.apply_to_model(group)

      // Should have 2 meshes in result (one for each cube)
      expect(result.children.length).toBe(2)
    })

    it('should not modify original geometry', () => {
      const geometry = new THREE.BoxGeometry(2, 2, 2)
      const original_vertex_count = geometry.attributes.position.count
      
      const material = new THREE.MeshBasicMaterial()
      const cube = new THREE.Mesh(geometry, material)
      cube.position.set(0, 1, 0)
      cube.updateMatrixWorld()

      section_box.set_bounds({
        min: { x: -1, y: 0, z: -1 },
        max: { x: 1, y: 1.5, z: 1 }
      })

      // Apply section box
      section_box.apply_to_model(cube)

      // Original geometry should be unchanged
      expect(geometry.attributes.position.count).toBe(original_vertex_count)
    })
  })

  describe('cleanup', () => {
    it('should dispose without errors', () => {
      expect(() => {
        section_box.dispose()
      }).not.toThrow()
    })
  })
})
