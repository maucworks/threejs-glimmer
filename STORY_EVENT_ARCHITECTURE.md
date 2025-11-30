# StoryManager Event Architecture

## Probleem (Oud)

**Symptomen:**
- Previous button werkte niet
- Slide count bleef op 1 staan
- Events kwamen niet aan bij UI listeners

**Root Cause:**
Events werden gedispatched op `glimmer.settings`, maar demo's luisterden naar `window`. Dit was verwarrend en onduidelijk:

```javascript
// ❌ OUDE ARCHITECTUUR (VERWARREND)
// In StoryManager:
this.glimmer.settings.dispatchEvent(new CustomEvent('storySlideChange', { ... }))

// In demo HTML:
window.addEventListener('storySlideChange', ...)  // Werkt niet!
```

## Oplossing (Nieuw)

**Principle:** StoryManager is zelf de EventTarget voor zijn eigen events.

### 1. StoryManager extends EventTarget

```typescript
export class StoryManager extends EventTarget {
  constructor(glimmer: Glimmer, story: StoryType | string) {
    super() // EventTarget initialiseren
    // ...
  }
  
  public goto(index: number): void {
    // Update state
    this.current_index = index
    
    // Dispatch event op ZICHZELF
    this.dispatchEvent(
      new CustomEvent('slidechange', {
        detail: {
          index: this.current_index,
          prev_index,
          slide,
          total: this.story.slides.length
        }
      })
    )
  }
}
```

### 2. Demo HTML Luistert Direct naar StoryManager

```javascript
// ✅ NIEUWE ARCHITECTUUR (HELDER)
const story_manager = new StoryManager(glimmer, story)

// Luister naar events OP het story_manager object zelf
story_manager.addEventListener('slidechange', (event) => {
  const { index, total, slide } = event.detail
  
  // Update UI
  document.getElementById('current-slide').textContent = index + 1
  document.getElementById('total-slides').textContent = total
  
  // Update button states
  btnPrev.disabled = index === 0
  btnNext.disabled = index === total - 1
})
```

### 3. State Access via Public Getters

Geen directe toegang tot private state nodig - gebruik public API:

```typescript
// Public API voor state access
story_manager.current_slide_index  // number (0-based)
story_manager.current_slide        // StorySlideType
story_manager.total_slides         // number
story_manager.story_info          // { version, title, description }
```

## Event Details

### Event: `slidechange`

**Wanneer:** Fired telkens als `goto()` wordt aangeroepen (ook via `next()`, `prev()`, `home()`)

**Detail Structure:**
```typescript
{
  index: number,        // Current slide index (0-based)
  prev_index: number,   // Previous slide index
  slide: StorySlideType,// Current slide data
  total: number         // Total number of slides
}
```

**Gebruik:**
```javascript
story_manager.addEventListener('slidechange', (event) => {
  const { index, prev_index, slide, total } = event.detail
  
  console.log(`Navigated from slide ${prev_index} to ${index}`)
  console.log(`Slide ${index + 1}/${total}: ${slide.title}`)
})
```

## Architectuur Principes

### 1. Single Responsibility
- **StoryManager** = Event source voor story navigatie
- **Settings** = Event source voor settings changes  
- **Glimmer** = Geen events, alleen orchestration

### 2. Duidelijke Event Eigenaarschap
```
StoryManager events → story_manager.addEventListener()
Settings events     → glimmer.settings.addEventListener()
```

### 3. Geen Manual Event Dispatch Nodig
De eerste `goto(0)` in de constructor zorgt automatisch voor de eerste event:

```typescript
constructor(glimmer: Glimmer, story: StoryType | string) {
  super()
  // ... setup
  
  this.goto(0) // ✅ Triggers eerste 'slidechange' event automatisch
}
```

Geen handmatige init event nodig in demo HTML!

## Migration Guide

### Van Oud naar Nieuw

```diff
- // Luister op glimmer.settings
- glimmer.settings.addEventListener('storySlideChange', (event) => {
-   const { current_slide, total_slides, slide } = event.detail
+ // Luister op story_manager
+ story_manager.addEventListener('slidechange', (event) => {
+   const { index, total, slide } = event.detail
  
-   btnPrev.disabled = current_slide === 0
+   btnPrev.disabled = index === 0
})

- // VERWIJDER handmatige init event
- glimmer.settings.dispatchEvent(new CustomEvent('storySlideChange', {
-   detail: { current_slide: 0, total_slides: story.slides.length, slide: story.slides[0] }
- }))
```

## Voordelen van Nieuwe Architectuur

1. **✅ Helder**: Story events komen van `story_manager`, niet van `settings`
2. **✅ Voorspelbaar**: Standaard EventTarget pattern (zoals DOM events)
3. **✅ Type-safe**: TypeScript weet dat StoryManager een EventTarget is
4. **✅ Testbaar**: Gemakkelijk te mocken en testen
5. **✅ Geen Manual Init**: Constructor triggert eerste event automatisch
6. **✅ Consistent**: Zelfde pattern als Settings (EventTarget)

## Testing

```typescript
it('should emit slidechange event', () => {
  const listener = vi.fn()
  story_manager.addEventListener('slidechange', listener)
  
  story_manager.goto(1)
  
  expect(listener).toHaveBeenCalled()
  const event_detail = listener.mock.calls[0][0].detail
  expect(event_detail.index).toBe(1)
  expect(event_detail.total).toBe(3)
})
```

## Checklist voor Nieuwe Features

Bij het toevoegen van nieuwe StoryManager functionaliteit:

- [ ] Dispatch `slidechange` event als slide index verandert
- [ ] Include alle relevante data in `event.detail`
- [ ] Update public getters als nieuwe state wordt toegevoegd
- [ ] Test events in unit tests
- [ ] Document nieuwe event detail fields

## Samenvatting

**Regel:** Elk object dat events emitted MOET een EventTarget zijn.

```
StoryManager extends EventTarget → emits 'slidechange'
Settings extends EventTarget     → emits 'update', 'environmentTextureLoaded'
Glimmer (geen events)           → orchestreert alleen
```

Deze architectuur is **helder, voorspelbaar en eenduidig**.
