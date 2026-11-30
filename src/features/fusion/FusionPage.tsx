import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { History, LoaderCircle, Mouse, Sparkles, Volume2, WandSparkles, X } from 'lucide-react';
import { useFusionStore } from './fusion-store';
import { usePointCloudGeneration } from '../generation/hooks/use-point-cloud-generation';

const FusionScene = lazy(() => import('../../scene/FusionScene').then((module) => ({ default: module.FusionScene })));

const itemNames = {
  clock: '闹钟',
  sapling: '树苗',
  tree: '时光古树',
} as const;

export function FusionPage() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const selectedLeft = useFusionStore((state) => state.selectedLeft);
  const selectedRight = useFusionStore((state) => state.selectedRight);
  const status = useFusionStore((state) => state.status);
  const history = useFusionStore((state) => state.history);
  const selectItem = useFusionStore((state) => state.selectItem);
  const fuse = useFusionStore((state) => state.fuse);
  const pointCloudGeneration = usePointCloudGeneration();
  const [printedPoints, setPrintedPoints] = useState(0);
  const [appliedVersion, setAppliedVersion] = useState(0);

  useEffect(() => {
    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
    timeline.fromTo(headerRef.current, { y: -18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 });
    timeline.fromTo(actionRef.current, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8 }, '-=0.35');
    return () => {
      timeline.kill();
    };
  }, []);

  const buttonLabel = status === 'fusing' ? '正在融合…' : status === 'completed' ? '融合成功 ✦' : '再次融合';

  return (
    <main className="fusion-app">
      <div className="scene-wrap" aria-label="可拖动旋转的三维融合场景">
        <Suspense fallback={<div className="scene-loading" role="status">正在唤醒星界…</div>}>
          <FusionScene
            leftItem={selectedLeft}
            rightItem={selectedRight}
            isFusing={status === 'fusing' || pointCloudGeneration.status === 'running' || pointCloudGeneration.status === 'reconnecting'}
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

      <section className="item-label item-label--left" aria-label={`左侧融合素材：${itemNames[selectedLeft]}`}>
        <span className="label-kicker">素材一</span>
        <strong>{itemNames[selectedLeft]}</strong>
        <span className="label-line" />
      </section>
      <section className="item-label item-label--right" aria-label={`右侧融合素材：${itemNames[selectedRight]}`}>
        <span className="label-kicker">素材二</span>
        <strong>{itemNames[selectedRight]}</strong>
        <span className="label-line" />
      </section>
      <section className="item-label item-label--center" aria-label="融合结果：时光古树">
        <span className="label-kicker">未知的可能</span>
        <strong>时光古树</strong>
        <span className="label-line" />
      </section>

      <div className="scene-caption scene-caption--left"><span className="caption-diamond" /> 选择素材</div>
      <div className="scene-caption scene-caption--right"><span className="caption-diamond" /> 选择素材</div>

      <div className="bottom-control" ref={actionRef}>
        <button className={`fusion-button ${status === 'fusing' ? 'fusion-button--loading' : ''} ${status === 'completed' ? 'fusion-button--success' : ''}`} type="button" onClick={fuse} disabled={status !== 'idle'}>
          <span className="button-star button-star--left">✦</span>
          <span>{buttonLabel}</span>
          <span className="button-star button-star--right">✦</span>
        </button>
        <div className="drag-hint"><span className="hint-rule" /><Mouse size={20} strokeWidth={1.5} /><span>拖动旋转</span><span className="hint-rule" /></div>
      </div>

      <div className="utility-buttons">
        <button
          type="button"
          aria-label="使用演示图生成实时点云"
          title="生成实时点云（内置演示图）"
          className="utility-button point-cloud-launch"
          onClick={() => { setPrintedPoints(0); setAppliedVersion(0); void pointCloudGeneration.startDemo(); }}
          disabled={pointCloudGeneration.status === 'submitting' || pointCloudGeneration.status === 'running' || pointCloudGeneration.status === 'reconnecting'}
        >
          {pointCloudGeneration.status === 'submitting' ? <LoaderCircle size={17} className="spin" /> : <WandSparkles size={17} />}
        </button>
        <button type="button" aria-label="切换音效" className="utility-button"><Volume2 size={17} /></button>
        <span className="utility-divider" />
        <span className="realm-label"><i /> 星界 · 01</span>
      </div>

      {pointCloudGeneration.status !== 'idle' && (
        <section className="generation-status-card" aria-live="polite" aria-label="实时点云生成状态">
          <div className="generation-status-heading">
            <span className={`generation-state-dot generation-state-dot--${pointCloudGeneration.status}`} />
            <strong>
              {pointCloudGeneration.status === 'submitting' ? '准备推理任务' : pointCloudGeneration.status === 'completed' ? '点云生成完成' : pointCloudGeneration.status === 'failed' ? '生成遇到问题' : pointCloudGeneration.status === 'reconnecting' ? '正在恢复实时连接' : '正在生成点云'}
            </strong>
            <span>{pointCloudGeneration.completedSteps}/{pointCloudGeneration.totalSteps}</span>
          </div>
          <div className="generation-progress-track"><i style={{ width: `${Math.min(100, pointCloudGeneration.completedSteps / pointCloudGeneration.totalSteps * 100)}%` }} /></div>
          <p>
            {pointCloudGeneration.cloud
              ? `中间预览 ${pointCloudGeneration.cloud.version} · 第 ${pointCloudGeneration.cloud.sourceStep} 步 · 已呈现 ${printedPoints.toLocaleString()}/${pointCloudGeneration.cloud.pointCount.toLocaleString()} 点${appliedVersion >= pointCloudGeneration.cloud.version ? ' · 预览完成' : ''}`
              : '使用内置演示图启动图生 3D；无需上传本地文件。'}
          </p>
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
            <div className="history-list">
              {history.map((record, index) => (
                <article className="history-card" key={record.id}>
                  <span className={`history-icon history-icon--${index % 3}`}>{record.icon}</span>
                  <div className="history-card-copy"><strong>{record.name}</strong><span>{record.time}</span></div>
                  <span className="history-arrow">↗</span>
                </article>
              ))}
            </div>
            <div className="drawer-footer"><span className="footer-star">✧</span> 共收藏 {history.length} 件奇迹</div>
          </aside>
        </div>
      )}
    </main>
  );
}
