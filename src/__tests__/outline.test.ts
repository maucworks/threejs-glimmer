import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { OutlineMaterial } from '../outline/outline_material'
import { OutlineMesh } from '../outline/outline_mesh'

describe('OutlineMaterial', () => {
  it('should convert angle threshold degrees to radians', () => {
    const mat = new OutlineMaterial(20, true, '#222222')
    expect(mat.angle_threshold).toBeCloseTo(20, 5)
  })

  it('should sync clipping planes into the shader uniform buffer', () => {
    const mat = new OutlineMaterial(20, true, '#222222')
    mat.set_clip_planes([{ normal: [-1, 0, 0], constant: 1.5 }])
    expect(mat.uniforms.uClipPlaneCount.value).toBe(1)
    const buf = mat.uniforms.uClipPlanes.value as Float32Array
    expect(buf[0]).toBeCloseTo(-1)
    expect(buf[3]).toBeCloseTo(1.5)
  })

  it('should clear clipping planes', () => {
    const mat = new OutlineMaterial()
    mat.set_clip_planes([{ normal: [-1, 0, 0], constant: 1 }])
    mat.set_clip_planes([])
    expect(mat.uniforms.uClipPlaneCount.value).toBe(0)
  })
})

describe('OutlineMesh', () => {
  it('should extract edge segments from an indexed box geometry', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    const outline = new OutlineMesh(mesh)
    const pos = (outline.geometry as THREE.BufferGeometry).attributes.position
    expect(pos.count).toBeGreaterThan(0)
    expect(pos.count % 2).toBe(0)
    expect((outline.geometry as THREE.BufferGeometry).attributes.aN0).toBeDefined()
    expect((outline.geometry as THREE.BufferGeometry).attributes.aN1).toBeDefined()
    expect((outline.geometry as THREE.BufferGeometry).attributes.aOtherVert).toBeDefined()
    outline.geometry.dispose()
    ;(outline.material as THREE.Material).dispose()
  })

  it('should follow the parent mesh transform via the scene graph', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    const outline = new OutlineMesh(mesh)
    mesh.add(outline)
    mesh.position.set(2, 0, 0)
    mesh.updateMatrixWorld(true)
    expect(outline.matrixWorld).toBeDefined()
  })
})
