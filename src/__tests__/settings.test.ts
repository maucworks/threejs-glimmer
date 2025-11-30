import { describe, it, expect, beforeEach } from 'vitest'
import { Settings } from '../settings/settings'
import { SettingsType } from '../settings/schema'

describe('Settings', () => {
  let settings: Settings

  beforeEach(() => {
    // Reset singleton instance between tests
    Settings.reset()
  })

  it('should initialize with default values when empty partial provided', () => {
    settings = Settings.use({})
    
    const environment = settings.get('environment')
    expect(environment).toBeDefined()
    expect(environment.type).toBe('none')
    expect(environment.transparent).toBe(false)
    
    const models = settings.get('models')
    expect(models).toEqual([])
  })

  it('should merge user settings with defaults', () => {
    const initial_settings: Partial<SettingsType> = {
      environment: {
        type: 'hdr',
        transparent: false,
        url: '/test.hdr',
        sun: {
          intensity: 2.5,
          color: 0xff0000,
          position: [10, 20, 30],
          shadow: true
        }
      }
    }

    settings = Settings.use(initial_settings)
    
    const environment = settings.get('environment')
    expect(environment.type).toBe('hdr')
    expect(environment.url).toBe('/test.hdr')
    expect(environment.sun!.intensity).toBe(2.5)
    expect(environment.sun!.color).toBe(0xff0000)
  })

  it('should preserve nested environment defaults when partially overridden', () => {
    const initial_settings: Partial<SettingsType> = {
      environment: {
        type: 'sky',
        transparent: false
        // sun not provided - should use defaults
      }
    }

    settings = Settings.use(initial_settings)
    
    const environment = settings.get('environment')
    expect(environment.type).toBe('sky')
    expect(environment.transparent).toBe(false) // default value
  })

  it('should update existing settings', () => {
    settings = Settings.use({ environment: { type: 'none', transparent: false } })
    
    settings.update({ 
      environment: { 
        type: 'hdr',
        transparent: false,
        sun: {
          intensity: 3,
          color: 0x00ff00,
          position: [1, 2, 3],
          shadow: false
        }
      } 
    })
    
    const environment = settings.get('environment')
    expect(environment.type).toBe('hdr')
    expect(environment.sun!.intensity).toBe(3)
  })

  it('should export and import settings as JSON', () => {
    const initial_settings: Partial<SettingsType> = {
      environment: { type: 'sky', transparent: false }
    }
    
    settings = Settings.use(initial_settings)
    const exported_json = settings.export()
    
    // Create new instance and import
    Settings.reset()
    const new_settings = Settings.use({})
    new_settings.import(exported_json)
    
    expect(new_settings.get('environment').type).toBe('sky')
  })

  it('should emit update event when settings change', () => {
    settings = Settings.use({})
    
    let event_fired = false
    let event_detail: any = null
    
    settings.addEventListener('update', (event) => {
      event_fired = true
      event_detail = (event as CustomEvent).detail
    })
    
    settings.update({ environment: { type: 'hdr', transparent: false } })
    
    expect(event_fired).toBe(true)
    expect(event_detail.environment.type).toBe('hdr')
  })

  // Additional edge case tests
  it('should handle complex model settings', () => {
    const complex_settings: Partial<SettingsType> = {
      models: [
        {
          url: 'complex-model.glb',
          shadow: false,
          color: 0x123456,
          conditional_edges: {
            color: 0xaabbcc,
            line_width: 2.5,
            threshold_angle: 45
          },
          threshold_edges: {
            threshold_angle: 30,
            color: 0x654321,
            line_width: 1.5
          },
          frame_object: {
            fit_offset: 2.0,
            height_offset: 1.0
          }
        }
      ]
    }

    settings = Settings.use(complex_settings)
    const models = settings.get('models')
    
    expect(models).toHaveLength(1)
    expect(models[0].url).toBe('complex-model.glb')
    expect(models[0].conditional_edges?.threshold_angle).toBe(45)
  })

  it('should handle multiple event listeners', () => {
    settings = Settings.use({})
    
    let listener1_fired = false
    let listener2_fired = false
    
    settings.addEventListener('update', () => { listener1_fired = true })
    settings.addEventListener('update', () => { listener2_fired = true })
    
    settings.update({ environment: { type: 'room', transparent: false } })
    
    expect(listener1_fired).toBe(true)
    expect(listener2_fired).toBe(true)
  })

  it('should validate input and reject invalid values', () => {
    const invalid_settings = {
      environment: {
        type: 'hdr',
        transparent: false,
        url: null as any, // Invalid - should be string
        sun: undefined as any
      }
    }
    
    expect(() => {
      settings = Settings.use(invalid_settings)
    }).toThrow()
  })

  it('should handle invalid JSON import gracefully', () => {
    settings = Settings.use({})
    
    expect(() => {
      settings.import('invalid json string')
    }).not.toThrow() // Import catches errors internally
  })

  it('should handle singleton pattern correctly', () => {
    const instance1 = Settings.use({})
    const instance2 = Settings.use({ environment: { type: 'hdr', transparent: false } })
    
    // Should return the same instance (singleton)
    expect(instance1).toBe(instance2)
    expect(instance1.get('environment').type).toBe('hdr') // Latest settings are used
  })

  it('should reset singleton instance', () => {
    const instance1 = Settings.use({ environment: { type: 'sky', transparent: false } })
    expect(instance1.get('environment').type).toBe('sky')
    
    // Reset
    Settings.reset()
    
    // New instance should have defaults
    const instance2 = Settings.use({})
    expect(instance2).not.toBe(instance1)
    expect(instance2.get('environment').type).toBe('none') // default
  })
})
