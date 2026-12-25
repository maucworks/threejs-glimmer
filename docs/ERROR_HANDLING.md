# Glimmer Error Handling Guide

**Version:** 2.0.0  
**Last Updated:** 30 November 2025

This document describes error handling patterns, the `GlimmerError` system, and best practices for handling errors in Glimmer applications.

---

## Overview

Glimmer uses a unified error handling system based on the `GlimmerError` class. All errors include:

- **Human-readable message** - For display to users/developers
- **Component name** - Where the error occurred
- **Error code** - For programmatic handling
- **Optional details** - Context like URLs, objects, etc.

---

## GlimmerError Class

### Structure

```typescript
class GlimmerError extends Error {
  message: string // Human-readable description
  component: string // Component name (e.g., 'Environment', 'ModelLoader')
  code: string // Error code (e.g., 'HDR_LOAD_FAILED')
  details?: any // Optional context (URL, error object, etc.)
  stack: string // Stack trace (V8 only)
}
```

### Creating Errors

```typescript
import { GlimmerError, ERROR_CODES } from '@maucworks/glimmer'

// Basic error
throw new GlimmerError('Failed to load HDR environment', 'Environment', ERROR_CODES.HDR_LOAD_FAILED)

// Error with details
throw new GlimmerError('Model not found at URL', 'ModelLoader', ERROR_CODES.MODEL_NOT_FOUND, {
  url: 'https://example.com/model.glb',
  status: 404,
})
```

### Serialization

```typescript
const error = new GlimmerError('Message', 'Component', 'CODE')

// JSON serialization
console.log(error.toJSON())
// {
//   name: 'GlimmerError',
//   message: 'Message',
//   component: 'Component',
//   code: 'CODE',
//   details: undefined,
//   stack: '...'
// }

// String representation
console.log(error.toString())
// GlimmerError [Component:CODE]: Message
```

---

## Error Codes Reference

### Initialization Errors

| Code                    | Component | Description                         |
| ----------------------- | --------- | ----------------------------------- |
| `RENDERER_INIT_FAILED`  | Viewer    | WebGL renderer failed to initialize |
| `WEBGL_NOT_SUPPORTED`   | Viewer    | Browser doesn't support WebGL       |
| `INITIALIZATION_FAILED` | Glimmer   | General initialization failure      |

### Environment Errors

| Code                        | Component   | Description                          |
| --------------------------- | ----------- | ------------------------------------ |
| `HDR_LOAD_FAILED`           | Environment | HDR texture failed to load           |
| `HDR_COMPILE_FAILED`        | Environment | HDR compilation failed               |
| `PMREM_INIT_FAILED`         | Environment | PMREMGenerator initialization failed |
| `ENVIRONMENT_UPDATE_FAILED` | Environment | Environment update failed            |
| `MISSING_URL`               | Environment | Required URL not provided            |

### Model Errors

| Code                   | Component   | Description                |
| ---------------------- | ----------- | -------------------------- |
| `MODEL_LOAD_FAILED`    | ModelLoader | Model failed to load       |
| `MODEL_NOT_FOUND`      | ModelLoader | Model URL returned 404     |
| `INVALID_MODEL_FORMAT` | ModelLoader | Model format not supported |
| `GLTF_PARSE_FAILED`    | ModelLoader | glTF parsing failed        |
| `INVALID_MODEL_URL`    | ModelLoader | Model URL is invalid       |

### Story Errors

| Code                       | Component    | Description                  |
| -------------------------- | ------------ | ---------------------------- |
| `INVALID_STORY_JSON`       | StoryManager | Story JSON failed validation |
| `INVALID_SLIDE_INDEX`      | StoryManager | Slide index out of range     |
| `STORY_PARSE_FAILED`       | StoryManager | Story parsing failed         |
| `ANNOTATION_RENDER_FAILED` | StoryManager | Annotation rendering failed  |

### Settings Errors

| Code                    | Component | Description                     |
| ----------------------- | --------- | ------------------------------- |
| `INVALID_SETTINGS`      | Settings  | Settings validation failed      |
| `VALIDATION_FAILED`     | Settings  | Zod schema validation failed    |
| `SETTINGS_MERGE_FAILED` | Settings  | Settings merge operation failed |

