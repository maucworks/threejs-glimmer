import { describe, it, expect } from 'vitest'
import { get_max_dim } from '../utils/utils'
import * as THREE from 'three'

describe('get_max_dim', () => {
  it('should return maximum dimension of object bounding box', () => {
    const geometry = new THREE.BoxGeometry(5, 10, 3)
    const mesh = new THREE.Mesh(geometry)
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(10) // height is largest dimension
  })

  it('should enforce minimum value of 10', () => {
    const geometry = new THREE.BoxGeometry(1, 2, 3)
    const mesh = new THREE.Mesh(geometry)
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(10) // clamped to minimum
  })

  it('should work with empty object', () => {
    const empty_object = new THREE.Object3D()
    
    const max_dim = get_max_dim(empty_object)
    expect(max_dim).toBe(10) // minimum value returned
  })

  it('should work with positioned objects', () => {
    const geometry = new THREE.BoxGeometry(20, 5, 5)
    const mesh = new THREE.Mesh(geometry)
    mesh.position.set(100, 200, 300) // position shouldn't affect size calculation
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(20) // width is largest
  })

  it('should work with scaled objects', () => {
    const geometry = new THREE.BoxGeometry(2, 4, 6)
    const mesh = new THREE.Mesh(geometry)
    mesh.scale.set(3, 2, 1) // scale affects bounding box
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(10) // 4 * 2 = 8, but minimum is enforced (10)
  })

  it('should work with scaled objects exceeding minimum', () => {
    const geometry = new THREE.BoxGeometry(2, 4, 6)
    const mesh = new THREE.Mesh(geometry)
    mesh.scale.set(5, 3, 2) // results in dimensions 10, 12, 12
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(12) // 4 * 3 = 12 or 6 * 2 = 12 (both larger than minimum)
  })
})
  // Additional edge case tests
  it('should handle extremely large objects', () => {
    const geometry = new THREE.BoxGeometry(1000000, 2000000, 500000)
    const mesh = new THREE.Mesh(geometry)
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(2000000) // should handle large numbers correctly
  })

  it('should handle very small objects that get clamped', () => {
    const geometry = new THREE.BoxGeometry(0.001, 0.002, 0.003)
    const mesh = new THREE.Mesh(geometry)
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(10) // should be clamped to minimum
  })

  it('should handle objects with negative scaling', () => {
    const geometry = new THREE.BoxGeometry(5, 10, 8)
    const mesh = new THREE.Mesh(geometry)
    mesh.scale.set(-2, -1, 3) // negative scales should be handled as absolute values
    
    const max_dim = get_max_dim(mesh)
    expect(max_dim).toBe(24) // abs(8 * 3) = 24 is largest
  })

  it('should handle complex nested groups', () => {
    const group = new THREE.Group()
    
    const mesh1 = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5))
    mesh1.position.set(0, 0, 0)
    
    const mesh2 = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3))
    mesh2.position.set(10, 10, 10)
    
    group.add(mesh1)
    group.add(mesh2)
    
    const max_dim = get_max_dim(group)
    expect(max_dim).toBeGreaterThan(10) // Combined bounding box should be larger
  })
