# Glimmer Examples

Interactive demos showcasing Glimmer features.

## Story Authoring

- **story-authoring-demo.html** - Full story editor with anchor management
- **story-demo.html** - Complete story playback demo
- **story-demo-clean.html** - Minimal story demo without UI controls
- **story-demo-dev.html** - Development version with debugging tools

## Section Box

- **section-box-demo.html** - Interactive section box with edit mode, shows how to:
  - Fit section box to model bounds
  - Apply live clipping planes with filled section caps
  - Enter edit mode and drag box faces
  - Handle orbit controls integration

- **section-box-test.html** - Clipping verification with simple geometries
  - Tests cube and sphere sectioning
  - Verifies plane derivation and cap triangulation
  - Useful for debugging section issues

- **clipping-section-box-demo.html** - Live clipping demo
  - Same test scene, with clipping planes
  - Originals stay visible, caps fill the cut faces

## 3D Annotation

- **3d-annotation-edit-mode-demo.html** - Edit mode for 3D annotations

## Development

All examples use Vite dev server:

```bash
npm run dev
# Open http://localhost:5173/examples/your-demo.html
```

Then open:

- Presentation Mode: http://localhost:5173/examples/story-demo.html
- Authoring Mode: http://localhost:5173/examples/story-authoring-demo.html
- 3D Annotation Edit Mode: http://localhost:5173/examples/3d-annotation-edit-mode-demo.html
- Section Box Demo: http://localhost:5173/examples/section-box-demo.html

### Option 2: Static File Server

```bash
# First build the library
npm run build

# Then serve with any static server
npx serve .
```

## Available Demos

### 📖 Story Demo (`story-demo.html`)

**Presentation mode** - Navigate through pre-built story slides

Features:

- Keyboard navigation (← → Home keys)
- Button controls (Previous/Next/Home)
- 2D HTML annotations
- 3D sprite labels
- Camera transitions
- Environment changes per slide

### 📝 Story Authoring Demo (`story-authoring-demo.html`)

**Authoring mode** - Create and edit story slides interactively

Features:

- **Capture State** - Save current camera position and settings as new slide
- **Edit Slides** - Update slide titles and metadata
- **Delete Slides** - Remove slides with confirmation
- **Reorder Support** - Manage slide sequence
- **Export JSON** - View and copy story data
- **Download** - Save story as JSON file
- **Live Preview** - See changes in real-time

#### Authoring Workflow:

1. Navigate the 3D scene using mouse/trackpad
2. Position camera to desired viewpoint
3. Click "📸 Capture Current State"
4. Enter slide title when prompted
5. Repeat to build your story
6. Click "💾 Download JSON" to save

### 🎯 3D Annotation Edit Mode Demo (`3d-annotation-edit-mode-demo.html`)

**Edit mode** - Create and manage 3D annotation anchors on models

Features:

- **Viewer/Edit Mode Toggle** - Switch between navigation and editing
- **3D Cursor** - Visual surface position indicator with color feedback
- **Anchor Markers** - Place, select, and manage markers on 3D models
- **Marker States** - Orange (default), Yellow (hover), Green (selected)
- **Click to Place** - Add markers at cursor position
- **Raycasting** - Select and interact with existing markers
- **Keyboard Shortcuts** - E (toggle mode), C (cursor), A (add), Delete (remove)
- **Live Stats** - Display cursor position and selected marker

#### Edit Mode Workflow:

1. Click "✏️ Edit" mode button
2. Enable 3D cursor (shows green sphere on models)
3. Click on a model surface to place an anchor marker
4. Click markers to select them (turns green)
5. Press Delete to remove selected marker
6. Toggle back to "👁️ Viewer" mode to hide markers

### 🔪 Section Box Demo (`section-box-demo.html`)

**Section cutting** - Interactive architectural section box for 3D models

Features:

