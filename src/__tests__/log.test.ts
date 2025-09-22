import { describe, it, expect, beforeEach, vi, afterAll } from 'vitest'
import { log, set_log_level } from '../utils/log'

const original_console = {
  error: console.error,
  warn: console.warn,
  log: console.log
}

const mock_console = {
  error: vi.fn(),
  warn: vi.fn(),
  log: vi.fn()
}

describe('log utility', () => {
  beforeEach(() => {
    set_log_level('info')
    
    console.error = mock_console.error
    console.warn = mock_console.warn
    console.log = mock_console.log
    
    mock_console.error.mockClear()
    mock_console.warn.mockClear()
    mock_console.log.mockClear()
  })

  afterAll(() => {
    console.error = original_console.error
    console.warn = original_console.warn
    console.log = original_console.log
  })

  it('should log at appropriate levels with info setting', () => {
    set_log_level('info')
    
    log.error('error message')
    log.warn('warn message')
    log.info('info message')
    log.debug('debug message')
    
    expect(mock_console.error).toHaveBeenCalledWith('[glimmer]', 'error message')
    expect(mock_console.warn).toHaveBeenCalledWith('[glimmer]', 'warn message')
    expect(mock_console.log).toHaveBeenCalledWith('[glimmer]', 'info message')
    expect(mock_console.log).not.toHaveBeenCalledWith('[glimmer:debug]', 'debug message')
  })

  it('should respect debug level', () => {
    set_log_level('debug')
    
    log.error('error')
    log.warn('warn')
    log.info('info')
    log.debug('debug')
    
    expect(mock_console.error).toHaveBeenCalled()
    expect(mock_console.warn).toHaveBeenCalled()
    expect(mock_console.log).toHaveBeenCalledWith('[glimmer]', 'info')
    expect(mock_console.log).toHaveBeenCalledWith('[glimmer:debug]', 'debug')
  })

  it('should respect error level', () => {
    set_log_level('error')
    
    log.error('error')
    log.warn('warn')
    log.info('info')
    log.debug('debug')
    
    expect(mock_console.error).toHaveBeenCalledWith('[glimmer]', 'error')
    expect(mock_console.warn).not.toHaveBeenCalled()
    expect(mock_console.log).not.toHaveBeenCalled()
  })

  it('should respect silent level', () => {
    set_log_level('silent')
    
    log.error('error')
    log.warn('warn')
    log.info('info')
    log.debug('debug')
    
    expect(mock_console.error).not.toHaveBeenCalled()
    expect(mock_console.warn).not.toHaveBeenCalled()
    expect(mock_console.log).not.toHaveBeenCalled()
  })

  it('should handle multiple arguments', () => {
    set_log_level('info')
    
    log.info('message', { data: 'test' }, 123)
    
    expect(mock_console.log).toHaveBeenCalledWith('[glimmer]', 'message', { data: 'test' }, 123)
  })

  // Additional edge case tests
  it('should handle invalid log levels gracefully', () => {
    expect(() => {
      set_log_level('invalid' as any)
    }).not.toThrow()
    
    // With invalid log level, nothing should be logged (acts like silent)
    log.error('error message')
    log.warn('warn message')  
    log.info('info message')
    log.debug('debug message')
    
    expect(mock_console.error).not.toHaveBeenCalled()
    expect(mock_console.warn).not.toHaveBeenCalled()
    expect(mock_console.log).not.toHaveBeenCalled()
  })

  it('should handle empty messages', () => {
    set_log_level('info')
    
    expect(() => {
      log.info()
      log.error()
      log.warn()
      log.debug()
    }).not.toThrow()
    
    // Verify calls were made even with empty messages
    expect(mock_console.log).toHaveBeenCalledWith('[glimmer]')
    expect(mock_console.error).toHaveBeenCalledWith('[glimmer]')
    expect(mock_console.warn).toHaveBeenCalledWith('[glimmer]')
  })

  it('should handle complex object logging', () => {
    set_log_level('debug')
    
    const complexObj = {
      nested: {
        array: [1, 2, 3],
        func: () => 'test',
        null_val: null,
        undefined_val: undefined
      }
    }
    
    expect(() => {
      log.info('Complex object:', complexObj)
    }).not.toThrow()
    
    expect(mock_console.log).toHaveBeenCalledWith('[glimmer]', 'Complex object:', complexObj)
  })

  it('should handle errors and exceptions in log messages', () => {
    set_log_level('error')
    
    const error = new Error('Test error')
    
    expect(() => {
      log.error('Error occurred:', error)
    }).not.toThrow()
    
    expect(mock_console.error).toHaveBeenCalledWith('[glimmer]', 'Error occurred:', error)
  })
})