### Runtime Errors

| Code                | Component | Description                    |
| ------------------- | --------- | ------------------------------ |
| `DISPOSED_INSTANCE` | Multiple  | Operation on disposed instance |
| `INVALID_STATE`     | Multiple  | Invalid component state        |
| `OPERATION_FAILED`  | Multiple  | Generic operation failure      |

---

## Error Handling Patterns

### 1. Try-Catch for Async Operations

```typescript
import { Glimmer, GlimmerError } from '@maucworks/glimmer'

async function initializeViewer() {
  try {
    const glimmer = new Glimmer(container, {
      environment: { type: 'hdr', url: '/assets/environment.hdr' },
    })
    await glimmer.initialize()
    console.log('Glimmer initialized successfully')
  } catch (error) {
    if (error instanceof GlimmerError) {
      console.error(`${error.component} error:`, error.message)
      console.error('Code:', error.code)
      console.error('Details:', error.details)

      // Handle specific errors
      if (error.code === ERROR_CODES.HDR_LOAD_FAILED) {
        // Fallback to 'sky' environment
        glimmer.settings.update({ environment: { type: 'sky' } })
      }
    } else {
      // Unexpected error
      console.error('Unexpected error:', error)
    }
  }
}
```

### 2. Event-Based Error Handling

```typescript
// Listen for errors emitted as events
glimmer.addEventListener('error', (event) => {
  const error = (event as CustomEvent<{ error: GlimmerError }>).detail.error

  // Log to error tracking service
  logToSentry(error.toJSON())

  // Display user-friendly message
  showErrorToast(`Failed to initialize: ${error.message}`)
})

glimmer.environment.addEventListener('error', (event) => {
  const { error, url } = (event as CustomEvent).detail
  console.error(`Environment error loading ${url}:`, error.message)

  // Fallback to safe default
  glimmer.settings.update({ environment: { type: 'none' } })
})

glimmer.model_manager.addEventListener('error', (event) => {
  const { error, url, index } = (event as CustomEvent).detail
  console.error(`Model ${index} failed to load from ${url}:`, error.message)

  // Remove failed model from settings
  const models = glimmer.settings.get('models').filter((_, i) => i !== index)
  glimmer.settings.update({ models })
})
```

### 3. Validation Errors (Zod)

```typescript
import { StoryManager } from '@maucworks/glimmer'
import { GlimmerError, ERROR_CODES } from '@maucworks/glimmer'

try {
  const story = new StoryManager(glimmer, invalidStoryJSON)
} catch (error) {
  if (error instanceof GlimmerError && error.code === ERROR_CODES.INVALID_STORY_JSON) {
    // Zod validation error details are in error.details
    const zodError = error.details?.error

    if (zodError) {
      zodError.errors.forEach((err: any) => {
        console.error(`Validation error at ${err.path.join('.')}: ${err.message}`)
      })
    }

    // Display validation errors to user
    showValidationErrors(zodError.errors)
  }
}
```

### 4. Graceful Degradation

```typescript
// ✅ Good: Provide fallbacks for non-critical failures
async function loadEnvironment(url: string) {
  try {
    glimmer.settings.update({
      environment: { type: 'hdr', url, transparent: false },
    })
    await glimmer.environment.ready
  } catch (error) {
    if (error instanceof GlimmerError && error.code === ERROR_CODES.HDR_LOAD_FAILED) {
      console.warn('HDR failed to load, falling back to sky')
      glimmer.settings.update({
        environment: { type: 'sky', transparent: false },
      })
    } else {
      throw error // Re-throw unexpected errors
    }
  }
}
```

### 5. User-Friendly Error Messages

```typescript
// ✅ Map technical errors to user-friendly messages
function getErrorMessage(error: GlimmerError): string {
  const messages: Record<string, string> = {
    [ERROR_CODES.HDR_LOAD_FAILED]: 'Unable to load 3D environment. Using default lighting.',
    [ERROR_CODES.MODEL_LOAD_FAILED]: 'The 3D model could not be loaded. Please try again.',
    [ERROR_CODES.WEBGL_NOT_SUPPORTED]: 'Your browser does not support 3D graphics. Please use a modern browser.',
    [ERROR_CODES.INVALID_STORY_JSON]: 'The story file is invalid or corrupted.',
  }

  return messages[error.code] || 'An unexpected error occurred. Please refresh the page.'
}

// Usage
glimmer.addEventListener('error', (event) => {
  const error = (event as CustomEvent).detail.error
  showErrorToast(getErrorMessage(error))
})
```

