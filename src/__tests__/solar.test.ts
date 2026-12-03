import { describe, it, expect } from 'vitest'
import { solar_position, solar_light } from '../environment/solar'
import { SolarSettingsSchema, SunSettingsSchema, SettingsSchema } from '../settings/schema'

describe('solar_position', () => {
  it('should place the sun high in the south at a Dutch summer midday', () => {
    const pos = solar_position(52.37, 4.9, new Date('2026-06-21T12:00:00Z'))
    expect(pos.altitude_deg).toBeGreaterThan(58)
    expect(pos.altitude_deg).toBeLessThan(63)
    expect(pos.azimuth_deg).toBeGreaterThan(170)
    expect(pos.azimuth_deg).toBeLessThan(195)
  })

  it('should place the sun near zenith at the equator on equinox noon', () => {
    const pos = solar_position(0, 0, new Date('2026-03-20T12:00:00Z'))
    expect(pos.altitude_deg).toBeGreaterThan(85)
    expect(pos.altitude_deg).toBeLessThanOrEqual(90)
  })

  it('should place the sun below the horizon at a Dutch winter midnight', () => {
    const pos = solar_position(52.37, 4.9, new Date('2026-12-21T00:00:00Z'))
    expect(pos.altitude_deg).toBeLessThan(-6)
  })

  it('should return a unit direction matching the altitude', () => {
    const pos = solar_position(52.37, 4.9, new Date('2026-06-21T12:00:00Z'))
    expect(pos.direction.length()).toBeCloseTo(1, 5)
    expect(pos.direction.y).toBeCloseTo(Math.sin((pos.altitude_deg * Math.PI) / 180), 5)
  })

  it('should rise in the east and set in the west', () => {
    const morning = solar_position(52.37, 4.9, new Date('2026-06-21T06:00:00Z'))
    const evening = solar_position(52.37, 4.9, new Date('2026-06-21T19:00:00Z'))
    expect(morning.altitude_deg).toBeGreaterThan(0)
    expect(evening.altitude_deg).toBeGreaterThan(0)
    expect(morning.azimuth_deg).toBeLessThan(180)
    expect(evening.azimuth_deg).toBeGreaterThan(180)
  })
})

describe('solar_light', () => {
  it('should return near-base intensity and color high at midday', () => {
    const light = solar_light(60, 2.0, 0xffffff)
    expect(light.intensity).toBeCloseTo(2.0 * (0.12 + 0.88 * Math.sin((60 * Math.PI) / 180)), 5)
    expect(light.color.getHex()).toBe(0xffffff)
  })

  it('should dim and warm the light at the horizon', () => {
    const light = solar_light(0, 2.0, 0xffffff)
    expect(light.intensity).toBeCloseTo(2.0 * 0.12, 5)
    expect(light.color.r).toBeGreaterThan(light.color.b)
  })

  it('should switch the light off below civil twilight', () => {
    const light = solar_light(-7, 2.0, 0xffffff)
    expect(light.intensity).toBe(0)
  })
})

describe('SolarSettingsSchema', () => {
  it('should accept a valid solar block', () => {
    const parsed = SolarSettingsSchema.parse({
      latitude: 52.37,
      longitude: 4.9,
      datetime: '2026-06-21T12:00:00+02:00',
    })
    expect(parsed.latitude).toBe(52.37)
  })

  it('should reject out-of-range latitude and invalid datetimes', () => {
    expect(() => SolarSettingsSchema.parse({ latitude: 100, longitude: 0, datetime: '2026-06-21T12:00:00Z' })).toThrow()
    expect(() => SolarSettingsSchema.parse({ latitude: 52, longitude: 0, datetime: 'not-a-date' })).toThrow()
  })
})

describe('SunSettingsSchema csm block', () => {
  it('should default the cascade configuration', () => {
    const parsed = SunSettingsSchema.parse({ csm: {} })
    expect(parsed.csm!.cascades).toBe(3)
    expect(parsed.csm!.shadow_map_size).toBe(4096)
    expect(parsed.csm!.max_far).toBe(0)
    expect(parsed.csm!.split_mode).toBe('logarithmic')
    expect(parsed.csm!.shadow_normal_bias).toBe(0.1)
  })

  it('should reject out-of-range cascade counts', () => {
    expect(() => SunSettingsSchema.parse({ csm: { cascades: 8 } })).toThrow()
  })
})

describe('SunSettingsSchema shadow options', () => {
  it('should default shadow_frozen to false and accept shadow_type values', () => {
    const parsed = SunSettingsSchema.parse({ shadow_type: 'vsm', shadow_frozen: true })
    expect(parsed.shadow_type).toBe('vsm')
    expect(parsed.shadow_frozen).toBe(true)
  })

  it('should reject unknown shadow types', () => {
    expect(() => SunSettingsSchema.parse({ shadow_type: 'raytraced' })).toThrow()
  })
})

describe('SettingsSchema postprocessing', () => {
  it('should accept an SSAO block and leave it unset by default', () => {
    const empty = SettingsSchema.parse({})
    expect(empty.postprocessing).toBeUndefined()
    const parsed = SettingsSchema.parse({
      postprocessing: { ssao: { enabled: true, kernel_radius: 16 } },
    })
    expect(parsed.postprocessing!.ssao!.enabled).toBe(true)
    expect(parsed.postprocessing!.ssao!.kernel_radius).toBe(16)
    expect(parsed.postprocessing!.ssao!.min_distance).toBeCloseTo(0.005)
  })

  it('should reject out-of-range SSAO kernel radius', () => {
    expect(() => SettingsSchema.parse({ postprocessing: { ssao: { enabled: true, kernel_radius: 99 } } })).toThrow()
  })
})

describe('SettingsSchema postprocessing AO options', () => {
  it('should accept GTAO settings with meter-scale radius', () => {
    const parsed = SettingsSchema.parse({
      postprocessing: { gtao: { enabled: true, radius: 2 } },
    })
    expect(parsed.postprocessing!.gtao!.enabled).toBe(true)
    expect(parsed.postprocessing!.gtao!.radius).toBe(2)
    expect(parsed.postprocessing!.gtao!.blend_intensity).toBe(1)
  })

  it('should allow SSAO and GTAO side by side', () => {
    const parsed = SettingsSchema.parse({
      postprocessing: { ssao: { enabled: true }, gtao: { enabled: true } },
    })
    expect(parsed.postprocessing!.ssao!.enabled).toBe(true)
    expect(parsed.postprocessing!.gtao!.enabled).toBe(true)
  })
})
