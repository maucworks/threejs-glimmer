# Glimmer StoryManager UI Component Strategy

## Current Situation

**Glimmer StoryManager** (v1.0.10)

- Core: Vanilla TypeScript classes
- UI: Currently inline HTML/CSS in demo files
- Architecture: Event-driven (CustomEvent pattern)
- No template engine dependency

**@portal Ecosystem** (Multi-App Portal)

- Framework: **Lit** web components
- Theme system: CSS custom properties (original, brutal, swiss variants)
- Font: Inter (self-hosted WOFF2)
- Architecture: Scoped, reusable web components

---

## UI/Template Engine Options Analysis

### Option 1: Lit Web Components (Recommended for @portal)

**Pros:**

- ✅ Native @portal alignment
- ✅ Shadow DOM encapsulation
- ✅ Reactive properties
- ✅ Small bundle size (~5KB)
- ✅ Standards-based (Web Components)
- ✅ TypeScript first-class support
- ✅ Excellent performance

**Cons:**

- ❌ Adds dependency (but already in @portal)
- ❌ Learning curve for Lit decorators

**Example:**

```typescript
import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'

@customElement('glimmer-story-controls')
export class StoryControls extends LitElement {
  @property({ type: Number }) currentSlide = 0
  @property({ type: Number }) totalSlides = 0

  static styles = css`
    :host {
      display: flex;
      gap: var(--spacing-md, 1rem);
    }
  `

  render() {
    return html`
      <button @click=${this.onPrev}>← Previous</button>
      <span>${this.currentSlide + 1} / ${this.totalSlides}</span>
      <button @click=${this.onNext}>Next →</button>
    `
  }
}
```

---

### Option 2: Vanilla TypeScript (Current Approach)

**Pros:**

- ✅ Zero dependencies
- ✅ Full control
- ✅ Lightweight
- ✅ Framework agnostic
- ✅ Simple mental model

**Cons:**

- ❌ Manual DOM manipulation
- ❌ No reactivity
- ❌ Verbose for complex UIs
- ❌ No template syntax

**Current Implementation:**

```typescript
export class StoryControls {
  private element: HTMLElement

  constructor(
    private onNext: () => void,
    private onPrev: () => void
  ) {
    this.element = this.createElement()
  }

  private createElement(): HTMLElement {
    const div = document.createElement('div')
    div.className = 'story-controls'
    div.innerHTML = `
      <button class="btn-prev">← Previous</button>
      <button class="btn-next">Next →</button>
    `
    // Manual event binding
    div.querySelector('.btn-prev').addEventListener('click', this.onPrev)
    div.querySelector('.btn-next').addEventListener('click', this.onNext)
    return div
  }
}
```

---

### Option 3: Template Literals + Tagged Templates

**Pros:**

- ✅ No dependencies
- ✅ Native ES6 feature
- ✅ Type-safe with TypeScript
- ✅ Good DX (syntax highlighting)

**Cons:**

- ❌ No reactivity
- ❌ XSS risks without sanitization
- ❌ Manual updates

**Example (lit-html approach without Lit):**

```typescript
function html(strings: TemplateStringsArray, ...values: any[]) {
  return strings.reduce((result, str, i) => result + str + (values[i] || ''), '')
}

const template = (count: number) => html`
  <div class="counter">
    <span>Count: ${count}</span>
  </div>
`
```

---

### Option 4: Nunjucks (Traditional Template Engine)

**Pros:**

- ✅ Powerful templating features
- ✅ Inheritance and includes
- ✅ Filters and macros
- ✅ Server-side compatible

**Cons:**

- ❌ Runtime dependency (~30KB)
- ❌ String-based (not DOM-based)
- ❌ No reactivity
- ❌ Not component-oriented
- ❌ Overkill for small UI components

**Not Recommended** - Nunjucks is designed for server-side rendering, not client-side components.

---

### Option 5: Alpine.js (Lightweight Reactivity)

**Pros:**

- ✅ Small (~15KB)
- ✅ Vue-like syntax
- ✅ Reactive
- ✅ HTML-first

**Cons:**

- ❌ Another dependency
- ❌ Not web components
- ❌ Different paradigm than @portal

---

## Recommendation: Dual Strategy

### For Glimmer Core Library

