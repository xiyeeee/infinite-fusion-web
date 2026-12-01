import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowRight, Box, GitMerge, History, LoaderCircle, RefreshCw, Sparkles, WandSparkles, X } from 'lucide-react';
import { useFusionStore } from './fusion-store';
import { usePointCloudGeneration } from '../generation/hooks/use-point-cloud-generation';
import { useTextToImageAgent } from '../generation/hooks/use-text-to-image-agent';
import { extractImageTint } from '../generation/lib/image-color';
import { conceptImageUrl, fetchTaskResult, listGenerationTasks } from '../generation/lib/point-cloud-api';
import { clearSession, getSessionUser } from '../auth/session';
import { GenerationGallery } from '../generation/components/generation-gallery';
import type { ConceptRecord, ModelRecord } from '../generation/components/generation-gallery';

const GenerationViewport = lazy(() =>
  import('../generation/components/generation-viewport').then((module) => ({ default: module.GenerationViewport })),
);

export function FusionPage() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const history = useFusionStore((state) => state.history);
  const sessionUser = getSessionUser();
  const pointCloudGeneration = usePointCloudGeneration();
  const startFromGeneratedImage = pointCloudGeneration.startFromGeneratedImage;
  const textToImage = useTextToImageAgent();
  const [, setPrintedPoints] = useState(0);
  const [, setAppliedVersion] = useState(0);
  const [concepts, setConcepts] = useState<ConceptRecord[]>([]);
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [activeKind, setActiveKind] = useState<'concept' | 'model' | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [loadingModelId, setLoadingModelId] = useState<string | null>(null);
  const [fusionItems, setFusionItems] = useState<ModelRecord[]>([]);
  const [fusionError, setFusionError] = useState<string | null>(null);
  const fusionSubmittingRef = useRef(false);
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
    let cancelled = false;
    void listGenerationTasks()
      .then((tasks) => {
        if (cancelled) return;
        const records: ModelRecord[] = tasks
          .filter((task) => task.hasModel)
          .map((task) => ({
            id: task.taskId,
            taskId: task.taskId,
            modelUrl: null,
            prompt: task.prompt,
            conceptImageDataUrl: conceptImageUrl(task.taskId),
            tint: '#d5b57c',
            status: 'completed',
            createdAt: Date.parse(task.createdAt),
          }));
        setModels(records);
      })
      .catch(() => { /* 记录读取失败不阻断创作。 */ });
    return () => { cancelled = true; };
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
    setActiveKind('concept');
    setActiveId(record.id);
    void extractImageTint(image.imageDataUrl)
      .then((tint) => setConcepts((current) => current.map((item) => (item.id === record.id ? { ...item, tint } : item))))
      .catch(() => { /* 取样失败时保留默认金色。 */ });
    // 图片生成成功后自动进入图生 3D，不需要再手动点一次。
    pendingConceptRef.current = record;
    setPrintedPoints(0);
    setAppliedVersion(0);
    void startFromGeneratedImage(record.imageDataUrl, record.prompt);
  }, [textToImage.conceptImage, startFromGeneratedImage]);

  useEffect(() => {
    const taskId = pointCloudGeneration.taskId;
    const concept = pendingConceptRef.current;
    if (!taskId || !concept) return;
    setModels((current) => {
      if (current.some((item) => item.taskId === taskId)) return current;
      const record: ModelRecord = {
        id: taskId,
        taskId,
        modelUrl: null,
        prompt: concept.prompt,
        conceptImageDataUrl: concept.imageDataUrl,
        tint: concept.tint,
        status: 'generating',
        createdAt: Date.now(),
      };
      return [record, ...current].slice(0, 60);
    });
    setActiveKind('model');
    setActiveId(taskId);
  }, [pointCloudGeneration.taskId]);

  useEffect(() => {
    const { taskId, modelUrl } = pointCloudGeneration;
    if (!taskId || !modelUrl || lastModelTaskRef.current === taskId) return;
    lastModelTaskRef.current = taskId;
    const concept = pendingConceptRef.current;
    let cancelled = false;
    void fetchTaskResult(taskId)
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        ownedModelUrls.current.add(url);
        setModels((current) => {
          const existing = current.find((item) => item.taskId === taskId);
          if (!existing && !concept) return current;
          const record: ModelRecord = {
            id: existing?.id ?? taskId,
            taskId,
            modelUrl: url,
            prompt: existing?.prompt ?? concept?.prompt ?? '',
            conceptImageDataUrl: existing?.conceptImageDataUrl ?? concept?.imageDataUrl ?? '',
            tint: existing?.tint ?? concept?.tint ?? '#d5b57c',
            status: 'completed',
            createdAt: existing?.createdAt ?? Date.now(),
          };
          const next = [record, ...current.filter((item) => item.taskId !== taskId)].slice(0, 60);
          const kept = new Set(next.map((item) => item.modelUrl));
          current.forEach((item) => {
            if (item.modelUrl && !kept.has(item.modelUrl)) {
              URL.revokeObjectURL(item.modelUrl);
              ownedModelUrls.current.delete(item.modelUrl);
            }
          });
          return next;
        });
        setActiveKind('model');
        setActiveId(taskId);
      })
      .catch(() => { /* 保留当前概念图；任务结果仍可稍后重试。 */ });
    return () => { cancelled = true; };
  }, [pointCloudGeneration.taskId, pointCloudGeneration.modelUrl]);

  const pointCloudBusy = ['submitting', 'queued', 'running', 'reconnecting'].includes(pointCloudGeneration.status);
  const activeConcept = activeKind === 'concept' ? concepts.find((item) => item.id === activeId) ?? null : null;
  const activeModel = activeKind === 'model' ? models.find((item) => item.id === activeId) ?? null : null;
  const activeConceptForModel = activeConcept ?? (activeKind === 'model' && activeModel ? concepts.find((item) => item.imageDataUrl === activeModel.conceptImageDataUrl) ?? null : null);
  const activeConceptModel = activeConceptForModel ? models.find((item) => item.conceptImageDataUrl === activeConceptForModel.imageDataUrl) ?? null : null;
  const canGenerate3d = Boolean(activeConceptForModel) && !pointCloudBusy && (!activeConceptModel || activeConceptModel.status === 'failed');
  const liveTaskId = pointCloudGeneration.taskId;
  const liveCloud = pointCloudBusy ? pointCloudGeneration.cloud : null;
  const selectedCompleted = activeModel?.status === 'completed';
  const fusionActive = fusionItems.length > 0;
  const sceneModelUrl = fusionActive ? null : selectedCompleted ? activeModel?.modelUrl ?? null : null;
  const sceneFusionModels = fusionItems.flatMap((item) => item.modelUrl ? [{ id: item.id, url: item.modelUrl, tint: item.tint }] : []);
  const showLiveCloud = pointCloudBusy && (!activeModel || activeModel.taskId === liveTaskId);
  const activeModelTint = activeModel ? concepts.find((item) => item.imageDataUrl === activeModel.conceptImageDataUrl)?.tint ?? activeModel.tint : null;
  const modelTint = activeModelTint ?? activeConcept?.tint ?? '#d5b57c';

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
    void pointCloudGeneration.startFromGeneratedImage(concept.imageDataUrl, concept.prompt);
  };

  const loadModelUrl = async (record: ModelRecord): Promise<string | null> => {
    if (record.modelUrl) return record.modelUrl;
    try {
      const blob = await fetchTaskResult(record.taskId);
      const url = URL.createObjectURL(blob);
      ownedModelUrls.current.add(url);
      setModels((current) => current.map((item) => (item.taskId === record.taskId ? { ...item, modelUrl: url } : item)));
      return url;
    } catch (cause) {
      setSceneError(cause instanceof Error ? cause.message : '模型加载失败');
      return null;
    }
  };

  const addToFusion = async (record: ModelRecord) => {
    if (record.status !== 'completed') return;
    setFusionError(null);
    if (fusionItems.some((item) => item.taskId === record.taskId)) return;
    if (fusionItems.length >= 3) {
      setFusionError('最多同时融合 3 个模型');
      return;
    }
    if (loadingModelId) return;
    setLoadingModelId(record.id);
    const url = await loadModelUrl(record);
    setLoadingModelId(null);
    if (!url) return;
    // 进入融合台后先结束当前实时任务，场景改为展示所选模型。
    pointCloudGeneration.reset();
    setFusionItems((current) => {
      if (current.some((item) => item.taskId === record.taskId) || current.length >= 3) return current;
      return [...current, { ...record, modelUrl: url }];
    });
    setActiveKind(null);
    setActiveId(null);
  };

  const removeFromFusion = (taskId: string) => {
    setFusionItems((current) => current.filter((item) => item.taskId !== taskId));
  };

  const clearFusion = () => {
    setFusionItems([]);
    setFusionError(null);
  };

  const runFusion = async () => {
    if (fusionItems.length < 2 || pointCloudBusy || fusionSubmittingRef.current) return;
    fusionSubmittingRef.current = true;
    setFusionError(null);
    // 融合任务由后端完成提示词与概念图，前端不再复用上一次单物体概念图。
    pendingConceptRef.current = null;
    const selected = fusionItems;
    try {
      const started = await pointCloudGeneration.startFusion(selected.map((item) => item.taskId));
      if (!started) return;
      const record: ModelRecord = {
        id: started.taskId,
        taskId: started.taskId,
        modelUrl: null,
        prompt: started.prompt,
        conceptImageDataUrl: conceptImageUrl(started.taskId),
        tint: '#d5b57c',
        status: 'generating',
        createdAt: Date.now(),
      };
      setModels((current) => [record, ...current.filter((item) => item.taskId !== record.taskId)].slice(0, 60));
      setActiveKind('model');
      setActiveId(record.id);
      setFusionItems([]);
      setPrompt(started.prompt);
      setPrintedPoints(0);
      setAppliedVersion(0);
    } finally {
      fusionSubmittingRef.current = false;
    }
  };

  const selectModel = async (record: ModelRecord) => {
    if (fusionActive) clearFusion();
    setPrompt(record.prompt);
    if (record.taskId === liveTaskId || record.status !== 'completed' || record.modelUrl) {
      setActiveKind('model');
      setActiveId(record.id);
      return;
    }
    if (loadingModelId) return;
    setLoadingModelId(record.id);
    const url = await loadModelUrl(record);
    if (url) {
      setActiveKind('model');
      setActiveId(record.id);
    }
    setLoadingModelId(null);
  };

  const logout = () => {
    clearSession();
    window.location.reload();
  };

  return (
    <main className="fusion-app">
      <Suspense fallback={<div className="scene-loading" role="status">正在唤醒星界…</div>}>
        <GenerationViewport
          cloud={showLiveCloud ? liveCloud : null}
          modelUrl={sceneModelUrl}
          modelTint={modelTint}
          fusionModels={sceneFusionModels}
          printing={pointCloudGeneration.status === 'running' || pointCloudGeneration.status === 'reconnecting'}
          onSceneError={setSceneError}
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
            <span className="history-count">{models.length}</span>
          </button>
          <button className="user-chip" type="button" onClick={logout} title="退出登录">
            {sessionUser?.email ?? '退出'}
          </button>
        </div>
      </header>

      <GenerationGallery
        models={models}
        activeId={activeKind === 'model' ? activeId : null}
        liveTaskId={liveTaskId}
        liveStatus={pointCloudGeneration.status}
        liveStage={pointCloudGeneration.stage}
        liveStartedAt={pointCloudGeneration.startedAt}
        liveFinishedAt={pointCloudGeneration.finishedAt}
        liveCompletedSteps={pointCloudGeneration.completedSteps}
        liveTotalSteps={pointCloudGeneration.totalSteps}
        fusionTaskIds={fusionItems.map((item) => item.taskId)}
        onSelectModel={(record) => { void selectModel(record); }}
        onAddToFusion={(record) => { void addToFusion(record); }}
      />

      {fusionActive ? (
        <div className="fusion-composer" role="group" aria-label="融合台">
          <div className="fusion-tray">
            {fusionItems.map((item) => (
              <div className="fusion-chip" key={item.id}>
                <img src={item.conceptImageDataUrl} alt="" />
                <span title={item.prompt}>{item.prompt}</span>
                <button
                  className="fusion-chip-remove"
                  type="button"
                  aria-label={`移出融合：${item.prompt}`}
                  onClick={() => removeFromFusion(item.taskId)}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            <span className="fusion-count">{fusionItems.length}/3</span>
          </div>
          <div className="fusion-actions">
            <span className="fusion-hint">
              {fusionItems.length < 2 ? '再添加一件物品即可融合' : '融合后由 Agent 生成新描述与模型'}
            </span>
            <button
              type="button"
              className="fusion-submit"
              onClick={() => { void runFusion(); }}
              disabled={fusionItems.length < 2 || pointCloudBusy}
            >
              {pointCloudBusy ? <LoaderCircle size={15} className="spin" /> : <GitMerge size={15} />}
              {pointCloudBusy ? '融合中' : '融合'}
            </button>
            <button type="button" className="fusion-cancel" onClick={clearFusion}>退出融合</button>
          </div>
        </div>
      ) : (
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
      )}
      {(fusionError || textToImage.error || pointCloudGeneration.error || sceneError) && (
        <p className="composer-error" role="alert">{fusionError ?? textToImage.error ?? pointCloudGeneration.error ?? sceneError}</p>
      )}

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
