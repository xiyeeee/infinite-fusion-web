import { useEffect, useState } from 'react';
import { AlertTriangle, Box, Download, Layers3, LoaderCircle } from 'lucide-react';

export interface ConceptRecord {
  id: string;
  prompt: string;
  revisedPrompt: string;
  imageDataUrl: string;
  imageModel: string;
  tint: string;
  createdAt: number;
}

export interface ModelRecord {
  id: string;
  taskId: string;
  modelUrl: string | null;
  prompt: string;
  conceptImageDataUrl: string;
  tint: string;
  status: 'generating' | 'completed' | 'failed';
  createdAt: number;
}

interface GenerationGalleryProps {
  models: ModelRecord[];
  activeId: string | null;
  liveTaskId: string | null;
  liveStatus: string | null;
  liveStage: string | null;
  liveStartedAt: number | null;
  liveFinishedAt: number | null;
  liveCompletedSteps: number;
  liveTotalSteps: number;
  onSelectModel: (record: ModelRecord) => void;
}

const STAGE_LABELS: Record<string, string> = {
  submitting: '正在提交',
  queued: '排队等待',
  preprocessing: '预处理概念图',
  sampling: '正在生成形状',
  preview_decoding: '解码中间点云',
  final_decoding: '正在生成最终模型',
  result_saving: '正在保存模型',
  reconnecting: '恢复实时连接',
};

const formatTime = (timestamp: number) => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
};

const formatElapsed = (seconds: number) => {
  const rounded = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return minutes ? `${minutes}分${remainder}秒` : `${remainder}秒`;
};

export function GenerationGallery({
  models,
  activeId,
  liveTaskId,
  liveStatus,
  liveStage,
  liveStartedAt,
  liveFinishedAt,
  liveCompletedSteps,
  liveTotalSteps,
  onSelectModel,
}: GenerationGalleryProps) {
  const liveBusy = liveStatus !== null && ['submitting', 'queued', 'running', 'reconnecting'].includes(liveStatus);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!liveBusy) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [liveBusy]);

  const finalizing = liveTotalSteps > 0 && liveCompletedSteps >= liveTotalSteps;
  const progress = finalizing ? 100 : liveTotalSteps > 0 ? Math.min(100, (liveCompletedSteps / liveTotalSteps) * 100) : 6;
  const liveLabel = finalizing ? '正在生成最终模型' : STAGE_LABELS[liveStage ?? liveStatus ?? ''] ?? '正在生成';
  const elapsed = liveStartedAt ? Math.max(0, ((liveFinishedAt ?? now) - liveStartedAt) / 1000) : 0;

  return (
    <aside className="generation-gallery" aria-label="模型记录">
      <div className="gallery-header">
        <Layers3 size={14} />
        <strong>模型记录</strong>
        <span>{models.length}</span>
      </div>

      <div className="gallery-scroll">
        {models.length === 0 ? (
          <div className="gallery-empty">
            <Box size={20} />
            <strong>还没有 3D 模型</strong>
            <p>输入一句描述，图片生成后会自动开始建模。</p>
          </div>
        ) : (
          <div className="gallery-grid">
            {models.map((record) => {
              const isLive = record.taskId === liveTaskId;
              const busy = isLive && liveBusy;
              const failed = isLive && liveStatus === 'failed';
              return (
                <div
                  key={record.id}
                  role="button"
                  tabIndex={0}
                  className={`record-card record-card--model ${activeId === record.id ? 'record-card--active' : ''}`}
                  aria-pressed={activeId === record.id}
                  onClick={() => onSelectModel(record)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    onSelectModel(record);
                  }}
                  title={record.prompt}
                >
                  <img src={record.conceptImageDataUrl} alt={record.prompt} loading="lazy" />
                  {busy ? (
                    <span className="record-card-badge record-card-badge--live"><LoaderCircle size={10} className="spin" /> 生成中</span>
                  ) : failed ? (
                    <span className="record-card-badge record-card-badge--failed"><AlertTriangle size={10} /> 失败</span>
                  ) : (
                    <span className="record-card-badge"><Box size={10} /> 3D</span>
                  )}
                  {record.modelUrl && !busy && !failed && (
                    <a
                      className="record-card-download"
                      href={record.modelUrl}
                      download={`infinite-fusion-${record.taskId}.glb`}
                      title="下载 GLB"
                      aria-label="下载 GLB"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Download size={11} />
                    </a>
                  )}
                  <span className="record-card-meta">
                    <strong>{record.prompt}</strong>
                    {busy ? (
                      <>
                        <span className={`record-card-progress ${finalizing ? 'record-card-progress--waiting' : ''}`}>
                          <i style={{ width: `${progress}%` }} />
                        </span>
                        <span className="record-card-live">
                          <small>{liveLabel}</small>
                          <small>已用 {formatElapsed(elapsed)}</small>
                        </span>
                      </>
                    ) : failed ? (
                      <small>生成失败</small>
                    ) : (
                      <small>{formatTime(record.createdAt)} · GLB</small>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