**Keep vanilla TypeScript** for maximum flexibility:

- Glimmer itself remains framework-agnostic
- Users can integrate with any framework
- Minimal dependencies
- Current approach is working well

### For @portal Integration

**Create Lit web components** in `@portal/story-viewer-3d`:

```typescript
// @portal/story-viewer-3d
import { LitElement, html } from 'lit'
import { StoryManager } from '@maucworks/glimmer'

@customElement('portal-story-viewer-3d')
export class PortalStoryViewer3D extends LitElement {
  @property({ type: String }) storyUrl: string
  private storyManager: StoryManager

  render() {
    return html`
      <div class="viewer-container">
        <portal-story-controls
          .currentSlide=${this.currentSlide}
          .totalSlides=${this.totalSlides}
          @next=${this.handleNext}
          @prev=${this.handlePrev}
        >
        </portal-story-controls>
      </div>
    `
  }
}
```

---

## Proposed @portal Package Structure

```
@portal/story-viewer-3d/
├── src/
│   ├── components/
│   │   ├── StoryViewer3D.ts          # Main Lit component
│   │   ├── StoryControls.ts          # Navigation controls
│   │   ├── StorySlideInfo.ts         # Slide title/description
│   │   ├── StoryAnnotation.ts        # 2D annotation wrapper
│   │   └── index.ts
│   ├── styles/
│   │   ├── story-viewer-3d.scss      # Component styles with theme support
│   │   └── _themes.scss              # Theme overrides
│   ├── types/
│   │   └── index.ts                  # TypeScript definitions
│   └── index.ts                      # Main export
├── demo/
│   ├── index.html
│   └── main.ts
├── package.json
├── vite.config.ts
└── README.md
```

### Package Nomenclature

Following @portal conventions:

```json
{
  "name": "@portal/story-viewer-3d",
  "version": "0.1.0",
  "description": "3D story presentation viewer with Glimmer integration",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "dependencies": {
    "@maucworks/glimmer": "^1.0.10",
    "@portal/ui-components": "file:../ui-components",
    "lit": "^3.3.1"
  }
}
```

---

## Migration Path

### Phase 1: Glimmer Stays Vanilla ✅

- Current StoryManager implementation (done)
- Framework-agnostic core
- Examples use inline HTML/CSS

### Phase 2: Create @portal/story-viewer-3d

- Lit web component wrapper
- Integrate @portal themes
- Use @portal/ui-components (Button, Card, etc.)
- Demo page with theme switcher

### Phase 3: Advanced Features

- Story authoring UI (Lit components)
- Timeline scrubber component
- Annotation editor
- Export/import tools

---

## Theme Integration Example

```typescript
// @portal/story-viewer-3d/src/styles/story-viewer-3d.scss

@use '@portal/ui-components/src/styles/themes' as themes;

:host {
  display: block;
  font-family: var(--font-family-base);
}

.story-controls {
  background: var(--color-bg-elevated);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-elevation);
  padding: var(--spacing-md);

  button {
    background: var(--gradient-primary);
    color: var(--color-text-primary);
    border: none;
    padding: var(--spacing-sm) var(--spacing-md);
    border-radius: var(--border-radius-sm);
    transition: all 150ms ease-out;

    &:hover:not(:disabled) {
      transform: var(--transform-hover);
      box-shadow: var(--shadow-elevation-hover);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
}

// Theme-specific overrides
[data-theme="swiss"] & {
  .story-controls {
    backdrop-filter: none;
  }
}

[data-theme="brutal"] & {
  .story-controls button {
    transform: translate(-2px, -2px);
  }
}
```

---

## Summary

**For Glimmer Library:**

- ✅ Keep vanilla TypeScript
- ✅ Maintain zero UI dependencies
- ✅ Provide headless API

**For @portal Ecosystem:**

- ✅ Use Lit web components
- ✅ Create `@portal/story-viewer-3d` package
- ✅ Integrate theme system
- ✅ Reuse `@portal/ui-components`

**No Nunjucks Needed:**

- Nunjucks is for server-side templating
- Lit provides better client-side solution
- Already standardized in @portal

This approach gives you:

1. **Flexibility** - Glimmer works anywhere
2. **Consistency** - @portal packages use same stack
3. **Reusability** - Components shared across portal apps
4. **Themes** - Automatic theme support
5. **Performance** - Native web components, small bundles

