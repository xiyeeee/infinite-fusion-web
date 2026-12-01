import { useCallback } from 'react';
import { ViewportScene } from './viewport-scene';
import type { FusionSceneModel } from './viewport-scene';
import type { RealtimePointCloud } from '../hooks/use-point-cloud-generation';

export interface GenerationViewportProps {
  cloud: RealtimePointCloud | null;
  modelUrl: string | null;
  modelTint: string;
  fusionModels: FusionSceneModel[];
  printing: boolean;
  onSceneError: (message: string) => void;
  onPointCloudApplied: (version: number) => void;
  onPointCloudProgress: (count: number) => void;
}

export function GenerationViewport({ cloud, modelUrl, modelTint, fusionModels, printing, onSceneError, onPointCloudApplied, onPointCloudProgress }: GenerationViewportProps) {
  const handleModelError = useCallback(() => onSceneError('3D 模型加载失败，正在保留点云预览。'), [onSceneError]);

  return (
    <section className="generation-viewport" aria-label="三维模型预览">
      <div className="viewport-canvas">
        <ViewportScene
          cloud={cloud}
          modelUrl={modelUrl}
          modelTint={modelTint}
          fusionModels={fusionModels}
          printing={printing}
          onModelError={handleModelError}
          onPointCloudApplied={onPointCloudApplied}
          onPointCloudProgress={onPointCloudProgress}
        />
      </div>
    </section>
  );
}
