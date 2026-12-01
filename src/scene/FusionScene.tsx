import { Canvas } from '@react-three/fiber'
import { Float, OrbitControls, Sparkles, useTexture } from '@react-three/drei'
import { memo, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { ItemKind } from '../features/fusion/fusion-store'
import { PointCloudPreview } from '../features/generation/components/point-cloud-preview'
import type { RealtimePointCloud } from '../features/generation/hooks/use-point-cloud-generation'

interface FusionSceneProps {
  leftItem: ItemKind
  rightItem: ItemKind
  isFusing: boolean
  conceptImageDataUrl: string | null
  modelUrl: string | null
  modelTint: string
  pointCloud: RealtimePointCloud | null
  onPointCloudApplied: (version: number) => void
  onPointCloudProgress: (count: number) => void
  onSelect: (side: 'left' | 'right', item: ItemKind) => void
}

function Platform({
  position,
  size = 1,
  active = false,
}: {
  position: [number, number, number]
  size?: number
  active?: boolean
}) {
  return (
    <group position={position} scale={size}>
      <mesh position={[0, -0.12, 0]}>
        <cylinderGeometry args={[1.45, 1.08, 0.34, 8]} />
        <meshStandardMaterial color="#263147" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[1.45, 1.45, 0.12, 64]} />
        <meshStandardMaterial
          color="#111b2d"
          metalness={0.65}
          roughness={0.22}
        />
      </mesh>
      <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.18, 0.025, 8, 80]} />
        <meshBasicMaterial color={active ? '#ffbd68' : '#4de9f7'} />
      </mesh>
      <mesh position={[0, 0.153, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.37, 0.012, 8, 80]} />
        <meshBasicMaterial color="#54dff4" transparent opacity={0.62} />
      </mesh>
      <mesh position={[0, -0.42, 0]}>
        <coneGeometry args={[0.52, 0.72, 6]} />
        <meshStandardMaterial color="#263147" metalness={0.7} roughness={0.3} />
      </mesh>
      <pointLight
        position={[0, 0.4, 0]}
        color={active ? '#ffb858' : '#35dcf4'}
        intensity={active ? 2.2 : 1.2}
        distance={3.5}
      />
    </group>
  )
}

function AlarmClock({ onClick }: { onClick: () => void }) {
  return (
    <group onClick={onClick}>
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.48, 32, 32]} />
        <meshStandardMaterial
          color="#c58230"
          metalness={0.78}
          roughness={0.24}
        />
      </mesh>
      <mesh position={[0, 0, 0.075]} scale={[0.84, 0.84, 0.36]}>
        <sphereGeometry args={[0.48, 32, 32]} />
        <meshStandardMaterial color="#f6e6c8" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.26]}>
        <circleGeometry args={[0.31, 48]} />
        <meshBasicMaterial color="#352618" />
      </mesh>
      <mesh position={[0, 0, 0.265]}>
        <circleGeometry args={[0.285, 48]} />
        <meshBasicMaterial color="#f5e6c8" />
      </mesh>
      {[0, 1, 2, 3].map((index) => (
        <mesh
          key={index}
          position={[0, 0, 0.28]}
          rotation={[0, 0, (index * Math.PI) / 2]}
        >
          <boxGeometry args={[0.018, 0.25, 0.012]} />
          <meshBasicMaterial color="#483421" />
        </mesh>
      ))}
      <mesh position={[0.05, 0.04, 0.3]} rotation={[0, 0, -0.58]}>
        <boxGeometry args={[0.018, 0.19, 0.015]} />
        <meshBasicMaterial color="#30251b" />
      </mesh>
      <mesh position={[-0.16, 0.42, 0]} rotation={[0, 0, -0.55]}>
        <sphereGeometry args={[0.19, 24, 24]} />
        <meshStandardMaterial color="#cf8c36" metalness={0.75} />
      </mesh>
      <mesh position={[0.16, 0.42, 0]} rotation={[0, 0, 0.55]}>
        <sphereGeometry args={[0.19, 24, 24]} />
        <meshStandardMaterial color="#cf8c36" metalness={0.75} />
      </mesh>
      <mesh position={[0, -0.54, 0]} rotation={[0, 0, 0.2]}>
        <boxGeometry args={[0.1, 0.26, 0.12]} />
        <meshStandardMaterial color="#bf7d2d" metalness={0.7} />
      </mesh>
    </group>
  )
}

