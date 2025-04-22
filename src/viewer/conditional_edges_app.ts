import * as THREE from "three";
import * as dat from "dat.gui";
import { Viewer } from "./viewer";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import * as BufferGeometryUtils from "three/examples/jsm/utils/BufferGeometryUtils";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial";
import { OutsideEdgesGeometry } from "./conditional_lines/outside_edges_geometry";
import { ConditionalEdgesGeometry } from "./conditional_lines/conditional_edges_geometry";
import { ConditionalEdgesShader } from "./conditional_lines/conditional_edges_shader";
import { ConditionalLineSegmentsGeometry } from "./conditional_lines/conditional_line_segments_geometry";
import { ConditionalLineMaterial } from "./conditional_lines/conditional_line_material";
import { ColoredShadowMaterial } from "./conditional_lines/colored_shadow_material";

interface Params {
  colors: "LIGHT" | "DARK" | "CUSTOM";
  backgroundColor: string;
  modelColor: string;
  lineColor: string;
  shadowColor: string;
  lit: boolean;
  opacity: number;
  threshold: number;
  display: "THRESHOLD_EDGES" | "NORMAL_EDGES" | "NONE";
  displayConditionalEdges: boolean;
  thickness: number;
  useThickLines: boolean;
  model: string;
  randomize: () => void;
}

export class ConditionalEdgesApp {
  private viewer: Viewer;
  private gui: dat.GUI;
  private params: Params;
  private models: Record<string, THREE.Object3D> = {};
  private originalModel: THREE.Object3D | null = null;
  private backgroundModel: THREE.Object3D | null = null;
  private shadowModel: THREE.Object3D | null = null;
  private depthModel: THREE.Object3D | null = null;
  private edgesModel: THREE.Object3D | null = null;
  private conditionalModel: THREE.Object3D | null = null;
  private floor: THREE.Mesh;

