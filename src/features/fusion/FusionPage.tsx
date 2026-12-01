import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowRight, Box, History, LoaderCircle, Mouse, RefreshCw, Sparkles, Volume2, WandSparkles, X } from 'lucide-react';
import { useFusionStore } from './fusion-store';
import { usePointCloudGeneration } from '../generation/hooks/use-point-cloud-generation';
import { useTextToImageAgent } from '../generation/hooks/use-text-to-image-agent';
import { extractImageTint } from '../generation/lib/image-color';

const GenerationViewport = lazy(() =>
  import('../generation/components/generation-viewport').then((module) => ({ default: module.GenerationViewport })),
);

export function FusionPage() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const history = useFusionStore((state) => state.history);
  const pointCloudGeneration = usePointCloudGeneration();
  const textToImage = useTextToImageAgent();
  const [printedPoints, setPrintedPoints] = useState(0);
  const [appliedVersion, setAppliedVersion] = useState(0);
  const [modelTint, setModelTint] = useState('#d5b57c');

  useEffect(() => {
    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
    timeline.fromTo(headerRef.current, { y: -18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 });
    timeline.fromTo(actionRef.current, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 }, '-=0.35');
    return () => {
      timeline.kill();
    };
  }, []);

  useEffect(() => {
    if (!textToImage.conceptImage) return;
    let cancelled = false;
    void extractImageTint(textToImage.conceptImage.imageDataUrl)
      .then((color) => { if (!cancelled) setModelTint(color); })
      .catch(() => { /* 取样失败时保留默认金色。 */ });
    return () => { cancelled = true; };
  }, [textToImage.conceptImage]);

  const buildThreeDimensionalModel = () => {
    if (!textToImage.conceptImage) return;
    setPrintedPoints(0);
    setAppliedVersion(0);
    void pointCloudGeneration.startFromGeneratedImage(textToImage.conceptImage.imageDataUrl);
  };

  const generateConceptImage = () => {
    pointCloudGeneration.reset();
    void textToImage.generate(prompt);
  };

  const pointCloudBusy = ['submitting', 'queued', 'running', 'reconnecting'].includes(pointCloudGeneration.status);

  const examplePrompts = [
    '一枚漂浮的星河罗盘，黄铜与蓝色水晶制成',
    '一株长着月亮花朵的微型奇幻盆栽',
    '一只由琥珀和齿轮构成的时间守护兽',
  ];

  return (
    <main className="fusion-app">
      <Suspense fallback={<div className="scene-loading" role="status">正在唤醒星界…</div>}>
        <GenerationViewport
          status={pointCloudGeneration.status}
          stage={pointCloudGeneration.stage}
          taskId={pointCloudGeneration.taskId}
          startedAt={pointCloudGeneration.startedAt}
          finishedAt={pointCloudGeneration.finishedAt}
          completedSteps={pointCloudGeneration.completedSteps}
          totalSteps={pointCloudGeneration.totalSteps}
          cloud={pointCloudGeneration.cloud}
          modelUrl={pointCloudGeneration.modelUrl}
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

      <div className="creation-panel" ref={actionRef}>
        <div className="creation-panel-heading">
          <span className="creation-step">01</span>
          <div><strong>从一句灵感开始</strong><span>Describe your creation</span></div>
          <Sparkles size={17} aria-hidden="true" />
        </div>
        <label className="prompt-label" htmlFor="creation-prompt">描述你想创造的模型</label>
        <textarea
          id="creation-prompt"
          className="prompt-input"
          value={prompt}
          onChange={(event) => {
            setPrompt(event.target.value.slice(0, 800));
            if (textToImage.conceptImage) {
              textToImage.reset();
              pointCloudGeneration.reset();
            }
          }}
          placeholder="例如：一枚由星云水晶打造、悬浮在空中的古老罗盘……"
          maxLength={800}
          rows={2}
          disabled={textToImage.status === 'generating' || pointCloudBusy}
        />
        {!textToImage.conceptImage && (
          <div className="prompt-suggestions" aria-label="灵感示例">
            {examplePrompts.map((example) => (
              <button key={example} type="button" className="prompt-chip" onClick={() => setPrompt(example)} disabled={textToImage.status === 'generating' || pointCloudBusy}>{example}</button>
            ))}
          </div>
        )}

        {textToImage.conceptImage && (
          <div className="concept-preview">
            <img src={textToImage.conceptImage.imageDataUrl} alt={`AI 生成的概念图：${prompt}`} />
            <div className="concept-preview-copy">
              <span className="concept-preview-kicker"><i /> CONCEPT IMAGE READY</span>
              <p>{textToImage.conceptImage.revisedPrompt}</p>
              <small>由 {textToImage.conceptImage.imageModel} 生成</small>
            </div>
          </div>
        )}

        {textToImage.error && <p className="generation-error" role="alert">{textToImage.error}</p>}

        <div className="creation-panel-actions">
          <span className="prompt-counter">{prompt.length}/800 · 不需要上传文件</span>
          {textToImage.conceptImage ? (
            <div className="concept-actions">
              <button type="button" className="regenerate-button" onClick={generateConceptImage} disabled={!prompt.trim() || textToImage.status === 'generating' || pointCloudBusy}>
                {textToImage.status === 'generating' ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />} 重绘
              </button>
              <button type="button" className="create-model-button" onClick={buildThreeDimensionalModel} disabled={pointCloudBusy}>
                {pointCloudBusy ? <LoaderCircle size={16} className="spin" /> : <Box size={16} />}
                {pointCloudBusy ? '正在生成' : pointCloudGeneration.modelUrl ? '重新生成 3D' : '生成 3D 模型'} <ArrowRight size={15} />
              </button>
            </div>
          ) : (
            <button type="button" className="create-model-button" onClick={generateConceptImage} disabled={!prompt.trim() || textToImage.status === 'generating' || pointCloudBusy}>
              {textToImage.status === 'generating' ? <LoaderCircle size={16} className="spin" /> : <WandSparkles size={16} />}
              {textToImage.status === 'generating' ? '正在绘制概念图…' : '生成概念图'} <ArrowRight size={15} />
            </button>
          )}
        </div>
        <div className="drag-hint"><span className="hint-rule" /><Mouse size={18} strokeWidth={1.5} /><span>拖动旋转 · 滚轮缩放</span><span className="hint-rule" /></div>
      </div>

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
