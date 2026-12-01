import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AnimationMixer, Box3, BufferGeometry, Float32BufferAttribute, Line, Material, Mesh, MeshStandardMaterial, PerspectiveCamera, Points, Texture, TextureLoader, Vector3 } from 'three';
import type { Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointCloudPreview } from './point-cloud-preview';
import type { RealtimePointCloud } from '../hooks/use-point-cloud-generation';

export interface ViewportSceneProps {
  cloud: RealtimePointCloud | null;
  modelUrl: string | null;
  conceptImageDataUrl: string | null;
  modelTint: string;
  printing: boolean;
  reset: number;
  grid: boolean;
  onModelError: () => void;
  onPointCloudApplied: (version: number) => void;
  onPointCloudProgress: (count: number) => void;
}

const disposeModel = (root: Object3D) => {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Line || object instanceof Points)) return;
    geometries.add(object.geometry);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    list.forEach((material) => {
      materials.add(material);
      Object.values(material).forEach((value) => { if (value instanceof Texture) textures.add(value); });
    });
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
};

const normalizeModel = (scene: Object3D) => {
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene);
  const size = bounds.getSize(new Vector3());
  const extent = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(extent) || extent <= 0) throw new Error('模型不包含可预览的几何体');
  return { center: bounds.getCenter(new Vector3()).multiplyScalar(-1), scale: 3.4 / extent };
};

const applyPreviewMaterial = (scene: Object3D, tint: string) => {
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals();
    const apply = (material: Material) => {
      const next = material.clone();
      if (next instanceof MeshStandardMaterial && !next.map) {
        next.color.set(tint);
        next.roughness = 0.55;
        next.metalness = 0.12;
      }
      return next;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(apply) : apply(mesh.material);
  });
};

function LoadedModel({ url, tint, onError }: { url: string; tint: string; onError: () => void }) {
  const [resource, setResource] = useState<{ gltf: GLTF; normalization: { center: Vector3; scale: number } } | null>(null);
  const mixer = useMemo(() => (resource ? new AnimationMixer(resource.gltf.scene) : null), [resource]);
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  useEffect(() => {
    let disposed = false;
    let loaded: GLTF | null = null;
    new GLTFLoader().load(
      url,
      (gltf) => {
        if (disposed) {
          disposeModel(gltf.scene);
          return;
        }
        try {
          applyPreviewMaterial(gltf.scene, tint);
          const normalization = normalizeModel(gltf.scene);
          loaded = gltf;
          setResource({ gltf, normalization });
        } catch {
          disposeModel(gltf.scene);
          onError();
        }
      },
      undefined,
      () => { if (!disposed) onError(); },
    );
    return () => {
      disposed = true;
      if (loaded) disposeModel(loaded.scene);
    };
  }, [url, tint, onError]);

  useEffect(() => {
    if (!mixer || !resource) return;
    if (!reducedMotion) resource.gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(resource.gltf.scene);
    };
  }, [mixer, resource, reducedMotion]);

  useFrame((_, delta) => { if (mixer && !reducedMotion) mixer.update(Math.min(delta, 0.05)); });

  if (!resource) return null;
  return (
    <group scale={resource.normalization.scale}>
      <group position={resource.normalization.center}>
        <primitive object={resource.gltf.scene} />
      </group>
    </group>
  );
}

function ConceptPreview({ url }: { url: string }) {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    let disposed = false;
    const loaded = new TextureLoader().load(url, (item) => { if (!disposed) setTexture(item); });
    return () => {
      disposed = true;
      loaded.dispose();
    };
  }, [url]);

  if (!texture) return null;
  return (
    <group>
      <mesh>
        <planeGeometry args={[2.2, 2.2]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.03]}>
        <planeGeometry args={[2.3, 2.3]} />
        <meshBasicMaterial color="#5dd8cb" transparent opacity={0.12} />
      </mesh>
      <pointLight position={[0, 0, 0.5]} color="#79e2d5" intensity={0.9} distance={3} />
    </group>
  );
}