---

## Story Authoring Strategy

### Overview

Glimmer provides a **library-agnostic authoring API** that enables host applications to build slide authoring UIs. The library provides CRUD operations and state management, while persistence is handled by the host application.

### Design Principles

1. **Library provides data management** - StoryManager handles slide CRUD operations
2. **Host app handles persistence** - Browser apps use localStorage/backend/download patterns
3. **Event-driven sync** - `storychange` events notify host apps of data changes
4. **Framework-agnostic** - Works with vanilla JS, Lit, React, Vue, etc.

---

### StoryManager Authoring API

#### Read Operations

```typescript
// Get story metadata
const { version, title, description } = story_manager.story_info

// Get current slide
const slide = story_manager.current_slide

// Get slide count
const total = story_manager.total_slides

// Export entire story as JSON
const json = story_manager.export_story()
```

#### Capture Current State

```typescript
// Capture current viewer state (camera + settings) as a new slide
const new_slide = story_manager.capture_current_state('slide-id', 'Slide Title')
// Returns: StorySlideType with current camera position, target, and settings
```

#### Create Operations

```typescript
// Add slide to end
const index = story_manager.add_slide(new_slide)

// Add slide at specific index
const index = story_manager.add_slide(new_slide, 2)

// Validation happens automatically (throws on invalid slide)
```

#### Update Operations

```typescript
// Update slide with partial data (merged with existing)
story_manager.update_slide(1, { title: 'New Title' })

// Update camera position
story_manager.update_slide(2, {
  camera: {
    position: [10, 5, 10],
    target: [0, 0, 0],
  },
})

// Current slide is re-rendered if updated
```

#### Delete Operations

```typescript
// Delete slide by index
story_manager.delete_slide(2)

// Protection: Cannot delete last slide (throws error)
// Auto-navigation: If current slide deleted, navigates to adjusted index
```

#### Reorder Operations

```typescript
// Move slide from index 0 to index 2
story_manager.reorder_slides(0, 2)

// Current index is automatically adjusted if needed
```

#### Replace Entire Story

```typescript
// Replace with new story object
story_manager.replace_story(new_story)

// Replace with JSON string
story_manager.replace_story(json_string)

// Resets to first slide and emits storychange event
```

---

### Event System for Authoring

#### `storychange` Event

Fired whenever story structure changes (add/update/delete/reorder/replace):

```typescript
story_manager.addEventListener('storychange', (event) => {
  const { action, slides, affected_index, total } = event.detail

  // action: 'add' | 'update' | 'delete' | 'reorder' | 'replace'
  // slides: Current slide array (read-only)
  // affected_index: Index of changed slide
  // total: Total slide count

  // Host app can persist to backend/localStorage here
  save_to_backend(story_manager.export_story())
})
```

#### `slidechange` Event

Fired when navigating to a different slide:

```typescript
story_manager.addEventListener('slidechange', (event) => {
  const { index, prev_index, slide, total } = event.detail

  // Update UI to reflect current slide
  update_slide_indicator(index, total)
})
```

---

### Persistence Patterns

#### Pattern 1: Export/Download (Demo Approach)

**Use case:** Static demos, one-off authoring

```typescript
// Export button
btn_export.addEventListener('click', () => {
  const json = story_manager.export_story()

  // Download as file
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `story-${Date.now()}.json`
  a.click()
  URL.revokeObjectURL(url)
})
```

#### Pattern 2: localStorage (Browser Persistence)

**Use case:** Browser-based authoring tools, offline-first apps

```typescript
// Auto-save on every change
story_manager.addEventListener('storychange', () => {
  localStorage.setItem('my-story', story_manager.export_story())
})

// Load on startup
const saved = localStorage.getItem('my-story')
if (saved) {
  story_manager.replace_story(saved)
}
```

#### Pattern 3: Backend Sync (Production Apps)

**Use case:** Multi-user apps, @portal ecosystem

```typescript
// Debounced auto-save
let save_timeout
story_manager.addEventListener('storychange', () => {
  clearTimeout(save_timeout)
  save_timeout = setTimeout(async () => {
    const json = story_manager.export_story()
    await fetch('/api/stories/123', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: json,
    })
  }, 1000) // Save 1s after last change
})

// Load from backend
const response = await fetch('/api/stories/123')
const story = await response.json()
story_manager.replace_story(story)
```