  constructor(container: HTMLElement) {
    // 1) set up viewer (scene, camera, lights, controls)
    this.viewer = new Viewer(container);

    // 2) initial params
    this.params = {
      colors: "LIGHT",
      backgroundColor: "#0d2a28",
      modelColor: "#0d2a28",
      lineColor: "#ffb400",
      shadowColor: "#44491f",
      lit: false,
      opacity: 0.85,
      threshold: 40,
      display: "THRESHOLD_EDGES",
      displayConditionalEdges: true,
      thickness: 1,
      useThickLines: false,
      model: "HELMET",
      randomize: () => this.randomizeColors(),
    };

    // 3) add a floor
    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(),
      new THREE.ShadowMaterial({
        color: 0xb0bec5,
        opacity: 0.25,
        transparent: true,
      }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.scale.setScalar(20);
    this.floor.receiveShadow = true;
    this.viewer["scene"].add(this.floor);

    // 4) build GUI
    this.initGui();

    // 5) prepare simple models
    this.models.CYLINDER = this.makeCylinder();
    this.loadGltfModel("./test.glb");

    // 6) start our own render loop
    this.animate();
  }

  private makeCylinder(): THREE.Group {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.5, 100),
      new THREE.MeshStandardMaterial(),
    );
    mesh.geometry.computeBoundingBox();
    mesh.castShadow = true;
    group.add(mesh);
    this.models.CYLINDER = group;
    return group;
  }

  private loadGltfModel(url: string) {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const merged = this.mergeObject(gltf.scene);
        merged.children[0].geometry.computeBoundingBox();
        merged.children[0].castShadow = true;
        this.models.HELMET = merged;
        this.updateModel();
      },
      undefined,
      (err) => console.error("GLTF load error", err),
    );
  }

  private mergeObject(obj: THREE.Object3D): THREE.Group {
    obj.updateMatrixWorld(true);
    const geoms: THREE.BufferGeometry[] = [];
    obj.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const m = c as THREE.Mesh;
        const g = m.geometry.clone().toNonIndexed();
        // strip all but position & normal
        for (const key in g.attributes) {
          if (key !== "position" && key !== "normal") g.deleteAttribute(key);
        }
        g.applyMatrix4(m.matrixWorld);
        geoms.push(g);
      }
    });
    const merged = BufferGeometryUtils.mergeGeometries(geoms, false)!;
    BufferGeometryUtils.mergeVertices(merged).center();
    return new THREE.Group().add(new THREE.Mesh(merged));
  }

  private updateModel() {
    this.originalModel = this.models[this.params.model] || null;
    this.initEdgesModel();
    this.initBackgroundModel();
    this.initConditionalModel();
  }

  private initBackgroundModel() {
    const scene = this.viewer["scene"];
    // dispose old
    [this.backgroundModel, this.shadowModel, this.depthModel].forEach((m) => {
      if (m) {
        m.parent?.remove(m);
        m.traverse((c) => c.dispose && (c as any).material?.dispose());
      }
    });
    if (!this.originalModel) return;
    // flat background
    this.backgroundModel = this.originalModel.clone();
    this.backgroundModel.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mat = new THREE.MeshBasicMaterial({
          color: this.params.modelColor,
        });
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
        (c as THREE.Mesh).material = mat;
        c.renderOrder = 2;
      }
    });
    scene.add(this.backgroundModel);

    // shadow pass
    this.shadowModel = this.originalModel.clone();
    this.shadowModel.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mat = new ColoredShadowMaterial({
          color: this.params.modelColor,
          shininess: 1,
        });
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
        (c as THREE.Mesh).material = mat;
        (c as THREE.Mesh).receiveShadow = true;
        c.renderOrder = 2;
      }
    });
    scene.add(this.shadowModel);

    // depth mask
    this.depthModel = this.originalModel.clone();
    this.depthModel.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mat = new THREE.MeshBasicMaterial({
          color: this.params.modelColor,
        });
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
        mat.colorWrite = false;
        (c as THREE.Mesh).material = mat;
        c.renderOrder = 1;
      }
    });
    scene.add(this.depthModel);
  }
  // ... other imports and class setup above ...

  private initEdgesModel() {
    const scene = this.viewer["scene"];
    if (this.edgesModel) {
      this.edgesModel.parent?.remove(this.edgesModel);
      this.edgesModel.traverse((c) => (c as any).material?.dispose());
    }
    if (!this.originalModel) return;

    this.edgesModel = this.originalModel.clone();
    scene.add(this.edgesModel);

    if (this.params.display === "NONE") {
      this.edgesModel.visible = false;
      return;
    }

    this.edgesModel.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mesh = c as THREE.Mesh;
        const parent = mesh.parent!;
        const geo = mesh.geometry.clone();
        let lineGeom: THREE.BufferGeometry;

        if (this.params.display === "THRESHOLD_EDGES") {
          lineGeom = new THREE.EdgesGeometry(geo, this.params.threshold);
        } else {
          geo.deleteAttribute("uv");
          geo.deleteAttribute("uv2");
          lineGeom = new OutsideEdgesGeometry(
            BufferGeometryUtils.mergeVertices(geo, 1e-3),
          );
        }

        const line = new THREE.LineSegments(
          lineGeom,
          new THREE.LineBasicMaterial({ color: this.params.lineColor }),
        );
        // COPY transforms instead of reassigning the read‑only properties:
        line.position.copy(mesh.position);
        line.scale.copy(mesh.scale);
        line.rotation.copy(mesh.rotation);

        const thick = new LineSegments2(
          new LineSegmentsGeometry().fromEdgesGeometry(lineGeom),
          new LineMaterial({ color: this.params.lineColor, linewidth: 3 }),
        );
        thick.position.copy(mesh.position);
        thick.scale.copy(mesh.scale);
        thick.rotation.copy(mesh.rotation);

        parent.remove(mesh);
        parent.add(line, thick);
      }
    });
  }

  private initConditionalModel() {
    const scene = this.viewer["scene"];
    if (this.conditionalModel) {
      this.conditionalModel.parent?.remove(this.conditionalModel);
      this.conditionalModel.traverse((c) => (c as any).material?.dispose());
    }
    if (!this.originalModel) return;

    this.conditionalModel = this.originalModel.clone();
    scene.add(this.conditionalModel);
    this.conditionalModel.visible = this.params.displayConditionalEdges;

    this.conditionalModel.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mesh = c as THREE.Mesh;
        const merged = mesh.geometry.clone();
        for (const key in merged.attributes) {
          if (key !== "position") merged.deleteAttribute(key);
        }

        const lineGeom = new ConditionalEdgesGeometry(
          BufferGeometryUtils.mergeVertices(merged),
        );
        const mat = new THREE.ShaderMaterial(ConditionalEdgesShader);
        mat.uniforms.diffuse.value.set(this.params.lineColor);

        const line = new THREE.LineSegments(lineGeom, mat);
        // COPY transforms instead of reassigning:
        line.position.copy(mesh.position);
        line.scale.copy(mesh.scale);
        line.rotation.copy(mesh.rotation);

        const thick = new LineSegments2(
          new ConditionalLineSegmentsGeometry().fromConditionalEdgesGeometry(
            lineGeom,
          ),
          new ConditionalLineMaterial({
            color: this.params.lineColor,
            linewidth: 2,
          }),
        );
        thick.position.copy(mesh.position);
        thick.scale.copy(mesh.scale);
        thick.rotation.copy(mesh.rotation);

        mesh.parent!.remove(mesh);
        mesh.parent!.add(line, thick);
      }
    });
  }

  // ... rest of the class ...
  private randomizeColors() {
    const c1 = new THREE.Color().setHSL(
      Math.random(),
      Math.random() * 0.2 + 0.8,
      Math.random() * 0.2 + 0.4,
    );
    const c2 = new THREE.Color().setHSL(
      (c1.getHSL({ h: 0, s: 0, l: 0 }).h + 0.35 + Math.random() * 0.3) % 1,
      0.5,
      1.0 - c1.getHSL({ h: 0, s: 0, l: 0 }).l,
    );
    this.params.lineColor = `#${c1.getHexString()}`;
    this.params.backgroundColor = `#${c2.getHexString()}`;
    this.params.shadowColor = `#${c1.lerp(c2, 0.7).getHexString()}`;
    this.params.modelColor = this.params.backgroundColor;
    this.params.colors = "CUSTOM";
    this.initGui();
  }

  private initGui() {
    this.gui?.destroy();
    this.gui = new dat.GUI({ width: 300 });
    this.gui.add(this.params, "colors", ["LIGHT", "DARK", "CUSTOM"]);
    this.gui.addColor(this.params, "backgroundColor");
    this.gui.addColor(this.params, "modelColor");
    this.gui.addColor(this.params, "lineColor");
    this.gui.addColor(this.params, "shadowColor");
    this.gui.add(this.params, "randomize");
    const mF = this.gui.addFolder("model");
    mF.add(this.params, "model", Object.keys(this.models)).onChange(() =>
      this.updateModel(),
    );
    mF.add(this.params, "opacity", 0, 1, 0.01);
    mF.add(this.params, "lit");
    mF.open();
    const eF = this.gui.addFolder("conditional lines");
    eF.add(this.params, "threshold", 0, 120).onChange(() =>
      this.initEdgesModel(),
    );
    eF.add(this.params, "display", [
      "THRESHOLD_EDGES",
      "NORMAL_EDGES",
      "NONE",
    ]).onChange(() => this.initEdgesModel());
    eF.add(this.params, "displayConditionalEdges");
    eF.add(this.params, "useThickLines");
    eF.add(this.params, "thickness", 0, 5);
    eF.open();
  }

  private animate = () => {
    requestAnimationFrame(this.animate);
    // sync floor to model
    if (this.originalModel) {
      const bbox = new THREE.Box3().setFromObject(this.originalModel);
      this.floor.position.y = bbox.min.y;
    }
    // update visibility & colors per frame
    [this.edgesModel, this.conditionalModel].forEach((root) => {
      root?.traverse((c) => {
        const mat = (c as any).material;
        if (!mat) return;
        if ("resolution" in mat) {
          this.viewer["renderer"].getSize(mat.resolution);
          mat.resolution.multiplyScalar(window.devicePixelRatio);
          mat.linewidth = this.params.thickness;
        }
        if (c instanceof LineSegments2) {
          c.visible = this.params.useThickLines;
        } else if (c instanceof THREE.LineSegments) {
          c.visible = !this.params.useThickLines;
        }
        if (mat.uniforms?.diffuse) {
          mat.uniforms.diffuse.value.set(this.params.lineColor);
        } else if (mat.color) {
          mat.color.set(this.params.lineColor);
        }
      });
    });
    // update background & shadow
    if (this.backgroundModel) this.backgroundModel.visible = !this.params.lit;
    if (this.shadowModel) this.shadowModel.visible = this.params.lit;
    this.viewer["scene"].background.set(this.params.backgroundColor);
    this.floor.material.color.set(this.params.shadowColor);
    this.floor.material.opacity = this.params.opacity;

    // render
    this.viewer["controls"].update();
    this.viewer["renderer"].render(this.viewer["scene"], this.viewer["camera"]);
  };
}
