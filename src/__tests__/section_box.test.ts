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
        max: { x: 5, y: 5, z: 5 },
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
        max: { x: 10, y: 10, z: 10 },
      }

      section_box.set_bounds(new_bounds)
      const bounds = section_box.get_bounds()

      expect(bounds.min.x).toBe(-10)
      expect(bounds.max.x).toBe(10)
    })

    it('should return Box3 from get_box3()', () => {
      const initial_bounds = {
        min: { x: -1, y: -2, z: -3 },
        max: { x: 4, y: 5, z: 6 },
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
        max: { x: 1, y: 1, z: 1 },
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
        max: { x: 6, y: 7, z: 8 },
      }

      section_box.set_bounds(original_bounds)
      const serialized = section_box.get_bounds()

      // Create new section box from serialized data
      const new_box = new SectionBox(serialized)
      const deserialized = new_box.get_bounds()

      expect(deserialized).toEqual(original_bounds)
    })
  })

  describe('clipping planes', () => {
    it('should derive 6 inward planes from bounds without a renderer', () => {
      section_box.set_bounds({
        min: { x: -1, y: 0, z: -1 },
        max: { x: 1, y: 1.5, z: 1 },
      })

      const planes = section_box.get_planes()
      expect(planes).toHaveLength(6)

      // +x face keeps x <= max.x: plane normal (-1,0,0), constant max.x
      expect(planes[0]!.normal.x).toBeCloseTo(-1)
      expect(planes[0]!.constant).toBeCloseTo(1)

      // -x face keeps x >= min.x
      expect(planes[1]!.normal.x).toBeCloseTo(1)
      expect(planes[1]!.constant).toBeCloseTo(1)

      // interior point survives all planes, exterior point fails at least one
      const inside = new THREE.Vector3(0, 0.5, 0)
      const outside = new THREE.Vector3(5, 0.5, 0)
      for (const p of planes) expect(p.distanceToPoint(inside)).toBeGreaterThanOrEqual(-1e-6)
      expect(planes.some((p) => p.distanceToPoint(outside) < 0)).toBe(true)
    })

    it('should return no planes for empty bounds', () => {
      expect(section_box.get_planes()).toHaveLength(0)
    })
  })

  describe('section caps', () => {
    it('should compute a cap for a box cut by a plane', async () => {
      const { compute_section_cap } = await import('../section/section_cap')
      const group = new THREE.Group()
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial())
      mesh.updateMatrixWorld()
      group.add(mesh)
      group.updateMatrixWorld(true)

      const cap = compute_section_cap(group, new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0))
      expect(cap).not.toBeNull()
      let vertex_count = 0
      cap!.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          vertex_count += ((c as THREE.Mesh).geometry as THREE.BufferGeometry).attributes.position.count
        }
      })
      expect(vertex_count).toBeGreaterThan(0)
    })

    it('should return null when the plane misses the model', async () => {
      const { compute_section_cap } = await import('../section/section_cap')
      const group = new THREE.Group()
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
      mesh.position.set(100, 100, 100)
      mesh.updateMatrixWorld()
      group.add(mesh)
      group.updateMatrixWorld(true)

      const cap = compute_section_cap(group, new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0))
      expect(cap).toBeNull()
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
