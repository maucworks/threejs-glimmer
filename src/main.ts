import './style/main.scss';
import { Viewer } from './viewer/Viewer';

const container = document.getElementById('app') as HTMLElement;

// Initialize Viewer
const viewer = new Viewer(container);

// Load a GLTF Model
// viewer.loadGLTF('/path/to/your/model.gltf');
