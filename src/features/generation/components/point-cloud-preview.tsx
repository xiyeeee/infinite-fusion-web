import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Group, Points, PointsMaterial, Vector3 } from 'three';
import { matchPointCloud, POINT_CLOUD_MOVE_SECONDS } from '../lib/point-cloud-matching';
import { PointCloudWorkers } from './point-cloud-workers';
import type { CloudTransition } from '../lib/point-cloud-matching';
import type { RealtimePointCloud } from '../hooks/use-point-cloud-generation';

interface PointCloudLayer {
  taskId: string;
  version: number;
  points: Points<BufferGeometry, PointsMaterial>;
  cursor: number;
  received: number;
  total: number;
  notified: boolean;
  lastReported: number;
  lastReportTime: number;
  transition: (CloudTransition & { elapsed: number }) | null;
}

interface PointCloudPreviewProps {
  cloud: RealtimePointCloud;
  visible: boolean;
  printing: boolean;
  onApplied: (version: number) => void;
  onProgress: (count: number) => void;
}

const releaseLayer = (layer: PointCloudLayer | null): void => {
  layer?.points.removeFromParent();
  layer?.points.geometry.dispose();
  layer?.points.material.dispose();
};

const createGeometry = (positions: Float32Array): BufferGeometry => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3).setUsage(DynamicDrawUsage));
  return geometry;
};

const getNormalization = (positions: Float32Array): { center: Vector3; scale: number } => {
  const minimum = [Infinity, Infinity, Infinity];
  const maximum = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < positions.length; index += 1) {
    const axis = index % 3;
    minimum[axis] = Math.min(minimum[axis], positions[index]);
    maximum[axis] = Math.max(maximum[axis], positions[index]);
  }
  const extent = Math.max(...maximum.map((value, axis) => value - minimum[axis]));
  const center = new Vector3(...minimum.map((value, axis) => -(value + maximum[axis]) / 2));
  return { center: center.multiplyScalar(extent > 0 ? 3.4 / extent : 1), scale: extent > 0 ? 3.4 / extent : 1 };
};

export function PointCloudPreview({ cloud, visible, printing, onApplied, onProgress }: PointCloudPreviewProps) {
  const root = useRef<Group>(null);
  const layer = useRef<PointCloudLayer | null>(null);
  const normalization = useRef<{ center: Vector3; scale: number } | null>(null);
  const { invalidate } = useThree();
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!root.current) return;
    if (layer.current && layer.current.taskId !== cloud.taskId) {
      releaseLayer(layer.current);
      layer.current = null;
      normalization.current = null;
    }
    if (!layer.current) {
      normalization.current = getNormalization(cloud.positions);
      const geometry = createGeometry(new Float32Array(cloud.positions.length));
      geometry.setDrawRange(0, 0);
      const points = new Points(geometry, new PointsMaterial({
        color: '#d8f3a2',
        size: 0.035,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      }));
      points.name = 'infinite-fusion-live-point-cloud';
      points.frustumCulled = false;
      points.position.copy(normalization.current.center);
      points.scale.setScalar(normalization.current.scale);
      root.current.add(points);
      layer.current = {
        taskId: cloud.taskId,
        version: cloud.version,
        points,
        cursor: 0,
        received: 0,
        total: cloud.pointCount,
        notified: false,
        lastReported: -1,
        lastReportTime: 0,
        transition: null,
      };
    }

    const current = layer.current;
    if (cloud.version < current.version) return;
    if (cloud.version > current.version) {
      const displayed = Math.min(Math.floor(current.cursor), current.received);
      const coordinates = current.points.geometry.getAttribute('position').array as Float32Array;
      const transition = matchPointCloud(coordinates.slice(0, displayed * 3), cloud.positions);
      const previousGeometry = current.points.geometry;
      current.points.geometry = createGeometry(transition.from.slice());
      previousGeometry.dispose();
      current.version = cloud.version;
      current.total = cloud.pointCount;
      current.received = cloud.pointCount;
      current.cursor = transition.retainedCount;
      current.notified = false;
      current.lastReported = -1;
      current.transition = transition.retainedCount > 0 ? { ...transition, elapsed: 0 } : null;
      current.points.geometry.setDrawRange(0, transition.retainedCount);
    } else if (!current.transition && cloud.pointCount > current.received) {
      const attribute = current.points.geometry.getAttribute('position');
      attribute.array.set(cloud.positions.subarray(current.received * 3), current.received * 3);
      attribute.needsUpdate = true;
      current.received = cloud.pointCount;
    }
    invalidate();
  }, [cloud, invalidate]);

  useEffect(() => () => {
    releaseLayer(layer.current);
    layer.current = null;
    normalization.current = null;
  }, []);

  useFrame(({ clock }, delta) => {
    const current = layer.current;
    if (!current || !visible) return;
    const transition = current.transition;
    if (transition) {
      transition.elapsed += Math.min(delta, 0.05);
      const progress = !printing ? 1 : Math.min(1, transition.elapsed / POINT_CLOUD_MOVE_SECONDS);
      const easedProgress = progress * progress * (3 - 2 * progress);
      const attribute = current.points.geometry.getAttribute('position');
      for (let coordinate = 0; coordinate < transition.retainedCount * 3; coordinate += 1) {
        attribute.array[coordinate] = transition.from[coordinate] + (transition.target[coordinate] - transition.from[coordinate]) * easedProgress;
      }
      attribute.needsUpdate = true;
      if (progress === 1) {
        attribute.array.set(transition.target);
        current.transition = null;
      }
    }
    if (!current.transition) {
      current.cursor = !printing ? current.received : Math.min(current.received, current.cursor + Math.min(delta, 0.05) * 800);
    }
    const drawn = Math.floor(current.cursor);
    current.points.geometry.setDrawRange(0, drawn);
    if (drawn === current.total && !current.transition && !current.notified) {
      current.notified = true;
      onApplied(current.version);
    }
    if (drawn !== current.lastReported && (clock.elapsedTime - current.lastReportTime > 0.1 || drawn === current.total)) {
      current.lastReported = drawn;
      current.lastReportTime = clock.elapsedTime;
      onProgress(drawn);
    }
    if (current.transition || current.cursor < current.received) invalidate();
  });

  return (
    <group visible={visible}>
      <group ref={root} />
      {printing && !reducedMotion && <PointCloudWorkers layer={layer} visible={visible} />}
    </group>
  );
}
