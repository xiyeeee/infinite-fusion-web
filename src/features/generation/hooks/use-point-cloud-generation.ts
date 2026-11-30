import { useCallback, useEffect, useRef, useState } from 'react';
import { createPointCloudTask, getPointCloudPreview, loadBundledDemoImage } from '../lib/point-cloud-api';
import type { PointCloudData } from '../lib/point-cloud-api';

export interface RealtimePointCloud {
  taskId: string;
  version: number;
  sourceStep: number;
  pointCount: number;
  positions: Float32Array;
}

export type PointCloudTaskStatus = 'idle' | 'submitting' | 'queued' | 'running' | 'completed' | 'failed' | 'reconnecting';

interface PointCloudGenerationState {
  taskId: string | null;
  status: PointCloudTaskStatus;
  completedSteps: number;
  totalSteps: number;
  cloud: RealtimePointCloud | null;
  error: string | null;
}

const initialState: PointCloudGenerationState = {
  taskId: null,
  status: 'idle',
  completedSteps: 0,
  totalSteps: 30,
  cloud: null,
  error: null,
};

const parsePointCloud = (data: PointCloudData): RealtimePointCloud => {
  if (!Array.isArray(data.positions) || data.positions.length !== data.pointCount || data.pointCount < 1 || data.pointCount > 5000) {
    throw new Error('推理服务返回的点云数量无效');
  }
  const positions = new Float32Array(data.pointCount * 3);
  data.positions.forEach((point, index) => {
    if (point.length !== 3 || point.some((value) => !Number.isFinite(value))) throw new Error('推理服务返回了无效坐标');
    positions.set(point, index * 3);
  });
  return { taskId: data.taskId, version: data.previewVersion, sourceStep: data.sourceStep, pointCount: data.pointCount, positions };
};

