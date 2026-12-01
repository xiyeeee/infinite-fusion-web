import { useCallback, useEffect, useRef, useState } from 'react';
import { createFusionTask, createPointCloudTask, fetchTaskResult, getPointCloudPreview } from '../lib/point-cloud-api';
import { getToken } from '../../auth/session';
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
  stage: string | null;
  startedAt: number | null;
  finishedAt: number | null;
  completedSteps: number;
  totalSteps: number;
  cloud: RealtimePointCloud | null;
  modelUrl: string | null;
  modelLoading: boolean;
  error: string | null;
}

const initialState: PointCloudGenerationState = {
  taskId: null,
  status: 'idle',
  stage: null,
  startedAt: null,
  finishedAt: null,
  completedSteps: 0,
  totalSteps: 30,
  cloud: null,
  modelUrl: null,
  modelLoading: false,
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
  const modelUrlRef = useRef<string | null>(null);

  const replaceModelUrl = useCallback((url: string | null) => {
    if (modelUrlRef.current) URL.revokeObjectURL(modelUrlRef.current);
    modelUrlRef.current = url;
    setState((current) => ({ ...current, modelUrl: url }));
  }, []);

  useEffect(() => () => {
    if (modelUrlRef.current) {
      URL.revokeObjectURL(modelUrlRef.current);
      modelUrlRef.current = null;
    }
  }, []);

  const startFromGeneratedImage = useCallback(async (generatedImageDataUrl: string, prompt: string) => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    socketRef.current?.close(1000, 'new task');
    replaceModelUrl(null);
    setState({ ...initialState, status: 'submitting', stage: 'submitting', startedAt: Date.now() });
    terminalRef.current = false;
    try {
      const created = await createPointCloudTask(generatedImageDataUrl, prompt, abortRef.current.signal);
      sequenceRef.current = -1;
      retryCountRef.current = 0;
      setState((previous) => ({ ...previous, taskId: created.taskId, status: 'queued', stage: 'queued', error: null }));
    } catch (error) {
      if (abortRef.current.signal.aborted) return;
      setState((previous) => ({ ...previous, status: 'failed', stage: 'failed', finishedAt: Date.now(), error: error instanceof Error ? error.message : '无法启动模型推理' }));
    }
  }, []);

  const startFusion = useCallback(async (taskIds: string[]): Promise<{ taskId: string; prompt: string } | null> => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    socketRef.current?.close(1000, 'new fusion task');
    replaceModelUrl(null);
    setState({ ...initialState, status: 'submitting', stage: 'submitting', startedAt: Date.now() });
    terminalRef.current = false;
    try {
      const created = await createFusionTask(taskIds, abortRef.current.signal);
      sequenceRef.current = -1;
      retryCountRef.current = 0;
      setState((previous) => ({ ...previous, taskId: created.taskId, status: 'queued', stage: 'queued', error: null }));
      return { taskId: created.taskId, prompt: created.prompt };
    } catch (error) {
      if (abortRef.current.signal.aborted) return null;
      setState((previous) => ({ ...previous, status: 'failed', stage: 'failed', finishedAt: Date.now(), error: error instanceof Error ? error.message : '无法启动融合' }));
      return null;
    }
  }, [replaceModelUrl]);

  const reset = useCallback(() => {
    terminalRef.current = true;
    abortRef.current?.abort();
    socketRef.current?.close(1000, 'point-cloud view reset');
    if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
    replaceModelUrl(null);
    setState(initialState);
  }, [replaceModelUrl]);

  useEffect(() => {
    const taskId = state.taskId;
    if (!taskId) return;
    let disposed = false;
    let resultController: AbortController | null = null;

    const loadResult = async () => {
      if (disposed) return;
      resultController?.abort();
      resultController = new AbortController();
      setState((current) => ({ ...current, modelLoading: true }));
      try {
        const blob = await fetchTaskResult(taskId, resultController.signal);
        if (disposed) return;
        const url = URL.createObjectURL(blob);
        if (disposed) {
          URL.revokeObjectURL(url);
          return;
        }
        replaceModelUrl(url);
        setState((current) => ({ ...current, status: 'completed', stage: 'completed', modelLoading: false, finishedAt: current.finishedAt ?? Date.now() }));
      } catch (error) {
        if (!disposed && !resultController.signal.aborted) {
          setState((current) => ({ ...current, modelLoading: false, error: error instanceof Error ? error.message : '3D 模型读取失败' }));
        }
      }
    };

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
      const token = getToken() ?? '';
      const socket = new WebSocket(`${socketProtocol}//${window.location.host}/ws/generation/tasks/${encodeURIComponent(taskId)}/events?access_token=${encodeURIComponent(token)}`);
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
              if (status === 'completed') void loadResult();
              setState((current) => ({
                ...current,
                status,
                stage: typeof envelope.stage === 'string' ? envelope.stage : current.stage,
                completedSteps: typeof envelope.completedSteps === 'number' ? envelope.completedSteps : current.completedSteps,
                totalSteps: typeof envelope.totalSteps === 'number' ? envelope.totalSteps : current.totalSteps,
                finishedAt: status === 'completed' || status === 'failed' ? (current.finishedAt ?? Date.now()) : current.finishedAt,
              }));
            }
            const preview = payload.latestPreview;
            if (preview && typeof preview === 'object' && 'version' in preview && typeof preview.version === 'number') void loadPreview(preview.version);
          } else if (envelope.type === 'sampling_step' && typeof envelope.completedSteps === 'number' && typeof envelope.totalSteps === 'number') {
            setState((current) => ({ ...current, status: 'running', stage: typeof envelope.stage === 'string' ? envelope.stage : 'sampling', completedSteps: envelope.completedSteps as number, totalSteps: envelope.totalSteps as number }));
          } else if (envelope.type === 'preview_ready' && typeof envelope.previewVersion === 'number' && envelope.payload && typeof envelope.payload === 'object') {
            const payload = envelope.payload as Record<string, unknown>;
            if (Array.isArray(payload.positions) && typeof payload.pointCount === 'number' && typeof payload.sourceStep === 'number') {
              const cloud = parsePointCloud({ taskId, previewVersion: envelope.previewVersion, sourceStep: payload.sourceStep, pointCount: payload.pointCount, positions: payload.positions as number[][] });
              setState((current) => ({ ...current, status: 'running', stage: 'sampling', cloud, error: null }));
            }
          } else if (envelope.type === 'task_completed') {
            terminalRef.current = true;
            void loadResult();
            setState((current) => ({ ...current, status: 'completed', stage: 'completed', finishedAt: current.finishedAt ?? Date.now() }));
          } else if (envelope.type === 'task_failed') {
            terminalRef.current = true;
            const payload = envelope.payload && typeof envelope.payload === 'object' ? envelope.payload as Record<string, unknown> : {};
            setState((current) => ({ ...current, status: 'failed', stage: 'failed', finishedAt: current.finishedAt ?? Date.now(), error: typeof payload.message === 'string' ? payload.message : '3D 模型推理失败' }));
          } else if ((envelope.type === 'finalizing' || envelope.type === 'result_saving') && typeof envelope.stage === 'string') {
            setState((current) => ({ ...current, stage: envelope.stage as string }));
          } else if (envelope.type === 'error') {
            terminalRef.current = true;
            setState((current) => ({ ...current, status: 'failed', stage: 'failed', finishedAt: current.finishedAt ?? Date.now(), error: typeof envelope.message === 'string' ? envelope.message : '实时推理连接失败' }));
          }
        } catch (error) {
          setState((current) => ({ ...current, error: error instanceof Error ? error.message : '实时消息无效' }));
        }
      };
      socket.onclose = () => {
        if (disposed || terminalRef.current) return;
        setState((current) => current.status === 'completed' || current.status === 'failed' ? current : { ...current, status: 'reconnecting' });
        if (retryCountRef.current >= 8) {
          setState((current) => ({ ...current, status: 'failed', stage: 'failed', finishedAt: current.finishedAt ?? Date.now(), error: '实时连接中断次数过多，可重新启动点云生成' }));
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
      resultController?.abort();
    };
  }, [state.taskId, replaceModelUrl]);

  return { ...state, reset, startFromGeneratedImage, startFusion };
}
