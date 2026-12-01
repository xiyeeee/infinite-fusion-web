import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, LoaderCircle, WandSparkles } from 'lucide-react';
import type { PointCloudTaskStatus, RealtimePointCloud } from '../hooks/use-point-cloud-generation';

const STAGE_LABELS: Record<string, string> = {
  submitting: '正在提交推理任务',
  queued: '排队等待推理',
  preprocessing: '正在预处理概念图',
  sampling: '正在生成形状',
  preview_decoding: '正在解码中间点云',
  final_decoding: '正在解码最终网格',
  result_saving: '正在保存模型',
  completed: '模型已生成',
  failed: '生成失败',
  reconnecting: '正在恢复实时连接',
};

const formatElapsed = (seconds: number) => {
  const rounded = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return minutes ? `${minutes}分${remainder}秒` : `${remainder}秒`;
};

export interface GenerationHudProps {
  status: PointCloudTaskStatus;
  stage: string | null;
  taskId: string | null;
  startedAt: number | null;
  finishedAt: number | null;
  completedSteps: number;
  totalSteps: number;
  cloud: RealtimePointCloud | null;
  modelUrl: string | null;
  modelLoading: boolean;
  error: string | null;
  printedPoints: number;
  appliedVersion: number;
  sceneError: string | null;
}

export function GenerationHud({
  status,
  stage,
  taskId,
  startedAt,
  finishedAt,
  completedSteps,
  totalSteps,
  cloud,
  modelUrl,
  modelLoading,
  error,
  printedPoints,
  appliedVersion,
  sceneError,
}: GenerationHudProps) {
  const terminal = status === 'completed' || status === 'failed';
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (terminal || !startedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [terminal, startedAt]);

  if (status === 'idle') return null;

  const elapsed = startedAt ? Math.max(0, ((finishedAt ?? now) - startedAt) / 1000) : null;
  const finalizing = !modelUrl && status !== 'failed' && totalSteps > 0 && completedSteps >= totalSteps;
  const progress = modelUrl || status === 'completed' ? 100 : finalizing ? 100 : totalSteps > 0 ? Math.min(100, (completedSteps / totalSteps) * 100) : 0;
  const busy = !terminal && !modelUrl;

  const title = useMemo(() => {
    if (status === 'failed') return '生成失败';
    if (modelUrl) return '3D 模型已生成';
    if (modelLoading) return '正在读取完整模型';
    if (status === 'reconnecting') return '正在恢复实时连接';
    if (finalizing) return '正在生成最终网格';
    return STAGE_LABELS[stage ?? status] ?? '正在生成';
  }, [status, stage, modelUrl, modelLoading, finalizing]);

  const detail = useMemo(() => {
    if (error) return error;
    if (sceneError) return sceneError;
    if (modelUrl) {
      return '完整几何模型已生成；当前为概念图主色预览材质，未烘焙贴图。';
    }
    if (modelLoading) {
      return '任务已完成，正在读取完整 GLB 模型…';
    }
    if (finalizing) {
      return `采样 ${completedSteps}/${totalSteps} 已完成，正在解码最终网格并导出 GLB，请稍候。`;
    }
    if (cloud) {
      const applied = appliedVersion >= cloud.version ? ' · 点云已呈现完整' : '';
      return `中间点云 V${cloud.version}（非最终模型）· 已呈现 ${printedPoints.toLocaleString()}/${cloud.pointCount.toLocaleString()} 点${applied}`;
    }
    if (status === 'queued') return '任务已提交，正在等待推理资源。';
    if (status === 'submitting') return '正在把确认后的概念图提交给图生 3D 服务。';
    return `形状采样 ${completedSteps}/${totalSteps} · 中间点云会在第 24 步左右出现。`;
  }, [error, sceneError, modelUrl, finalizing, completedSteps, totalSteps, cloud, appliedVersion, printedPoints, status]);

  return (
    <section
      className={`generation-hud ${status === 'failed' ? 'generation-hud--failed' : ''} ${modelUrl ? 'generation-hud--done' : ''}`}
      aria-live="polite"
      aria-label="3D 模型生成状态"
    >
      <div className="generation-hud-heading">
        {busy ? (
          <LoaderCircle size={16} className="spin" aria-hidden="true" />
        ) : modelUrl ? (
          <CheckCircle2 size={16} aria-hidden="true" />
        ) : (
          <AlertTriangle size={16} aria-hidden="true" />
        )}
        <strong>{title}</strong>
        {elapsed !== null && <span className="generation-hud-time">{terminal ? '用时' : '已用'} {formatElapsed(elapsed)}</span>}
      </div>
      <div className={`generation-hud-progress ${finalizing || modelLoading ? 'generation-hud-progress--waiting' : ''}`}>
        <i style={{ width: `${progress}%` }} />
      </div>
      <p>{detail}</p>
      {modelUrl && (
        <div className="generation-hud-actions">
          <span className="generation-hud-material"><WandSparkles size={12} /> 预览材质 · 非真实贴图</span>
          <a className="model-download" href={modelUrl} download={`infinite-fusion-${taskId ?? 'model'}.glb`}>
            <Download size={12} /> 下载 GLB
          </a>
        </div>
      )}
    </section>
  );
}