function WaitingCloud({ reducedMotion }: { reducedMotion: boolean }) {
  const points = useRef<Points>(null);
  const geometry = useMemo(() => {
    const count = 1800;
    const coordinates = new Float32Array(count * 3);
    // 固定低预算曲面，明确作为等待示意，不映射到任务进度。
    for (let index = 0; index < count; index += 1) {
      const angle = index * 2.39996323;
      const cross = (index / count) * Math.PI * 2 * 17;
      const radius = 1.45 + Math.cos(cross) * 0.4;
      coordinates.set([Math.cos(angle) * radius, Math.sin(cross) * 0.48, Math.sin(angle) * radius], index * 3);
    }
    return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(coordinates, 3));
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => {
    if (!points.current || reducedMotion) return;
    const time = clock.elapsedTime;
    points.current.rotation.set(0.22 + Math.sin(time * 0.25) * 0.06, time * 0.055, -0.2);
    points.current.scale.setScalar(1 + Math.sin(time * 0.7) * 0.025);
  });
  return (
    <points ref={points} geometry={geometry} position={[0, 0.55, 0]}>
      <pointsMaterial color="#cde880" size={0.018} transparent opacity={0.45} depthWrite={false} />
    </points>
  );
}

function SceneControls({ reset, onFailure }: { reset: number; onFailure: () => void }) {
  const { camera, gl, invalidate } = useThree();
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.position.set(4.5, 3.4, 7.5);
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(0, 0.8, 0);
    controls.minDistance = 2.5;
    controls.maxDistance = 18;
    controls.enablePan = false;
    controls.update();
    const changed = () => invalidate();
    controls.addEventListener('change', changed);
    invalidate();
    const lost = (event: Event) => { event.preventDefault(); onFailure(); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => {
      controls.removeEventListener('change', changed);
      controls.dispose();
      gl.domElement.removeEventListener('webglcontextlost', lost);
    };
  }, [camera, gl, invalidate, reset, onFailure]);
  return null;
}

function usePageVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

function SceneContents({ cloud, modelUrl, conceptImageDataUrl, modelTint, printing, reset, grid, onModelError, onPointCloudApplied, onPointCloudProgress }: ViewportSceneProps) {
  const visible = usePageVisible();
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [contextFailed, setContextFailed] = useState(false);
  useEffect(() => { setContextFailed(false); }, [modelUrl]);

  return (
    <Canvas
      camera={{ position: [4.5, 3.4, 7.5], fov: 40, near: 0.05, far: 100 }}
      dpr={[1, 1.5]}
      frameloop={!visible ? 'never' : reducedMotion ? 'demand' : 'always'}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => { gl.toneMappingExposure = 1.1; }}
      fallback={null}
    >
      <ambientLight intensity={1.6} />
      <hemisphereLight args={['#f4f6e6', '#35393c', 2]} />
      <directionalLight position={[3, 5, 4]} intensity={3} />
      <directionalLight position={[-4, 2, -2]} intensity={1.5} color="#dce8ff" />
      <group position={[0, 0.8, 0]}>
        {!contextFailed && cloud && (
          <PointCloudPreview
            cloud={cloud}
            visible
            printing={printing}
            onApplied={onPointCloudApplied}
            onProgress={onPointCloudProgress}
          />
        )}
        {!contextFailed && !cloud && modelUrl && (
          <LoadedModel url={modelUrl} tint={modelTint} onError={() => { setContextFailed(true); onModelError(); }} />
        )}
        {!contextFailed && !cloud && !modelUrl && conceptImageDataUrl && <ConceptPreview url={conceptImageDataUrl} />}
        {!contextFailed && !cloud && !modelUrl && !conceptImageDataUrl && <WaitingCloud reducedMotion={reducedMotion} />}
      </group>
      {grid && <gridHelper args={[30, 60, '#575b55', '#454943']} material-transparent material-opacity={0.35} position={[0, -1.35, 0]} />}
      <SceneControls reset={reset} onFailure={() => setContextFailed(true)} />
    </Canvas>
  );
}

export const ViewportScene = memo(SceneContents);