function Sapling({
  onClick,
  mature = false,
}: {
  onClick: () => void
  mature?: boolean
}) {
  const leaves = useMemo(() => {
    const random = (seed: number) => {
      const value = Math.sin(seed * 9283.41) * 43758.5453
      return value - Math.floor(value)
    }
    return Array.from({ length: mature ? 48 : 17 }, (_, index) => {
      const angle = random(index + 2) * Math.PI * 2
      const radius = (0.12 + random(index + 90) * 0.5) * (mature ? 1.35 : 0.76)
      return {
        position: [
          Math.cos(angle) * radius,
          0.55 + random(index + 15) * (mature ? 1.35 : 0.6),
          Math.sin(angle) * radius,
        ] as [number, number, number],
        rotation: [
          random(index + 18) * 0.8,
          angle,
          random(index + 70) * 0.7,
        ] as [number, number, number],
        scale: 0.65 + random(index + 100) * 0.55,
      }
    })
  }, [mature])

  return (
    <group onClick={onClick}>
      <mesh position={[0, 0.58, 0]} rotation={[0, 0, -0.12]}>
        <cylinderGeometry args={[0.04, 0.105, mature ? 1.3 : 0.9, 9]} />
        <meshStandardMaterial color="#754b2f" roughness={0.92} />
      </mesh>
      {mature &&
        [0, 1, 2, 3].map((branch) => (
          <mesh
            key={branch}
            position={[
              Math.cos(branch * 1.6) * 0.32,
              0.92 + (branch % 2) * 0.2,
              Math.sin(branch * 1.6) * 0.32,
            ]}
            rotation={[0.4, branch * 1.6, -0.8]}
          >
            <cylinderGeometry args={[0.025, 0.065, 0.86, 7]} />
            <meshStandardMaterial color="#815534" roughness={0.9} />
          </mesh>
        ))}
      {leaves.map((leaf, index) => (
        <mesh
          key={index}
          position={leaf.position}
          rotation={leaf.rotation}
          scale={leaf.scale}
        >
          <sphereGeometry args={[0.22, 10, 8]} />
          <meshStandardMaterial
            color={
              index % 4 === 0
                ? '#bbce45'
                : index % 3 === 0
                  ? '#6d9d39'
                  : '#91b83e'
            }
            roughness={0.78}
          />
        </mesh>
      ))}
      <group position={[0, -0.1, 0]}>
        <mesh scale={[0.68, 0.3, 0.58]}>
          <sphereGeometry args={[0.65, 18, 14]} />
          <meshStandardMaterial color="#493a2e" roughness={1} />
        </mesh>
        {Array.from({ length: 12 }, (_, index) => (
          <mesh
            key={index}
            position={[Math.cos(index) * 0.46, -0.15, Math.sin(index) * 0.4]}
            rotation={[0, 0, Math.cos(index) * 0.22]}
          >
            <cylinderGeometry args={[0.012, 0.035, 0.36, 5]} />
            <meshStandardMaterial color="#68442e" roughness={1} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function FloatingRock({
  position,
  scale,
}: {
  position: [number, number, number]
  scale: number
}) {
  return (
    <Float speed={1.2} rotationIntensity={0.2} floatIntensity={0.25}>
      <mesh position={position} scale={scale} rotation={[0.4, 0.2, 0.1]}>
        <dodecahedronGeometry args={[0.35, 0]} />
        <meshStandardMaterial color="#4a5269" roughness={0.9} flatShading />
      </mesh>
    </Float>
  )
}

function CreationOrb() {
  return (
    <Float speed={0.8} rotationIntensity={0.12} floatIntensity={0.15}>
      <group position={[0, 1.75, -0.1]}>
        <mesh>
          <icosahedronGeometry args={[0.48, 1]} />
          <meshStandardMaterial color="#3eaaa7" emissive="#1a777a" emissiveIntensity={0.65} wireframe transparent opacity={0.68} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0.25, 0]}>
          <torusGeometry args={[0.7, 0.012, 8, 80]} />
          <meshBasicMaterial color="#87ebdd" transparent opacity={0.72} />
        </mesh>
        <mesh rotation={[0.25, 0, Math.PI / 2]}>
          <torusGeometry args={[0.86, 0.008, 8, 80]} />
          <meshBasicMaterial color="#edc981" transparent opacity={0.5} />
        </mesh>
        <pointLight color="#51d7d1" intensity={1.7} distance={3} />
      </group>
    </Float>
  )
}

function GeneratedModel({ url, tint, onReady }: { url: string; tint: string; onReady: () => void }) {
  const [model, setModel] = useState<{ object: THREE.Group; scale: number } | null>(null)

  useEffect(() => {
    let disposed = false
    let prepared: THREE.Group | null = null
    const loader = new GLTFLoader()
    loader.load(
      url,
      (gltf) => {
        if (disposed) return
        const clone = gltf.scene.clone(true)
        const box = new THREE.Box3().setFromObject(clone)
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        const maxDimension = Math.max(size.x, size.y, size.z) || 1
        clone.traverse((object) => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh) return
          if (!mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals()
          const applyMaterial = (material: THREE.Material) => {
            const next = material.clone()
            // 当前几何模型没有烘焙贴图，用概念图主色生成可辨认的预览材质。
            if (next instanceof THREE.MeshStandardMaterial && !next.map) {
              next.color.set(tint)
              next.roughness = 0.55
              next.metalness = 0.12
            }
            return next
          }
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(applyMaterial)
            : applyMaterial(mesh.material)
        })
        clone.position.copy(center).negate()
        prepared = clone
        setModel({ object: clone, scale: 2.4 / maxDimension })
        onReady()
      },
      undefined,
      () => {
        if (!disposed) setModel(null)
      },
    )
    return () => {
      disposed = true
      if (prepared) {
        prepared.traverse((object) => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh) return
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          materials.forEach((material) => material.dispose())
        })
      }
    }
  }, [url, tint, onReady])

  if (!model) return null
  return (
    <Float speed={0.8} rotationIntensity={0.06} floatIntensity={0.15}>
      <group position={[0, 1.75, -0.1]} scale={model.scale}>
        <primitive object={model.object} />
      </group>
    </Float>
  )
}

