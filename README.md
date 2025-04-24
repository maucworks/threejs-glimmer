# glimmer
# Glimmer: A Three.js-Based 3D Viewer

![Glimmer Logo](https://via.placeholder.com/250x100?text=Glimmer)  
*A lightweight and extensible 3D viewer built with Three.js.*

---

Glimmer is a modern, interactive 3D viewer designed for seamless integration into web applications. It leverages the powerful Three.js library to render and interact with 3D models, making it perfect for viewing glTF models, customizing visuals, and exploring complex 3D objects.

## Features

- **Model Loading:** Supports loading glTF models with optional edge decorations.
- **Interactive Controls:** Includes `OrbitControls` for smooth camera manipulation.
- **High-Quality Shadows:** Configurable shadows with `PCFSoftShadowMap` for realistic lighting.
- **Framing and Camera Orbit:** Automatically frame models or animate the camera in an orbital path.
- **Edge Decorations:** Highlight model edges with threshold and conditional edge visualization.
- **Responsive Design:** Automatically adjusts to container and window resizing.

## Installation

To use Glimmer in your project, clone the repository and install the dependencies:

```bash
git clone https://github.com/sanderboer/glimmer.git
cd glimmer
npm install
```

## Usage

### Basic Example

Here’s how to set up Glimmer in your web application:

```typescript
import { Viewer } from "./viewer/viewer";

const container = document.getElementById("app")!;
const viewer = new Viewer(container, {
  backgroundColor: 0x222222,
  enableShadows: true,
});

// Load a model
const res = await viewer.add_gltf("/path/to/your/model.glb", true);

// Frame the loaded object
viewer.frame_object(res.model, 1.2, 10);

// Start camera orbit animation
viewer.start_camera_orbit_animation(20, true);
```

### ViewerOptions

You can customize the viewer by passing options to the `Viewer` constructor:

| Option              | Type    | Default      | Description                                                                 |
|---------------------|---------|--------------|-----------------------------------------------------------------------------|
| `backgroundColor`   | `number`| `0xdeebed`   | The background color of the scene.                                         |
| `exposure`          | `number`| `1.0`        | Exposure for tone mapping.                                                 |
| `enableShadows`     | `boolean`| `true`      | Toggle shadow mapping for enhanced realism.                                |

### Model Loading

To load a glTF model:

```typescript
const res = await viewer.add_gltf("/path/to/model.glb", true);
console.log("Loaded Model:", res);
```

The `add_gltf` method returns a `LoadedModel` object containing:
- **`model`**: The root `THREE.Group` of the loaded model.
- **`edges`**: Optional edge decorations as `LineSegments2`, or `null` if not created.

### Framing Objects

Automatically frame the camera to fit a model:

```typescript
viewer.frame_object(model, 1.2, 15);
```
- `fit_offset`: Controls how much empty space to leave around the object (default `1.2`).
- `height_offset`: Adjusts the camera's height relative to the model (default `1.0`).

## Advanced Features

### Shadow Configuration

Glimmer provides high-quality shadows with adjustable shadow camera frustums:
```typescript
this.sun.shadow.mapSize.set(4096, 4096); // High-resolution shadows
this.sun.shadow.bias = -0.001;           // Fine-tune shadow bias
```

### Edge Decorations

Add edge decorations to highlight model geometry:
```typescript
const edges = EdgeDecorator.thresholdEdges(mesh, 55, 0x000000, 1);
```

### Responsive Design

Glimmer automatically resizes the renderer and camera when the container size changes:
```typescript
window.addEventListener("resize", () => viewer.onWindowResize());
```

## Development

### Setting Up the Development Environment

1. Clone the repository:
   ```bash
   git clone https://github.com/sanderboer/glimmer.git
   cd glimmer
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to `http://localhost:3000`.

### Building for Production

To create a production build:
```bash
npm run build
```

The output will be available in the `dist/` directory.

## Contributing

Contributions are welcome! If you have ideas for features, improvements, or bug fixes, feel free to open an issue or a pull request.

### Steps to Contribute

1. Fork the repository.
2. Create a new branch for your feature or bug fix.
3. Commit your changes and push the branch.
4. Open a pull request and describe your changes.

## Roadmap

- [ ] Add support for additional 3D model formats.
- [ ] Implement cascaded shadow maps for large scenes.
- [ ] Add support for texture baking.
- [ ] Optimize performance for mobile devices.


## Acknowledgments

- Built with [Three.js](https://threejs.org/).
- Inspired by modern 3D viewers and visualizers.

---

Happy visualizing with **Glimmer**! ✨