- **Interactive Section Box** - Bounding box with 6 draggable faces
- **Clipping Planes** - GPU clipping, original geometry stays intact
- **Section Caps** - Orange triangulated fill on every cut face
- **Edit Mode** - Toggle interactive face dragging
- **Live Preview** - Real-time update while dragging
- **Model Fitting** - Auto-fit section box to model bounds
- **Section Persistence** - Save section box state to story slides

#### Section Box Workflow:

1. Click "Apply Section Cut" for live clipping + caps
2. Click "Enter Edit Mode" and drag the box faces
3. View the sectioned model with filled cut faces
4. Click "Clear Section" to restore the full model
5. Section box state can be saved per story slide

### 🧹 Story Demo (Clean) (`story-demo-clean.html`)

Minimal UI version for embedding

### 🔧 Story Demo (Dev) (`story-demo-dev.html`)

Development version with debug info

## Story JSON Format

Stories are defined in JSON with this structure:

```json
{
  "version": "1.0.0",
  "title": "Story Title",
  "description": "Story description",
  "slides": [
    {
      "id": "unique-slide-id",
      "title": "Slide Title",
      "settings": {
        "environment": { "type": "sky", "transparent": false },
        "models": []
      },
      "camera": {
        "position": [x, y, z],
        "target": [x, y, z]
      },
      "annotations": [
        {
          "type": "2d",
          "position": [x%, y%, 0],
          "content": "<h2>HTML content</h2>"
        }
      ]
    }
  ]
}
```

See `demo-story.json` for a complete example.

## Development Tips

### Creating Custom Stories

1. **Start with authoring demo**

   ```bash
   npm run dev
   # Open: http://localhost:5173/examples/story-authoring-demo.html
   ```

2. **Capture slides interactively**
   - Navigate scene with mouse
   - Click "Capture Current State" for each viewpoint
   - Download JSON when done

3. **Refine in code editor**
   - Add annotations (HTML overlays or 3D labels)
   - Adjust camera positions
   - Configure environment settings

4. **Test in presentation mode**
   - Load JSON in story-demo.html
   - Navigate with keyboard/buttons
   - Verify transitions

### Embedding in Your App

```html
<script type="module">
  import { Glimmer, StoryManager } from '@maucworks/glimmer'

  const container = document.getElementById('viewer')
  const glimmer = new Glimmer(container, {})
  await glimmer.initialize()

  // Fetch story data
  const response = await fetch('/path/to/story.json')
  const story = await response.json()

  // Create story manager
  const story_manager = new StoryManager(glimmer, story)

  // Navigation
  story_manager.next()
  story_manager.prev()
  story_manager.goto(2)

  // Listen to events
  story_manager.addEventListener('slidechange', (e) => {
    console.log('Now on slide:', e.detail.index)
  })
</script>
```

## File Structure

```
examples/
├── README.md                      # This file
├── demo-story.json                # Example story data
├── story-demo.html                # Presentation mode
├── story-authoring-demo.html      # Authoring mode
├── 3d-annotation-edit-mode-demo.html  # Annotation editing
├── section-box-demo.html          # Section box cutting
├── story-demo-clean.html          # Minimal UI
└── story-demo-dev.html            # Development version
```

## Troubleshooting

### Demo shows blank screen

- Ensure you've run `npm run build` first
- Check browser console for errors
- Verify `dist/glimmer.js` exists (should be symlink to `dist/vite/glimmer.mjs`)

### "Cannot find module" error

```bash
# Rebuild the library
npm run build

# Create symlink if missing
cd dist
ln -sf vite/glimmer.mjs glimmer.js
```

### Authoring demo doesn't save slides

- Authoring happens in-memory only
- Use "Download JSON" to persist
- Or implement backend sync (see STORY_UI_STRATEGY.md)

## Learn More

- [Story Event Architecture](../STORY_EVENT_ARCHITECTURE.md)
- [Story Authoring Strategy](../STORY_UI_STRATEGY.md)
- [Architecture Review](../ARCHITECTURE_REVIEW.md)
- [Main README](../README.md)