export function usePointCloudGeneration() {
  const [state, setState] = useState(initialState);
  const socketRef = useRef<WebSocket | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const sequenceRef = useRef(-1);
  const retryCountRef = useRef(0);
  const terminalRef = useRef(false);

  const startFromGeneratedImage = useCallback(async (generatedImageDataUrl: string) => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    socketRef.current?.close(1000, 'new task');
    setState({ ...initialState, status: 'submitting' });
    terminalRef.current = false;
    try {
      const created = await createPointCloudTask(generatedImageDataUrl, abortRef.current.signal);
      sequenceRef.current = -1;
      retryCountRef.current = 0;
      setState((previous) => ({ ...previous, taskId: created.taskId, status: 'queued', error: null }));
    } catch (error) {
      if (abortRef.current.signal.aborted) return;
      setState((previous) => ({ ...previous, status: 'failed', error: error instanceof Error ? error.message : '无法启动模型推理' }));
    }
  }, []);

  const startDemo = useCallback(async () => {
    setState((previous) => ({ ...previous, status: 'submitting', error: null }));
    try {
      const generatedImageDataUrl = await loadBundledDemoImage();
      await startFromGeneratedImage(generatedImageDataUrl);
    } catch (error) {
      setState((previous) => ({ ...previous, status: 'failed', error: error instanceof Error ? error.message : '无法加载点云演示输入' }));
    }
  }, [startFromGeneratedImage]);

  useEffect(() => {
    const taskId = state.taskId;
    if (!taskId) return;
    let disposed = false;

    const loadPreview = async (version: number) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const preview = await getPointCloudPreview(taskId, version, controller.signal);
        if (!disposed) setState((current) => ({ ...current, cloud: parsePointCloud(preview) }));
      } catch (error) {
        if (!disposed && !controller.signal.aborted) setState((current) => ({ ...current, error: error instanceof Error ? error.message : '点云预览恢复失败' }));
      }
    };

    const connect = () => {
      if (disposed) return;
      const socketProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${socketProtocol}//${window.location.host}/ws/generation/tasks/${encodeURIComponent(taskId)}/events`);
      socketRef.current = socket;
      socket.onopen = () => {
        retryCountRef.current = 0;
        setState((current) => ({ ...current, status: 'running' }));
      };
      socket.onmessage = (message) => {
        try {
          const event: unknown = JSON.parse(String(message.data));
          if (!event || typeof event !== 'object' || !('type' in event)) return;
          const envelope = event as Record<string, unknown>;
          if (envelope.type !== 'error' && envelope.taskId !== taskId) return;
          if (typeof envelope.sequence === 'number') {
            if (envelope.type !== 'task_snapshot' && sequenceRef.current >= 0 && envelope.sequence > sequenceRef.current + 1) {
              socket.close(4000, 'event sequence gap');
              return;
            }
            sequenceRef.current = Math.max(sequenceRef.current, envelope.sequence);
          }
          if (envelope.type === 'task_snapshot' && envelope.payload && typeof envelope.payload === 'object') {
            const payload = envelope.payload as Record<string, unknown>;
            const snapshotStatus = payload.status;
            if (typeof snapshotStatus === 'string') {
              const status = snapshotStatus === 'queued' ? 'queued' : snapshotStatus === 'completed' ? 'completed' : snapshotStatus === 'failed' ? 'failed' : 'running';
              terminalRef.current = status === 'completed' || status === 'failed';
              setState((current) => ({
                ...current,
                status,
                completedSteps: typeof envelope.completedSteps === 'number' ? envelope.completedSteps : current.completedSteps,
                totalSteps: typeof envelope.totalSteps === 'number' ? envelope.totalSteps : current.totalSteps,
              }));
            }
            const preview = payload.latestPreview;
            if (preview && typeof preview === 'object' && 'version' in preview && typeof preview.version === 'number') void loadPreview(preview.version);
          } else if (envelope.type === 'sampling_step' && typeof envelope.completedSteps === 'number' && typeof envelope.totalSteps === 'number') {
            setState((current) => ({ ...current, status: 'running', completedSteps: envelope.completedSteps as number, totalSteps: envelope.totalSteps as number }));
          } else if (envelope.type === 'preview_ready' && typeof envelope.previewVersion === 'number' && envelope.payload && typeof envelope.payload === 'object') {
            const payload = envelope.payload as Record<string, unknown>;
            if (Array.isArray(payload.positions) && typeof payload.pointCount === 'number' && typeof payload.sourceStep === 'number') {
              const cloud = parsePointCloud({ taskId, previewVersion: envelope.previewVersion, sourceStep: payload.sourceStep, pointCount: payload.pointCount, positions: payload.positions as number[][] });
              setState((current) => ({ ...current, status: 'running', cloud, error: null }));
            }
          } else if (envelope.type === 'task_completed') {
            terminalRef.current = true;
            setState((current) => ({ ...current, status: 'completed' }));
          } else if (envelope.type === 'task_failed') {
            terminalRef.current = true;
            const payload = envelope.payload && typeof envelope.payload === 'object' ? envelope.payload as Record<string, unknown> : {};
            setState((current) => ({ ...current, status: 'failed', error: typeof payload.message === 'string' ? payload.message : '3D 模型推理失败' }));
          } else if (envelope.type === 'error') {
            terminalRef.current = true;
            setState((current) => ({ ...current, status: 'failed', error: typeof envelope.message === 'string' ? envelope.message : '实时推理连接失败' }));
          }
        } catch (error) {
          setState((current) => ({ ...current, error: error instanceof Error ? error.message : '实时消息无效' }));
        }
      };
      socket.onclose = () => {
        if (disposed || terminalRef.current) return;
        setState((current) => current.status === 'completed' || current.status === 'failed' ? current : { ...current, status: 'reconnecting' });
        if (retryCountRef.current >= 8) {
          setState((current) => ({ ...current, status: 'failed', error: '实时连接中断次数过多，可重新启动点云生成' }));
          return;
        }
        const delay = Math.min(1000 * 2 ** retryCountRef.current, 15000);
        retryCountRef.current += 1;
        retryTimerRef.current = window.setTimeout(connect, delay);
      };
      socket.onerror = () => socket.close();
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
      socketRef.current?.close(1000, 'component unmounted');
      abortRef.current?.abort();
    };
  }, [state.taskId]);

  return { ...state, startDemo, startFromGeneratedImage };
}
