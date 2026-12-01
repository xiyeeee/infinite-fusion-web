import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowRight, Box, History, LoaderCircle, RefreshCw, Sparkles, WandSparkles, X } from 'lucide-react';
import { useFusionStore } from './fusion-store';
import { usePointCloudGeneration } from '../generation/hooks/use-point-cloud-generation';
import { useTextToImageAgent } from '../generation/hooks/use-text-to-image-agent';
import { extractImageTint } from '../generation/lib/image-color';
import { conceptImageUrl, fetchTaskResult, listGenerationTasks } from '../generation/lib/point-cloud-api';
import { clearSession, getSessionUser } from '../auth/session';
import { GenerationGallery } from '../generation/components/generation-gallery';
import { GenerationHud } from '../generation/components/generation-hud';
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
  const [printedPoints, setPrintedPoints] = useState(0);
  const [appliedVersion, setAppliedVersion] = useState(0);
  const [concepts, setConcepts] = useState<ConceptRecord[]>([]);
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [activeKind, setActiveKind] = useState<'concept' | 'model' | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [loadingModelId, setLoadingModelId] = useState<string | null>(null);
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
    const concept = pendingConceptRef.current;
    if (!concept) return;
    lastModelTaskRef.current = taskId;
    let cancelled = false;
    void fetchTaskResult(taskId)
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        ownedModelUrls.current.add(url);
        setModels((current) => {
          const existing = current.find((item) => item.taskId === taskId);
          const record: ModelRecord = {
            id: existing?.id ?? taskId,
            taskId,
            modelUrl: url,
            prompt: existing?.prompt ?? concept.prompt,
            conceptImageDataUrl: existing?.conceptImageDataUrl ?? concept.imageDataUrl,
            tint: existing?.tint ?? concept.tint,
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
  const selectedIsLive = Boolean(activeModel && liveTaskId && activeModel.taskId === liveTaskId);
  const selectedCompleted = activeModel?.status === 'completed';
  const sceneModelUrl = selectedCompleted ? activeModel?.modelUrl ?? null : null;
  const showLiveCloud = pointCloudBusy && (!activeModel || activeModel.taskId === liveTaskId);
  const activeModelTint = activeModel ? concepts.find((item) => item.imageDataUrl === activeModel.conceptImageDataUrl)?.tint ?? activeModel.tint : null;
  const modelTint = activeModelTint ?? activeConcept?.tint ?? '#d5b57c';
  const useLiveHud = (selectedIsLive && !selectedCompleted) || (!activeModel && pointCloudBusy);
  const hudProps = useLiveHud
    ? {
        status: pointCloudGeneration.status,
        stage: pointCloudGeneration.stage,
        taskId: liveTaskId,
        startedAt: pointCloudGeneration.startedAt,
        finishedAt: pointCloudGeneration.finishedAt,
        completedSteps: pointCloudGeneration.completedSteps,
        totalSteps: pointCloudGeneration.totalSteps,
        cloud: showLiveCloud ? liveCloud : null,
        modelUrl: pointCloudBusy ? null : pointCloudGeneration.modelUrl,
        modelLoading: pointCloudGeneration.modelLoading,
        error: pointCloudGeneration.error,
      }
    : selectedCompleted
      ? {
          status: 'completed' as const,
          stage: 'completed',
          taskId: activeModel?.taskId ?? null,
          startedAt: null,
          finishedAt: null,
          completedSteps: 30,
          totalSteps: 30,
          cloud: null,
          modelUrl: activeModel?.modelUrl ?? null,
          modelLoading: false,
          error: null,
        }
      : {
          status: 'idle' as const,
          stage: null,
          taskId: null,
          startedAt: null,
          finishedAt: null,
          completedSteps: 0,
          totalSteps: 30,
          cloud: null,
          modelUrl: null,
          modelLoading: false,
          error: null,
        };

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

  const selectModel = async (record: ModelRecord) => {
    setPrompt(record.prompt);
    if (record.taskId === liveTaskId || record.status !== 'completed' || record.modelUrl) {
      setActiveKind('model');
      setActiveId(record.id);
      return;
    }
    if (loadingModelId) return;
    setLoadingModelId(record.id);
    try {
      const blob = await fetchTaskResult(record.taskId);
      const url = URL.createObjectURL(blob);
      ownedModelUrls.current.add(url);
      setModels((current) => current.map((item) => (item.id === record.id ? { ...item, modelUrl: url } : item)));
      setActiveKind('model');
      setActiveId(record.id);
    } catch (cause) {
      setSceneError(cause instanceof Error ? cause.message : '模型加载失败');
    } finally {
      setLoadingModelId(null);
    }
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
        status={(
          <GenerationHud
            inline
            name={activeModel?.prompt ?? pendingConceptRef.current?.prompt ?? ''}
            {...hudProps}
            printedPoints={printedPoints}
            appliedVersion={appliedVersion}
            sceneError={sceneError}
          />
        )}
        onSelectModel={(record) => { void selectModel(record); }}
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