---

## Best Practices

### ✅ DO: Use GlimmerError for All Glimmer Errors

```typescript
// ✅ Good
throw new GlimmerError('Model URL is required', 'ModelLoader', ERROR_CODES.INVALID_MODEL_URL)

// ❌ Avoid
throw new Error('Model URL is required') // Generic error
```

### ✅ DO: Include Context in Error Details

```typescript
// ✅ Good: Provide debugging context
throw new GlimmerError('Failed to load HDR texture', 'Environment', ERROR_CODES.HDR_LOAD_FAILED, {
  url,
  error: originalError,
  status: response.status,
})

// ❌ Avoid: No context
throw new GlimmerError('Failed to load HDR texture', 'Environment', ERROR_CODES.HDR_LOAD_FAILED)
```

### ✅ DO: Handle Errors at Appropriate Levels

```typescript
// ✅ Good: Handle at level that can recover
class ModelManager {
  async load_model(url: string) {
    try {
      const model = await this.loader.load(url)
      return model
    } catch (error) {
      // Emit event for external handling
      this.dispatchEvent(
        new CustomEvent('error', {
          detail: { error, url },
        })
      )

      // Throw for caller to handle
      throw new GlimmerError(`Failed to load model from ${url}`, 'ModelManager', ERROR_CODES.MODEL_LOAD_FAILED, {
        url,
        error,
      })
    }
  }
}

// Application level: Can provide fallback
async function loadModels() {
  try {
    await glimmer.model_manager.load_model(url)
  } catch (error) {
    if (error instanceof GlimmerError) {
      // Show placeholder model or empty scene
      showPlaceholder()
    }
  }
}
```

### ✅ DO: Log Errors for Debugging

```typescript
// ✅ Good: Comprehensive logging
try {
  await glimmer.initialize()
} catch (error) {
  if (error instanceof GlimmerError) {
    console.error('GlimmerError:', {
      component: error.component,
      code: error.code,
      message: error.message,
      details: error.details,
      stack: error.stack,
    })

    // Send to analytics
    analytics.trackError(error.toJSON())
  }
}
```

### ❌ DON'T: Swallow Errors Silently

```typescript
// ❌ Avoid: Silent failures
async function loadEnvironment() {
  try {
    await glimmer.environment.ready
  } catch (error) {
    // Silent failure - user has no feedback
  }
}

// ✅ Better: At least log it
async function loadEnvironment() {
  try {
    await glimmer.environment.ready
  } catch (error) {
    console.error('Environment loading failed:', error)
    // Optionally fallback
    glimmer.settings.update({ environment: { type: 'none', transparent: false } })
  }
}
```

### ❌ DON'T: Use Error Codes as Magic Strings

```typescript
// ❌ Avoid: Magic strings
if (error.code === 'MODEL_LOAD_FAILED') {
}

// ✅ Better: Use ERROR_CODES constant
import { ERROR_CODES } from '@maucworks/glimmer'

if (error.code === ERROR_CODES.MODEL_LOAD_FAILED) {
}
```

---

## Error Recovery Strategies

### 1. Retry with Exponential Backoff

```typescript
async function loadWithRetry(url: string, maxRetries = 3): Promise<void> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await glimmer.environment.set_hdr_environment(url)
      return // Success
    } catch (error) {
      if (error instanceof GlimmerError && error.code === ERROR_CODES.HDR_LOAD_FAILED) {
        if (attempt < maxRetries - 1) {
          const delay = Math.pow(2, attempt) * 1000 // 1s, 2s, 4s
          console.warn(`Retry ${attempt + 1}/${maxRetries} after ${delay}ms`)
          await new Promise((resolve) => setTimeout(resolve, delay))
        } else {
          throw error // Final attempt failed
        }
      } else {
        throw error // Non-retriable error
      }
    }
  }
}
```

### 2. Fallback Chain

