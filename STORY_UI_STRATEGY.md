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
  
  constructor(private onNext: () => void, private onPrev: () => void) {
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
  return strings.reduce((result, str, i) => 
    result + str + (values[i] || ''), '')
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
import { StoryManager } from '@mauc/glimmer'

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
          @prev=${this.handlePrev}>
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
    "@mauc/glimmer": "^1.0.10",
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
