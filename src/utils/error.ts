/**
 * Custom error class for Glimmer errors
 * Provides structured error information including component, code, and optional details
 */
export class GlimmerError extends Error {
  /**
   * Create a new GlimmerError
   * @param message Human-readable error message
   * @param component Component where the error occurred (e.g., 'Environment', 'ModelLoader')
   * @param code Error code for programmatic handling (e.g., 'HDR_LOAD_FAILED', 'INVALID_MODEL')
   * @param details Optional additional context (e.g., URL, error object)
   */
  constructor(
    message: string,
    public component: string,
    public code: string,
    public details?: any
  ) {
    super(message)
    this.name = 'GlimmerError'
    
    // Maintains proper stack trace for where error was thrown (V8 only)
    if (typeof (Error as any).captureStackTrace === 'function') {
      (Error as any).captureStackTrace(this, GlimmerError)
    }
  }

  /**
   * Serialize error to JSON for logging or transmission
   */
  toJSON(): object {
    return {
      name: this.name,
      message: this.message,
      component: this.component,
      code: this.code,
      details: this.details,
      stack: this.stack
    }
  }

  /**
   * Format error as a readable string
   */
  toString(): string {
    return `${this.name} [${this.component}:${this.code}]: ${this.message}`
  }
}

/**
 * Error codes for common Glimmer errors
 */
export const ERROR_CODES = {
  // Environment errors
  HDR_LOAD_FAILED: 'HDR_LOAD_FAILED',
  HDR_COMPILE_FAILED: 'HDR_COMPILE_FAILED',
  PMREM_INIT_FAILED: 'PMREM_INIT_FAILED',
  
  // Model errors
  MODEL_LOAD_FAILED: 'MODEL_LOAD_FAILED',
  MODEL_NOT_FOUND: 'MODEL_NOT_FOUND',
  INVALID_MODEL_FORMAT: 'INVALID_MODEL_FORMAT',
  
  // Viewer errors
  WEBGL_NOT_SUPPORTED: 'WEBGL_NOT_SUPPORTED',
  RENDERER_INIT_FAILED: 'RENDERER_INIT_FAILED',
  
  // Story errors
  INVALID_STORY_JSON: 'INVALID_STORY_JSON',
  INVALID_SLIDE_INDEX: 'INVALID_SLIDE_INDEX',
  
  // Settings errors
  INVALID_SETTINGS: 'INVALID_SETTINGS',
  VALIDATION_FAILED: 'VALIDATION_FAILED'
} as const

export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES]