#### Pattern 4: Event-Based Sync (@portal with Lit)

**Use case:** @portal/story-viewer-3d component

```typescript
@customElement('portal-story-editor')
export class StoryEditor extends LitElement {
  @property({ type: String }) storyId: string

  private story_manager: StoryManager

  firstUpdated() {
    this.story_manager.addEventListener('storychange', (e) => {
      // Emit custom event for parent component
      this.dispatchEvent(
        new CustomEvent('story-updated', {
          detail: {
            action: e.detail.action,
            story: this.story_manager.export_story(),
          },
          bubbles: true,
          composed: true,
        })
      )
    })
  }
}
```

---

### Authoring UI Example

See `examples/story-authoring-demo.html` for a complete working example featuring:

- **Slide List UI** - Visual representation of all slides
- **Capture Button** - Captures current state as new slide
- **Edit Slide** - Update slide title/metadata
- **Delete Slide** - Remove slides with confirmation
- **Export/Download** - Export story as JSON file
- **Navigation Controls** - Previous/Next/Home navigation
- **Live Updates** - UI syncs with storychange events

Key features demonstrated:

```typescript
// Capture current state
btn_capture.addEventListener('click', () => {
  const new_slide = story_manager.capture_current_state(`slide-${Date.now()}`, prompt('Slide title:'))
  story_manager.add_slide(new_slide)
})

// Edit slide
story_manager.update_slide(index, {
  title: prompt('New title:', slide.title),
})

// Delete slide (with validation)
if (story_manager.total_slides > 1) {
  story_manager.delete_slide(index)
}

// Auto-update UI on changes
story_manager.addEventListener('storychange', render_slide_list)
```

---

### Validation & Error Handling

All authoring operations validate data using Zod schemas:

```typescript
// Automatic validation on add/update
try {
  story_manager.add_slide(new_slide)
} catch (error) {
  // Invalid slide schema - missing required fields
  console.error(error.message)
}

// Constraints enforced
story_manager.delete_slide(0) // ✅ OK if multiple slides
story_manager.delete_slide(0) // ❌ Error: Cannot delete last slide

// Index validation
story_manager.update_slide(-1, {}) // ❌ Error: Invalid index
story_manager.update_slide(999, {}) // ❌ Error: Invalid index
```

---

### Migration Path for @portal

#### Phase 1: Glimmer Core (✅ Complete)

- CRUD API implemented in StoryManager
- Event system (`storychange`, `slidechange`)
- Comprehensive test coverage (159 tests passing)
- Demo: `examples/story-authoring-demo.html`

#### Phase 2: @portal/story-viewer-3d (Next)

- Lit web component wrapper
- Integrate authoring UI as Lit components
- Use @portal/ui-components (Button, Card, Modal)
- Theme support (original, brutal, swiss)
- Backend integration with @portal API

#### Phase 3: Advanced Authoring Features

- Timeline scrubber for slide navigation
- Visual annotation editor (drag-and-drop 2D annotations)
- Camera path animation editor
- Slide templates/presets
- Collaborative editing (WebSocket sync)

---

### Best Practices

1. **Always listen to events** - Use `storychange` for persistence, `slidechange` for UI updates
2. **Validate before adding** - `capture_current_state()` returns validated slides
3. **Protect against data loss** - Prevent deleting last slide, confirm destructive actions
4. **Debounce saves** - Don't save on every keystroke, debounce backend writes
5. **Handle errors gracefully** - All CRUD methods throw on validation errors
6. **Keep library agnostic** - StoryManager has no UI dependencies, host app provides all UI

---

### Testing Authoring Features

See `src/__tests__/story_manager.test.ts` for comprehensive test coverage:

- ✅ Add slide (append, insert, validation)
- ✅ Update slide (partial merge, re-render current)
- ✅ Delete slide (index adjustment, last-slide protection)
- ✅ Reorder slides (index tracking, no-op same index)
- ✅ Replace story (reset to first slide)
- ✅ Event emission (storychange event details)
- ✅ Error handling (invalid indices, schema validation)

Run tests:

```bash
npm test src/__tests__/story_manager.test.ts
```

---