```typescript
async function loadEnvironmentWithFallback(urls: string[]): Promise<void> {
  for (const url of urls) {
    try {
      glimmer.settings.update({ environment: { type: 'hdr', url, transparent: false } })
      await glimmer.environment.ready
      return // Success
    } catch (error) {
      console.warn(`Failed to load ${url}, trying next fallback`)
    }
  }

  // All failed, use safe default
  console.warn('All environment URLs failed, using default sky')
  glimmer.settings.update({ environment: { type: 'sky', transparent: false } })
}
```

### 3. Partial Success

```typescript
async function loadModels(urls: string[]): Promise<{ loaded: string[]; failed: string[] }> {
  const loaded: string[] = []
  const failed: string[] = []

  for (const url of urls) {
    try {
      await glimmer.model_manager.load_model(url)
      loaded.push(url)
    } catch (error) {
      if (error instanceof GlimmerError) {
        console.error(`Failed to load ${url}:`, error.message)
        failed.push(url)
      }
    }
  }

  return { loaded, failed }
}

// Usage
const { loaded, failed } = await loadModels(modelUrls)
if (failed.length > 0) {
  showWarning(`${failed.length} models failed to load`)
}
```

---

## Testing Error Handling

### Unit Tests

```typescript
import { describe, it, expect } from 'vitest'
import { GlimmerError, ERROR_CODES } from '@maucworks/glimmer'

describe('Error handling', () => {
  it('should throw GlimmerError with correct properties', () => {
    const error = new GlimmerError('Test message', 'TestComponent', ERROR_CODES.OPERATION_FAILED, {
      testDetail: 'value',
    })

    expect(error).toBeInstanceOf(GlimmerError)
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe('Test message')
    expect(error.component).toBe('TestComponent')
    expect(error.code).toBe(ERROR_CODES.OPERATION_FAILED)
    expect(error.details).toEqual({ testDetail: 'value' })
  })

  it('should serialize to JSON correctly', () => {
    const error = new GlimmerError('Message', 'Component', 'CODE')
    const json = error.toJSON()

    expect(json).toHaveProperty('name', 'GlimmerError')
    expect(json).toHaveProperty('message', 'Message')
    expect(json).toHaveProperty('component', 'Component')
    expect(json).toHaveProperty('code', 'CODE')
    expect(json).toHaveProperty('stack')
  })

  it('should emit error events', async () => {
    const errorHandler = vi.fn()
    glimmer.addEventListener('error', errorHandler)

    // Trigger error
    await expect(glimmer.environment.set_hdr_environment('invalid-url')).rejects.toThrow(GlimmerError)

    expect(errorHandler).toHaveBeenCalled()
    const event = errorHandler.mock.calls[0][0]
    expect(event.detail.error).toBeInstanceOf(GlimmerError)
  })
})
```

---

## Migration from v1.x

### v1.x Error Handling

```typescript
// v1.x: Generic Error + console.error
try {
  await glimmer.initialize()
} catch (error) {
  console.error('Initialization failed:', error) // Generic Error
}
```

### v2.x Error Handling

```typescript
// v2.x: Structured GlimmerError
try {
  await glimmer.initialize()
} catch (error) {
  if (error instanceof GlimmerError) {
    console.error(`${error.component} ${error.code}:`, error.message)
    console.error('Details:', error.details)

    // Programmatic handling by error code
    if (error.code === ERROR_CODES.WEBGL_NOT_SUPPORTED) {
      showFallbackContent()
    }
  }
}
```

**No Breaking Changes:** Existing error handling continues to work. GlimmerError extends Error, so `instanceof Error` still returns true.

---

## Related Documentation

- [EVENTS.md](./EVENTS.md) - Event system and event reference
- [ARCHITECTURE_REVIEW.md](../ARCHITECTURE_REVIEW.md) - Architecture patterns
- [README.md](../README.md) - Getting started guide

---

## Questions or Issues?

If errors are not being caught properly:

1. Check that you're wrapping async operations in try-catch
2. Verify error event listeners are attached before operations
3. Check browser console for unhandled promise rejections
4. Ensure GlimmerError is imported correctly

Report issues at: https://github.com/maucworks/threejs-glimmer/issues
