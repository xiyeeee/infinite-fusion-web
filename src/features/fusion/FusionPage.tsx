import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowRight, Box, History, LoaderCircle, RefreshCw, Sparkles, Volume2, WandSparkles, X } from 'lucide-react';
import { useFusionStore } from './fusion-store';
import { usePointCloudGeneration } from '../generation/hooks/use-point-cloud-generation';
import { useTextToImageAgent } from '../generation/hooks/use-text-to-image-agent';
import { extractImageTint } from '../generation/lib/image-color';
import { fetchTaskResult } from '../generation/lib/point-cloud-api';
import { GenerationGallery } from '../generation/components/generation-gallery';
import type { ConceptRecord, GalleryTab, ModelRecord } from '../generation/components/generation-gallery';

const GenerationViewport = lazy(() =>
  import('../generation/components/generation-viewport').then((module) => ({ default: module.GenerationViewport })),
);

export function FusionPage() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const history = useFusionStore((state) => state.history);
  const pointCloudGeneration = usePointCloudGeneration();
  const startFromGeneratedImage = pointCloudGeneration.startFromGeneratedImage;
  const textToImage = useTextToImageAgent();
  const [printedPoints, setPrintedPoints] = useState(0);
  const [appliedVersion, setAppliedVersion] = useState(0);
  const [concepts, setConcepts] = useState<ConceptRecord[]>([]);
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [galleryTab, setGalleryTab] = useState<GalleryTab>('images');
  const [activeKind, setActiveKind] = useState<'concept' | 'model' | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const submittedPromptRef = useRef('');
  const previousConceptRef = useRef<unknown>(null);
  const pendingConceptRef = useRef<ConceptRecord | null>(null);
  const lastModelTaskRef = useRef<string | null>(null);
  const ownedModelUrls = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
    timeline.fromTo(headerRef.current, { y: -18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 });
    return () => {
      timeline.kill();
    };
  }, []);

  useEffect(() => () => {
    ownedModelUrls.current.forEach((url) => URL.revokeObjectURL(url));
    ownedModelUrls.current.clear();
  }, []);

  useEffect(() => {
    const image = textToImage.conceptImage;
    if (!image || image === previousConceptRef.current) return;
    previousConceptRef.current = image;
    const record: ConceptRecord = {
      id: crypto.randomUUID(),
      prompt: submittedPromptRef.current,
      revisedPrompt: image.revisedPrompt,
      imageDataUrl: image.imageDataUrl,
      imageModel: image.imageModel,
      tint: '#d5b57c',
      createdAt: Date.now(),
    };
    setConcepts((current) => [record, ...current].slice(0, 60));
    setGalleryTab('images');
    setActiveKind('concept');
    setActiveId(record.id);
    void extractImageTint(image.imageDataUrl)
      .then((tint) => setConcepts((current) => current.map((item) => (item.id === record.id ? { ...item, tint } : item))))
      .catch(() => { /* 取样失败时保留默认金色。 */ });
    // 图片生成成功后自动进入图生 3D，不需要再手动点一次。
    pendingConceptRef.current = record;
    setPrintedPoints(0);
    setAppliedVersion(0);
    void startFromGeneratedImage(record.imageDataUrl);
  }, [textToImage.conceptImage, startFromGeneratedImage]);

  useEffect(() => {
    const { taskId, modelUrl } = pointCloudGeneration;
    if (!taskId || !modelUrl || lastModelTaskRef.current === taskId) return;
    const concept = pendingConceptRef.current;
    if (!concept) return;
    lastModelTaskRef.current = taskId;
    let cancelled = false;
    void fetchTaskResult(taskId)
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        ownedModelUrls.current.add(url);
        const record: ModelRecord = {
          id: crypto.randomUUID(),
          taskId,
          modelUrl: url,
          prompt: concept.prompt,
          conceptImageDataUrl: concept.imageDataUrl,
          tint: concept.tint,
          createdAt: Date.now(),
        };
        setModels((current) => {
          const next = [record, ...current.filter((item) => item.taskId !== taskId)].slice(0, 60);
          const kept = new Set(next.map((item) => item.modelUrl));
          current.forEach((item) => {
            if (!kept.has(item.modelUrl)) {
              URL.revokeObjectURL(item.modelUrl);
              ownedModelUrls.current.delete(item.modelUrl);
            }
          });
          return next;
        });
        setGalleryTab('models');
        setActiveKind('model');
        setActiveId(record.id);
      })
      .catch(() => { /* 保留当前概念图；任务结果仍可稍后重试。 */ });
    return () => { cancelled = true; };
  }, [pointCloudGeneration.taskId, pointCloudGeneration.modelUrl]);

  const pointCloudBusy = ['submitting', 'queued', 'running', 'reconnecting'].includes(pointCloudGeneration.status);
  const activeConcept = activeKind === 'concept' ? concepts.find((item) => item.id === activeId) ?? null : null;
  const activeModel = activeKind === 'model' ? models.find((item) => item.id === activeId) ?? null : null;
  const activeConceptForModel = activeConcept ?? (activeKind === 'model' && activeModel ? concepts.find((item) => item.imageDataUrl === activeModel.conceptImageDataUrl) ?? null : null);
  const activeConceptModel = activeConceptForModel ? models.find((item) => item.conceptImageDataUrl === activeConceptForModel.imageDataUrl) ?? null : null;
  const canGenerate3d = Boolean(activeConceptForModel) && !activeConceptModel && !pointCloudBusy;
  const liveCloud = pointCloudBusy ? pointCloudGeneration.cloud : null;
  const sceneModelUrl = pointCloudBusy ? null : activeKind === 'model' ? activeModel?.modelUrl ?? null : activeKind === null ? pointCloudGeneration.modelUrl : null;
  const sceneConceptUrl = activeKind === 'concept' ? activeConcept?.imageDataUrl ?? null : null;
  const activeModelTint = activeModel ? concepts.find((item) => item.imageDataUrl === activeModel.conceptImageDataUrl)?.tint ?? activeModel.tint : null;
  const modelTint = activeModelTint ?? activeConcept?.tint ?? '#d5b57c';
  const hudStatus = pointCloudGeneration.status === 'idle' && activeModel ? 'completed' : pointCloudGeneration.status;
  const hudModelUrl = pointCloudBusy ? null : activeKind === 'model' ? activeModel?.modelUrl ?? null : pointCloudGeneration.status === 'completed' ? pointCloudGeneration.modelUrl : null;

  const submitConcept = () => {
    const description = prompt.trim();
    if (!description || pointCloudBusy) return;
    submittedPromptRef.current = description;
    pointCloudGeneration.reset();
    void textToImage.generate(description);
  };

  const buildModel = () => {
    const concept = activeConcept ?? activeConceptForModel;
    if (!concept) return;
    pendingConceptRef.current = concept;
    setPrintedPoints(0);
    setAppliedVersion(0);
    void pointCloudGeneration.startFromGeneratedImage(concept.imageDataUrl);
  };

  const selectConcept = (record: ConceptRecord) => {
    setActiveKind('concept');
    setActiveId(record.id);
    setPrompt(record.prompt);
    setGalleryTab('images');
  };

  const selectModel = (record: ModelRecord) => {
    setActiveKind('model');
    setActiveId(record.id);
    setPrompt(record.prompt);
    setGalleryTab('models');
  };

  return (
    <main className="fusion-app">
      <Suspense fallback={<div className="scene-loading" role="status">正在唤醒星界…</div>}>
        <GenerationViewport
          status={hudStatus}
          stage={pointCloudGeneration.stage}
          taskId={pointCloudGeneration.taskId}
          startedAt={pointCloudGeneration.startedAt}
          finishedAt={pointCloudGeneration.finishedAt}
          completedSteps={pointCloudGeneration.completedSteps}
          totalSteps={pointCloudGeneration.totalSteps}
          cloud={liveCloud}
          modelUrl={hudModelUrl ?? sceneModelUrl}
          conceptImageDataUrl={sceneConceptUrl}
          modelTint={modelTint}
          modelLoading={pointCloudGeneration.modelLoading}
          error={pointCloudGeneration.error}
          printedPoints={printedPoints}
          appliedVersion={appliedVersion}
          onPointCloudApplied={setAppliedVersion}
          onPointCloudProgress={setPrintedPoints}
        />
      </Suspense>

      <div className="vignette" aria-hidden="true" />
      <div className="ambient-glow ambient-glow--left" aria-hidden="true" />
      <div className="ambient-glow ambient-glow--right" aria-hidden="true" />

      <header className="topbar" ref={headerRef}>
        <a className="brand" href="#home" aria-label="无限融合首页">
          <span className="brand-mark"><Sparkles size={17} /></span>
          <span>无限融合</span>
          <span className="brand-orbit" aria-hidden="true" />
        </a>
        <div className="topbar-actions">
          <button className="nav-button nav-button--active" type="button">
            <Sparkles size={16} /> 融合台
          </button>
          <button className={`nav-button ${historyOpen ? 'nav-button--active' : ''}`} type="button" onClick={() => setHistoryOpen(true)}>
            <History size={17} /> 历史产物
            <span className="history-count">{history.length}</span>
          </button>
        </div>
      </header>

      <GenerationGallery
        concepts={concepts}
        models={models}
        tab={galleryTab}
        activeKind={activeKind}
        activeId={activeId}
        onTabChange={setGalleryTab}
        onSelectConcept={selectConcept}
        onSelectModel={selectModel}
      />

      <form
        className="creation-composer"
        onSubmit={(event) => { event.preventDefault(); submitConcept(); }}
      >
        <span className="composer-icon"><WandSparkles size={17} /></span>
        <input
          ref={inputRef}
          className="composer-input"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value.slice(0, 800))}
          placeholder="描述你想创造的模型，例如：一枚漂浮的星河罗盘……"
          maxLength={800}
          disabled={textToImage.status === 'generating' || pointCloudBusy}
          aria-label="描述你想创造的模型"
        />
        <button type="submit" className="composer-submit" disabled={!prompt.trim() || textToImage.status === 'generating' || pointCloudBusy}>
          {textToImage.status === 'generating' ? <LoaderCircle size={15} className="spin" /> : <ArrowRight size={15} />}
          {textToImage.status === 'generating' ? '绘制中' : '生成概念图'}
        </button>
        {canGenerate3d && (
          <button type="button" className="composer-3d" onClick={buildModel}>
            {pointCloudGeneration.status === 'failed' ? <RefreshCw size={15} /> : <Box size={15} />}
            {pointCloudGeneration.status === 'failed' ? '重试 3D' : '生成 3D'}
          </button>
        )}
      </form>
      {textToImage.error && <p className="composer-error" role="alert">{textToImage.error}</p>}

      <div className="utility-buttons">
        <button type="button" aria-label="切换音效" className="utility-button"><Volume2 size={17} /></button>
        <span className="utility-divider" />
        <span className="realm-label"><i /> 星界 · 01</span>
      </div>

      {historyOpen && (
        <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistoryOpen(false); }}>
          <aside className="history-drawer" aria-label="历史产物" aria-modal="true" role="dialog">
            <div className="drawer-header">
              <div><span className="drawer-eyebrow">你的奇迹收藏</span><h2>历史产物</h2></div>
              <button className="close-button" type="button" aria-label="关闭历史产物" onClick={() => setHistoryOpen(false)}><X size={18} /></button>
            </div>
            <p className="drawer-description">每一次相遇，都是新世界的开始。</p>
            {history.length > 0 ? (
              <div className="history-list">
                {history.map((record, index) => (
                  <article className="history-card" key={record.id}>
                    <span className={`history-icon history-icon--${index % 3}`}>{record.icon}</span>
                    <div className="history-card-copy"><strong>{record.name}</strong><span>{record.time}</span></div>
                    <span className="history-arrow">↗</span>
                  </article>
                ))}
              </div>
            ) : (
              <div className="history-empty">
                <span>✧</span>
                <strong>这里还没有作品</strong>
                <p>写下一句描述，创造你的第一个模型。</p>
              </div>
            )}
            <div className="drawer-footer"><span className="footer-star">✧</span> 共收藏 {history.length} 件奇迹</div>
          </aside>
        </div>
      )}
    </main>
  );
}
