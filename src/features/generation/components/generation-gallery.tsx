import type { ReactNode } from 'react';
import { Box, Layers3 } from 'lucide-react';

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
  createdAt: number;
}

interface GenerationGalleryProps {
  models: ModelRecord[];
  activeId: string | null;
  status?: ReactNode;
  onSelectModel: (record: ModelRecord) => void;
}

const formatTime = (timestamp: number) => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
};

export function GenerationGallery({ models, activeId, status, onSelectModel }: GenerationGalleryProps) {
  return (
    <aside className="generation-gallery" aria-label="模型记录">
      <div className="gallery-header">
        <Layers3 size={14} />
        <strong>模型记录</strong>
        <span>{models.length}</span>
      </div>

      {status}

      <div className="gallery-scroll">
        {models.length === 0 ? (
          <div className="gallery-empty">
            <Box size={20} />
            <strong>还没有 3D 模型</strong>
            <p>输入一句描述，图片生成后会自动开始建模。</p>
          </div>
        ) : (
          <div className="gallery-grid">
            {models.map((record) => (
              <button
                key={record.id}
                type="button"
                className={`record-card record-card--model ${activeId === record.id ? 'record-card--active' : ''}`}
                aria-pressed={activeId === record.id}
                onClick={() => onSelectModel(record)}
                title={record.prompt}
              >
                <img src={record.conceptImageDataUrl} alt={record.prompt} loading="lazy" />
                <span className="record-card-badge"><Box size={10} /> 3D</span>
                <span className="record-card-meta">
                  <strong>{record.prompt}</strong>
                  <small>{formatTime(record.createdAt)} · GLB</small>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
