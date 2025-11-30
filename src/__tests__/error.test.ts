import { describe, it, expect } from 'vitest'
import { GlimmerError, ERROR_CODES } from '../utils/error'

describe('GlimmerError', () => {
  it('should create error with all properties', () => {
    const error = new GlimmerError(
      'Test error message',
      'TestComponent',
      ERROR_CODES.HDR_LOAD_FAILED,
      { url: 'test.hdr' }
    )

    expect(error.name).toBe('GlimmerError')
    expect(error.message).toBe('Test error message')
    expect(error.component).toBe('TestComponent')
    expect(error.code).toBe(ERROR_CODES.HDR_LOAD_FAILED)
    expect(error.details).toEqual({ url: 'test.hdr' })
    expect(error instanceof Error).toBe(true)
    expect(error instanceof GlimmerError).toBe(true)
  })

  it('should create error without details', () => {
    const error = new GlimmerError(
      'Simple error',
      'TestComponent',
      ERROR_CODES.MODEL_NOT_FOUND
    )

    expect(error.message).toBe('Simple error')
    expect(error.details).toBeUndefined()
  })

  it('should serialize to JSON', () => {
    const error = new GlimmerError(
      'Test error',
      'TestComponent',
      ERROR_CODES.INVALID_STORY_JSON,
      { raw: 'invalid json' }
    )

    const json = error.toJSON()

    expect(json).toHaveProperty('name', 'GlimmerError')
    expect(json).toHaveProperty('message', 'Test error')
    expect(json).toHaveProperty('component', 'TestComponent')
    expect(json).toHaveProperty('code', ERROR_CODES.INVALID_STORY_JSON)
    expect(json).toHaveProperty('details', { raw: 'invalid json' })
    expect(json).toHaveProperty('stack')
  })

  it('should format toString correctly', () => {
    const error = new GlimmerError(
      'Test error',
      'Environment',
      ERROR_CODES.HDR_COMPILE_FAILED
    )

    const str = error.toString()

    expect(str).toBe('GlimmerError [Environment:HDR_COMPILE_FAILED]: Test error')
  })

  it('should be catchable as Error', () => {
    const throwError = () => {
      throw new GlimmerError(
        'Thrown error',
        'TestComponent',
        ERROR_CODES.RENDERER_INIT_FAILED
      )
    }

    expect(throwError).toThrow(Error)
    expect(throwError).toThrow(GlimmerError)
    expect(throwError).toThrow('Thrown error')
  })

  it('should have stack trace', () => {
    const error = new GlimmerError(
      'Test error',
      'TestComponent',
      ERROR_CODES.VALIDATION_FAILED
    )

    expect(error.stack).toBeDefined()
    expect(error.stack).toContain('GlimmerError')
  })
})

describe('ERROR_CODES', () => {
  it('should have all expected error codes', () => {
    expect(ERROR_CODES.HDR_LOAD_FAILED).toBe('HDR_LOAD_FAILED')
    expect(ERROR_CODES.HDR_COMPILE_FAILED).toBe('HDR_COMPILE_FAILED')
    expect(ERROR_CODES.PMREM_INIT_FAILED).toBe('PMREM_INIT_FAILED')
    expect(ERROR_CODES.MODEL_LOAD_FAILED).toBe('MODEL_LOAD_FAILED')
    expect(ERROR_CODES.MODEL_NOT_FOUND).toBe('MODEL_NOT_FOUND')
    expect(ERROR_CODES.INVALID_MODEL_FORMAT).toBe('INVALID_MODEL_FORMAT')
    expect(ERROR_CODES.WEBGL_NOT_SUPPORTED).toBe('WEBGL_NOT_SUPPORTED')
    expect(ERROR_CODES.RENDERER_INIT_FAILED).toBe('RENDERER_INIT_FAILED')
    expect(ERROR_CODES.INVALID_STORY_JSON).toBe('INVALID_STORY_JSON')
    expect(ERROR_CODES.INVALID_SLIDE_INDEX).toBe('INVALID_SLIDE_INDEX')
    expect(ERROR_CODES.INVALID_SETTINGS).toBe('INVALID_SETTINGS')
    expect(ERROR_CODES.VALIDATION_FAILED).toBe('VALIDATION_FAILED')
  })
})
