import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment";

export class Viewer {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private container: HTMLElement;
  private dracoLoader: DRACOLoader;

  constructor(container: HTMLElement) {
    this.container = container;
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath("examples/jsm/libs/draco/gltf/");

    // Initialize Scene
    this.scene = new THREE.Scene();

    // Initialize Camera
    const aspectRatio = container.clientWidth / container.clientHeight;
    this.camera = new THREE.PerspectiveCamera(75, aspectRatio, 0.1, 1000);
    this.camera.position.set(0, 2, 5);

    // Initialize Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    container.appendChild(this.renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);

    this.scene.background = new THREE.Color(0xdeebed);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
    ).texture;

    // Add OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    // Add Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(5, 10, 7.5);
    this.scene.add(directionalLight);

    // Handle Resize
    window.addEventListener("resize", this.onWindowResize);

    // Start Rendering Loop
    this.animate();
  }

  private onWindowResize = () => {
    const aspectRatio =
      this.container.clientWidth / this.container.clientHeight;
    this.camera.aspect = aspectRatio;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight,
    );
  };

  private animate = () => {
    requestAnimationFrame(this.animate);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public loadGLTF(url: string) {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        this.scene.add(gltf.scene);
      },
      (progress) => {
        console.log(`Loading: ${(progress.loaded / progress.total) * 100}%`);
      },
      (error) => {
        console.error("Error loading GLTF model:", error);
      },
    );
  }

  public frameCameraToModel(model: THREE.Object3D) {
    // Compute the bounding box of the model
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    // Fit the camera to the bounding box size
    const maxDim = Math.max(size.x, size.y, size.z);
    const fov = this.camera.fov * (Math.PI / 180);
    const cameraDistance = maxDim / (2 * Math.tan(fov / 2));

    // Set camera position to frame the model
    this.camera.position.set(
      center.x,
      center.y + size.y * 0.5, // Slightly above the model
      center.z + cameraDistance,
    );
    this.camera.lookAt(center);

    // Update OrbitControls target to center of the model
    this.controls.target.copy(center);
    this.controls.update();
  }
}
