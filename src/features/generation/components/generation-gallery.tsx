import { Box, Images, Layers3 } from 'lucide-react';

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
  modelUrl: string;
  prompt: string;
  conceptImageDataUrl: string;
  tint: string;
  createdAt: number;
}

export type GalleryTab = 'images' | 'models';

interface GenerationGalleryProps {
  concepts: ConceptRecord[];
  models: ModelRecord[];
  tab: GalleryTab;
  activeKind: 'concept' | 'model' | null;
  activeId: string | null;
  onTabChange: (tab: GalleryTab) => void;
  onSelectConcept: (record: ConceptRecord) => void;
  onSelectModel: (record: ModelRecord) => void;
}

const formatTime = (timestamp: number) => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
};

export function GenerationGallery({
  concepts,
  models,
  tab,
  activeKind,
  activeId,
  onTabChange,
  onSelectConcept,
  onSelectModel,
}: GenerationGalleryProps) {
  const items = tab === 'images' ? concepts : models;

  return (
    <aside className="generation-gallery" aria-label="生成记录">
      <div className="gallery-tabs" role="tablist" aria-label="记录类型">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'images'}
          className={tab === 'images' ? 'gallery-tab gallery-tab--active' : 'gallery-tab'}
          onClick={() => onTabChange('images')}
        >
          <Images size={13} /> 图片记录 <span>{concepts.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'models'}
          className={tab === 'models' ? 'gallery-tab gallery-tab--active' : 'gallery-tab'}
          onClick={() => onTabChange('models')}
        >
          <Layers3 size={13} /> 模型记录 <span>{models.length}</span>
        </button>
      </div>

      <div className="gallery-scroll">
        {items.length === 0 ? (
          <div className="gallery-empty">
            {tab === 'images' ? <Images size={20} /> : <Box size={20} />}
            <strong>{tab === 'images' ? '还没有概念图' : '还没有 3D 模型'}</strong>
            <p>{tab === 'images' ? '输入一句描述，生成第一张图片。' : '选中一张概念图，再生成 3D 模型。'}</p>
          </div>
        ) : (
          <div className="gallery-grid">
            {tab === 'images'
              ? concepts.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  className={`record-card ${activeKind === 'concept' && activeId === record.id ? 'record-card--active' : ''}`}
                  aria-pressed={activeKind === 'concept' && activeId === record.id}
                  onClick={() => onSelectConcept(record)}
                  title={record.revisedPrompt}
                >
                  <img src={record.imageDataUrl} alt={record.prompt} loading="lazy" />
                  <span className="record-card-meta">
                    <strong>{record.revisedPrompt}</strong>
                    <small>{formatTime(record.createdAt)} · {record.imageModel}</small>
                  </span>
                </button>
              ))
              : models.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  className={`record-card record-card--model ${activeKind === 'model' && activeId === record.id ? 'record-card--active' : ''}`}
                  aria-pressed={activeKind === 'model' && activeId === record.id}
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
