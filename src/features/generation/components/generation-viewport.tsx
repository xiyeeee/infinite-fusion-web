import { useCallback, useRef, useState } from 'react';
import { Grid3X3, Maximize, MousePointer2, RotateCcw } from 'lucide-react';
import { ViewportScene } from './viewport-scene';
import { GenerationHud } from './generation-hud';
import type { PointCloudTaskStatus, RealtimePointCloud } from '../hooks/use-point-cloud-generation';

export interface GenerationViewportProps {
  status: PointCloudTaskStatus;
  stage: string | null;
  taskId: string | null;
  startedAt: number | null;
  finishedAt: number | null;
  completedSteps: number;
  totalSteps: number;
  cloud: RealtimePointCloud | null;
  modelUrl: string | null;
  conceptImageDataUrl: string | null;
  modelTint: string;
  modelLoading: boolean;
  error: string | null;
  printedPoints: number;
  appliedVersion: number;
  onPointCloudApplied: (version: number) => void;
  onPointCloudProgress: (count: number) => void;
}

export function GenerationViewport(props: GenerationViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState(true);
  const [reset, setReset] = useState(0);
  const [sceneError, setSceneError] = useState<string | null>(null);

  const handleModelError = useCallback(() => setSceneError('3D 模型加载失败，正在保留点云预览。'), []);
  const printing = props.status === 'running' || props.status === 'reconnecting';

  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await containerRef.current?.requestFullscreen();
    } catch {
      setSceneError('当前浏览器无法进入全屏。');
    }
  };

  return (
    <section className="generation-viewport" ref={containerRef} aria-label="三维模型预览">
      <div className="viewport-canvas">
        <ViewportScene
          cloud={props.cloud}
          modelUrl={props.modelUrl}
          conceptImageDataUrl={props.conceptImageDataUrl}
          modelTint={props.modelTint}
          printing={printing}
          reset={reset}
          grid={grid}
          onModelError={handleModelError}
          onPointCloudApplied={props.onPointCloudApplied}
          onPointCloudProgress={props.onPointCloudProgress}
        />
      </div>

      <GenerationHud
        status={props.status}
        stage={props.stage}
        taskId={props.taskId}
        startedAt={props.startedAt}
        finishedAt={props.finishedAt}
        completedSteps={props.completedSteps}
        totalSteps={props.totalSteps}
        cloud={props.cloud}
        modelUrl={props.modelUrl}
        modelLoading={props.modelLoading}
        error={props.error}
        printedPoints={props.printedPoints}
        appliedVersion={props.appliedVersion}
        sceneError={sceneError}
      />

      <div className="viewport-toolbar">
        <span className="viewport-hint"><MousePointer2 size={13} /> 拖拽旋转 · 滚轮缩放</span>
        <div className="viewport-tools" role="group" aria-label="视口工具">
          <button type="button" onClick={() => setGrid((value) => !value)} aria-pressed={grid} title="切换地面网格"><Grid3X3 size={15} /><span>网格</span></button>
          <span className="tool-divider" />
          <button type="button" onClick={() => setReset((value) => value + 1)} title="重置镜头"><RotateCcw size={15} /><span>重置</span></button>
          <button type="button" onClick={() => void fullscreen()} aria-label="切换全屏" title="全屏"><Maximize size={16} /></button>
        </div>
      </div>
    </section>
  );
}