function ConceptImagePreview({ imageDataUrl }: { imageDataUrl: string }) {
  const texture = useTexture(imageDataUrl)
  return (
    <group position={[0, 1.75, -0.1]}>
      <mesh>
        <planeGeometry args={[1.7, 1.7]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.035]}>
        <planeGeometry args={[1.78, 1.78]} />
        <meshBasicMaterial color="#5dd8cb" transparent opacity={0.12} />
      </mesh>
      <pointLight position={[0, 0, 0.4]} color="#79e2d5" intensity={0.8} distance={3} />
    </group>
  )
}

function SceneContents({
  leftItem,
  rightItem,
  isFusing,
  conceptImageDataUrl,
  modelUrl,
  modelTint,
  pointCloud,
  onPointCloudApplied,
  onPointCloudProgress,
  onSelect,
}: FusionSceneProps) {
  const [modelReady, setModelReady] = useState(false)
  const handleModelReady = useCallback(() => setModelReady(true), [])

  useEffect(() => {
    setModelReady(false)
  }, [modelUrl])

  return (
    <>
      <color attach="background" args={['#080d1d']} />
      <fog attach="fog" args={['#0b1427', 9, 20]} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 7, 4]} intensity={2.4} color="#ffe1a8" />
      <directionalLight
        position={[-5, 3, -2]}
        intensity={1.5}
        color="#38c9f3"
      />
      <pointLight
        position={[0, 4, 0]}
        intensity={isFusing ? 8 : 3.2}
        color="#ffc767"
        distance={10}
      />
      <Sparkles
        count={150}
        scale={[15, 8, 10]}
        size={2.4}
        speed={0.25}
        color="#75dffc"
      />
      <Sparkles
        count={45}
        scale={[8, 5, 5]}
        size={3.2}
        speed={0.18}
        color="#f3b964"
      />
      <Platform position={[-3.25, -1.3, 0]} size={0.72} />
      <Platform position={[0, -1.25, 0]} size={1.12} active={isFusing} />
      <Platform position={[3.25, -1.3, 0]} size={0.72} />
      <Float speed={1.3} rotationIntensity={0.06} floatIntensity={0.16}>
        <group position={[-3.25, 0.42, 0]} scale={0.9}>
          {leftItem === 'clock' ? (
            <AlarmClock onClick={() => onSelect('left', 'sapling')} />
          ) : leftItem === 'sapling' ? (
            <Sapling onClick={() => onSelect('left', 'clock')} />
          ) : null}
        </group>
      </Float>
      <Float speed={0.8} rotationIntensity={0.04} floatIntensity={0.14}>
        <group position={[3.25, 0.05, 0]} scale={0.68}>
          {rightItem === 'sapling' ? (
            <Sapling onClick={() => onSelect('right', 'clock')} />
          ) : rightItem === 'clock' ? (
            <AlarmClock onClick={() => onSelect('right', 'sapling')} />
          ) : null}
        </group>
      </Float>
      {modelUrl ? (
        <>
          {!modelReady && pointCloud && (
            <group position={[0, 1.75, -0.1]}>
              <PointCloudPreview
                cloud={pointCloud}
                visible
                printing={isFusing}
                onApplied={onPointCloudApplied}
                onProgress={onPointCloudProgress}
              />
            </group>
          )}
          {!modelReady && !pointCloud && conceptImageDataUrl && (
            <ConceptImagePreview imageDataUrl={conceptImageDataUrl} />
          )}
          <Suspense fallback={null}>
            <GeneratedModel url={modelUrl} tint={modelTint} onReady={handleModelReady} />
          </Suspense>
        </>
      ) : pointCloud ? (
        <group position={[0, 1.75, -0.1]}>
          <PointCloudPreview
            cloud={pointCloud}
            visible
            printing={isFusing}
            onApplied={onPointCloudApplied}
            onProgress={onPointCloudProgress}
          />
        </group>
      ) : conceptImageDataUrl ? (
        <ConceptImagePreview imageDataUrl={conceptImageDataUrl} />
      ) : (
        <CreationOrb />
      )}
      <FloatingRock position={[-5.5, 0.7, -1.4]} scale={1.2} />
      <FloatingRock position={[5.3, -0.2, -1.8]} scale={0.85} />
      <FloatingRock position={[1.7, 3.3, -2]} scale={0.55} />
      <mesh position={[0, -2.65, -2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#0a1122" roughness={0.7} metalness={0.2} />
      </mesh>
      <OrbitControls
        enablePan={false}
        minDistance={8}
        maxDistance={14}
        minPolarAngle={Math.PI * 0.29}
        maxPolarAngle={Math.PI * 0.49}
        target={[0, 0.5, 0]}
      />
    </>
  )
}

function usePageVisible() {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}

export const FusionScene = memo(function FusionScene(props: FusionSceneProps) {
  const visible = usePageVisible()
  return (
    <Canvas
      camera={{ position: [0, 3.6, 11.8], fov: 38 }}
      dpr={[1, 1.5]}
      frameloop={visible ? 'always' : 'never'}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.15
      }}
    >
      <Suspense fallback={null}>
        <SceneContents {...props} />
      </Suspense>
    </Canvas>
  )
})
