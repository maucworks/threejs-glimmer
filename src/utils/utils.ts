import * as THREE from 'three'

export function get_max_dim(fit_object: THREE.Object3D) {
  const bb = new THREE.Box3().setFromObject(fit_object)
  const size = bb.getSize(new THREE.Vector3())
  const max_dim = Math.max(10, Math.max(size.x, size.y, size.z))
  return max_dim
}
