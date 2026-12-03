import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { apply_shadow_flags, is_edge_overlay } from '../model/model'

function make_mesh(name = ''): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.castShadow = false
  mesh.receiveShadow = false
  return mesh
}

describe('is_edge_overlay', () => {
  it('should return false for plain meshes', () => {
    expect(is_edge_overlay(make_mesh('body'))).toBe(false)
  })

  it('should detect directly flagged edge objects', () => {
    const lines = make_mesh('edges')
    lines.userData.is_threshold_edge = true
    expect(is_edge_overlay(lines)).toBe(true)
  })

  it('should detect objects nested inside a flagged edge group', () => {
    const group = new THREE.Group()
    group.userData.is_conditional_edge = true
    const child = make_mesh('thick-lines')
    group.add(child)
    expect(is_edge_overlay(child)).toBe(true)
    expect(is_edge_overlay(group)).toBe(true)
  })
})

describe('apply_shadow_flags', () => {
  it('should enable shadows on plain meshes only', () => {
    const root = new THREE.Group()
    const body = make_mesh('body')
    const edge_group = new THREE.Group()
    edge_group.userData.is_conditional_edge = true
    const edge_lines = make_mesh('thick')
    edge_group.add(edge_lines)
    const thin = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial())
    root.add(body, edge_group, thin)

    apply_shadow_flags(root)

    expect(body.castShadow).toBe(true)
    expect(body.receiveShadow).toBe(true)
    expect(edge_lines.castShadow).toBe(false)
    expect(edge_lines.receiveShadow).toBe(false)
    expect(thin.castShadow).toBe(false)
  })

  it('should leave already-flagged meshes alone when flagged as edges', () => {
    const root = new THREE.Group()
    const flagged = make_mesh('overlay')
    flagged.userData.is_threshold_edge = true
    flagged.castShadow = true // simulate a previous bad state
    root.add(flagged)

    apply_shadow_flags(root)

    // apply only ever enables; it must not enable flagged overlays
    expect(flagged.castShadow).toBe(true) // untouched (was already true)
    flagged.castShadow = false
    apply_shadow_flags(root)
    expect(flagged.castShadow).toBe(false) // stays off
  })
})
