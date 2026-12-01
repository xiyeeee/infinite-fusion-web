import type { ReactNode } from 'react';
import { AlertTriangle, Box, Layers3, LoaderCircle } from 'lucide-react';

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
  status?: ReactNode;
  onSelectModel: (record: ModelRecord) => void;
}

const formatTime = (timestamp: number) => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
};

export function GenerationGallery({ models, activeId, liveTaskId, liveStatus, status, onSelectModel }: GenerationGalleryProps) {
  const liveBusy = liveStatus !== null && ['submitting', 'queued', 'running', 'reconnecting'].includes(liveStatus);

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
                <button
                  key={record.id}
                  type="button"
                  className={`record-card record-card--model ${activeId === record.id ? 'record-card--active' : ''}`}
                  aria-pressed={activeId === record.id}
                  onClick={() => onSelectModel(record)}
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
                  <span className="record-card-meta">
                    <strong>{record.prompt}</strong>
                    <small>{busy ? '正在生成模型…' : failed ? '生成失败' : `${formatTime(record.createdAt)} · GLB`}</small>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {status}
      </div>
    </aside>
  );
}
