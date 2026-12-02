import * as THREE from 'three'
import * as SunCalc from 'suncalc'

export interface SolarPosition {
  /** Solar altitude above the horizon, in degrees (-90..90). */
  altitude_deg: number
  /** Solar azimuth clockwise from north, in degrees (0..360). */
  azimuth_deg: number
  /** Unit vector pointing from the scene toward the sun (three.js y-up). */
  direction: THREE.Vector3
}

const DEG = Math.PI / 180

/**
 * True solar position via SunCalc (authoritative astronomy, degrees,
 * north-based azimuth) converted to a three.js direction vector.
 *
 * @param latitude_deg - Observer latitude in degrees (-90..90, north positive).
 * @param longitude_deg - Observer longitude in degrees (-180..180, east positive).
 * @param date - Instant in time (interpreted as UTC).
 */
export function solar_position(latitude_deg: number, longitude_deg: number, date: Date): SolarPosition {
  const pos = SunCalc.getPosition(date, latitude_deg, longitude_deg)
  const altitude_deg = pos.altitude
  const azimuth_deg = ((pos.azimuth % 360) + 360) % 360

  const alt_rad = altitude_deg * DEG
  const az_rad = azimuth_deg * DEG
  const direction = new THREE.Vector3(
    Math.cos(alt_rad) * Math.sin(az_rad),
    Math.sin(alt_rad),
    -Math.cos(alt_rad) * Math.cos(az_rad)
  )

  return { altitude_deg, azimuth_deg, direction }
}

export interface SolarLight {
  intensity: number
  color: THREE.Color
}

const NIGHT_CUTOFF_DEG = -6 // end of civil twilight: fully dark below this

/**
 * Derive light intensity and color from the solar altitude.
 *
 * The configured values act as the midday reference: toward sunrise and
 * sunset the light dims and warms, and below the night cutoff it is off.
 */
export function solar_light(
  altitude_deg: number,
  base_intensity: number,
  base_color: THREE.ColorRepresentation
): SolarLight {
  const base = new THREE.Color(base_color)
  if (altitude_deg <= NIGHT_CUTOFF_DEG) {
    return { intensity: 0, color: new THREE.Color(0x000000) }
  }
  const elevation = Math.max(0, altitude_deg)
  const k = Math.sin(Math.min(elevation, 90) * DEG) // 0 at horizon, 1 overhead
  const intensity = base_intensity * (0.12 + 0.88 * k)
  const warmth = 1 - Math.min(elevation / 30, 1) // 1 at horizon, 0 high up
  const warm = new THREE.Color(0xff8c42)
  const color = warm.lerp(base, 1 - warmth * 0.85)
  return { intensity, color }
}
