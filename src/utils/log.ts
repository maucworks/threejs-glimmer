export type LogLevel = 'silent' | 'error' | 'warn' | 'info' | 'debug'

let CURRENT_LEVEL: LogLevel = 'info'

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
}

export function set_log_level(level: LogLevel) {
  CURRENT_LEVEL = level
}

function should(level: LogLevel) {
  return LEVEL_WEIGHT[level] <= LEVEL_WEIGHT[CURRENT_LEVEL] && CURRENT_LEVEL !== 'silent'
}

export const log = {
  error: (...args: any[]) => should('error') && console.error('[glimmer]', ...args),
  warn: (...args: any[]) => should('warn') && console.warn('[glimmer]', ...args),
  info: (...args: any[]) => should('info') && console.log('[glimmer]', ...args),
  debug: (...args: any[]) => should('debug') && console.log('[glimmer:debug]', ...args),
}
