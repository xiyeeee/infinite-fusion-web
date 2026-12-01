import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowRight, Box, History, LoaderCircle, Mouse, RefreshCw, Sparkles, Volume2, WandSparkles, X } from 'lucide-react';
import { useFusionStore } from './fusion-store';
import { usePointCloudGeneration } from '../generation/hooks/use-point-cloud-generation';
import { useTextToImageAgent } from '../generation/hooks/use-text-to-image-agent';
import { extractImageTint } from '../generation/lib/image-color';

const FusionScene = lazy(() => import('../../scene/FusionScene').then((module) => ({ default: module.FusionScene })));

const itemNames = {
  empty: '等待创作',
  clock: '闹钟',
  sapling: '树苗',
} as const;

export function FusionPage() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const selectedLeft = useFusionStore((state) => state.selectedLeft);
  const selectedRight = useFusionStore((state) => state.selectedRight);
  const history = useFusionStore((state) => state.history);
  const selectItem = useFusionStore((state) => state.selectItem);
  const pointCloudGeneration = usePointCloudGeneration();
  const textToImage = useTextToImageAgent();
  const [printedPoints, setPrintedPoints] = useState(0);
  const [appliedVersion, setAppliedVersion] = useState(0);
  const [modelTint, setModelTint] = useState('#d5b57c');

  useEffect(() => {
    if (!textToImage.conceptImage) return;
    let cancelled = false;
    void extractImageTint(textToImage.conceptImage.imageDataUrl)
      .then((color) => { if (!cancelled) setModelTint(color); })
      .catch(() => { /* 取样失败时保留默认金色。 */ });
    return () => { cancelled = true; };
  }, [textToImage.conceptImage]);

  useEffect(() => {
    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
    timeline.fromTo(headerRef.current, { y: -18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 });
    timeline.fromTo(actionRef.current, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 }, '-=0.35');
    return () => {
      timeline.kill();
    };
  }, []);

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
      <div className="scene-wrap" aria-label="可拖动旋转的三维融合场景">
        <Suspense fallback={<div className="scene-loading" role="status">正在唤醒星界…</div>}>
          <FusionScene
            leftItem={selectedLeft}
            rightItem={selectedRight}
            isFusing={pointCloudGeneration.status === 'running' || pointCloudGeneration.status === 'reconnecting'}
            conceptImageDataUrl={textToImage.conceptImage?.imageDataUrl ?? null}
            modelUrl={pointCloudGeneration.modelUrl}
            modelTint={modelTint}
            pointCloud={pointCloudGeneration.cloud}
            onPointCloudApplied={setAppliedVersion}
            onPointCloudProgress={setPrintedPoints}
            onSelect={selectItem}
          />
        </Suspense>
      </div>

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

      <section className="item-label item-label--left" aria-label={`左侧素材槽：${itemNames[selectedLeft]}`}>
        <span className="label-kicker">素材槽 01</span>
        <strong>{itemNames[selectedLeft]}</strong>
        <span className="label-line" />
      </section>
      <section className="item-label item-label--right" aria-label={`右侧素材槽：${itemNames[selectedRight]}`}>
        <span className="label-kicker">素材槽 02</span>
        <strong>{itemNames[selectedRight]}</strong>
        <span className="label-line" />
      </section>
      <section className="item-label item-label--center" aria-label="AI 创作区域">
        <span className="label-kicker">{pointCloudGeneration.modelUrl ? '完整 3D 模型' : pointCloudGeneration.cloud ? '3D 实时预览' : textToImage.conceptImage ? '概念图已就绪' : '等待你的灵感'}</span>
        <strong>{pointCloudGeneration.modelUrl ? '模型已生成' : pointCloudGeneration.cloud ? '实体正在成形' : textToImage.conceptImage ? '准备生成 3D' : '从文字开始'}</strong>
        <span className="label-line" />
      </section>

      <div className="scene-caption scene-caption--left"><span className="caption-diamond" /> 选择素材</div>
      <div className="scene-caption scene-caption--right"><span className="caption-diamond" /> 选择素材</div>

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
              <button type="button" className="create-model-button" onClick={buildThreeDimensionalModel} disabled={pointCloudGeneration.status === 'submitting' || pointCloudGeneration.status === 'running' || pointCloudGeneration.status === 'reconnecting'}>
                {pointCloudGeneration.status === 'submitting' ? <LoaderCircle size={16} className="spin" /> : <Box size={16} />}
                {pointCloudGeneration.status === 'submitting' ? '正在提交' : '生成 3D 模型'} <ArrowRight size={15} />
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

      {pointCloudGeneration.status !== 'idle' && (
        <section className="generation-status-card" aria-live="polite" aria-label="实时点云生成状态">
          <div className="generation-status-heading">
            <span className={`generation-state-dot generation-state-dot--${pointCloudGeneration.status}`} />
            <strong>
              {pointCloudGeneration.status === 'submitting' ? '准备推理任务' : pointCloudGeneration.modelLoading ? '正在读取完整模型' : pointCloudGeneration.modelUrl ? '3D 模型已生成' : pointCloudGeneration.status === 'completed' ? '点云生成完成' : pointCloudGeneration.status === 'failed' ? '生成遇到问题' : pointCloudGeneration.status === 'reconnecting' ? '正在恢复实时连接' : '正在生成点云'}
            </strong>
            <span>{pointCloudGeneration.completedSteps}/{pointCloudGeneration.totalSteps}</span>
          </div>
          <div className="generation-progress-track"><i style={{ width: `${Math.min(100, pointCloudGeneration.completedSteps / pointCloudGeneration.totalSteps * 100)}%` }} /></div>
          <p>
            {pointCloudGeneration.modelUrl
              ? '完整几何模型已生成；当前使用概念图主色作为预览材质，未进行贴图烘焙。'
              : pointCloudGeneration.cloud
                ? `中间预览 ${pointCloudGeneration.cloud.version} · 第 ${pointCloudGeneration.cloud.sourceStep} 步 · 已呈现 ${printedPoints.toLocaleString()}/${pointCloudGeneration.cloud.pointCount.toLocaleString()} 点${appliedVersion >= pointCloudGeneration.cloud.version ? ' · 预览完成' : ''}`
                : '正在将确认后的 AI 概念图提交给图生 3D 服务。'}
          </p>
          {pointCloudGeneration.modelUrl && (
            <a className="model-download" href={pointCloudGeneration.modelUrl} download={`infinite-fusion-${pointCloudGeneration.taskId ?? 'model'}.glb`}>
              下载 GLB 模型
            </a>
          )}
          {pointCloudGeneration.error && <p className="generation-error">{pointCloudGeneration.error}</p>}
        </section>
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
