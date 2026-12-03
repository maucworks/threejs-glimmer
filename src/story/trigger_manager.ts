import { log } from '../utils/log'

/**
 * Manages event triggers for story navigation.
 * Handles binding/unbinding of DOM elements and custom window events.
 */
export class TriggerManager {
  private triggers: Map<string, Set<HTMLElement | string>> = new Map()
  private handlers: Map<HTMLElement | string, () => void> = new Map()
  private key_handlers: Map<string, Array<(event: Event) => void>> = new Map()

  /**
   * Register a trigger with a handler
   * @param type - Trigger type (e.g., 'forward', 'backward', 'home')
   * @param trigger - DOM element or custom event name
   * @param handler - Handler function to execute
   */
  public register(type: string, trigger: HTMLElement | string, handler: () => void): void {
    // Initialize trigger set for this type if needed
    if (!this.triggers.has(type)) {
      this.triggers.set(type, new Set())
    }

    // Add trigger to set
    this.triggers.get(type)!.add(trigger)

    // Store handler
    this.handlers.set(trigger, handler)

    // Bind event
    this._bind(trigger, handler)

    log.info(`Registered ${type} trigger:`, trigger)
  }

  /**
   * Register a keyboard shortcut: fires the handler on window keydown when
   * event.key matches (e.g. 'ArrowRight', ' ', 'Home'). Unlike string
   * triggers (custom window events), this wires real keyboard input.
   * @param key - The event.key value to listen for
   * @param handler - Handler function to execute
   */
  public register_key(key: string, handler: () => void): void {
    const key_handler = (event: Event): void => {
      if ((event as KeyboardEvent).key === key) {
        handler()
      }
    }
    window.addEventListener('keydown', key_handler)
    this.key_handlers.set(key, [...(this.key_handlers.get(key) ?? []), key_handler])

    log.info(`Registered key trigger: ${key}`)
  }

  /**
   * Unregister keyboard shortcuts for a key
   * @param key - The event.key value to stop listening for
   */
  public unregister_key(key: string): void {
    const handlers = this.key_handlers.get(key)
    if (!handlers) return
    for (const handler of handlers) {
      window.removeEventListener('keydown', handler)
    }
    this.key_handlers.delete(key)
  }

  /**
   * Unregister a specific trigger
   * @param trigger - DOM element or custom event name
   */
  public unregister(trigger: HTMLElement | string): void {
    const handler = this.handlers.get(trigger)
    if (!handler) return

    // Unbind event
    this._unbind(trigger, handler)

    // Remove from handler map
    this.handlers.delete(trigger)

    // Remove from all trigger sets
    for (const [, triggerSet] of this.triggers.entries()) {
      triggerSet.delete(trigger)
    }
  }

  /**
   * Unregister all triggers of a specific type
   * @param type - Trigger type (e.g., 'forward', 'backward', 'home')
   */
  public unregister_type(type: string): void {
    const triggerSet = this.triggers.get(type)
    if (!triggerSet) return

    for (const trigger of triggerSet) {
      const handler = this.handlers.get(trigger)
      if (handler) {
        this._unbind(trigger, handler)
        this.handlers.delete(trigger)
      }
    }

    this.triggers.delete(type)
  }

  /**
   * Unregister all triggers and clean up
   */
  public dispose(): void {
    for (const [trigger, handler] of this.handlers.entries()) {
      this._unbind(trigger, handler)
    }
    for (const key of [...this.key_handlers.keys()]) {
      this.unregister_key(key)
    }

    this.handlers.clear()
    this.triggers.clear()
  }

  /**
   * Get all triggers of a specific type
   * @param type - Trigger type
   * @returns Set of triggers for this type
   */
  public get_triggers(type: string): Set<HTMLElement | string> {
    return this.triggers.get(type) || new Set()
  }

  /**
   * Bind a trigger (DOM element click or custom window event)
   */
  private _bind(trigger: HTMLElement | string, handler: () => void): void {
    if (typeof trigger === 'string') {
      window.addEventListener(trigger, handler)
    } else {
      trigger.addEventListener('click', handler)
    }
  }

  /**
   * Unbind a trigger
   */
  private _unbind(trigger: HTMLElement | string, handler: () => void): void {
    if (typeof trigger === 'string') {
      window.removeEventListener(trigger, handler)
    } else {
      trigger.removeEventListener('click', handler)
    }
  }
}
