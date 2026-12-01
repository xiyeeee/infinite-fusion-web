import { authFetch, authenticatedUrl } from '../../auth/session';

export interface CreatePointCloudTaskResponse {
  taskId: string;
  status: string;
  snapshotPath: string;
  eventsPath: string;
}

export interface CreateFusionTaskResponse extends CreatePointCloudTaskResponse {
  prompt: string;
}

export interface PointCloudData {
  taskId: string;
  previewVersion: number;
  sourceStep: number;
  pointCount: number;
  positions: number[][];
}

export interface GenerationTaskSummary {
  taskId: string;
  prompt: string;
  status: string;
  createdAt: string;
  hasModel: boolean;
  resultPath: string | null;
}

export const createPointCloudTask = async (generatedImageDataUrl: string, prompt: string, signal?: AbortSignal): Promise<CreatePointCloudTaskResponse> => {
  const response = await authFetch('/api/generation/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, generatedImageDataUrl }),
    signal,
  });
  if (!response.ok) throw new Error(await response.text() || '无法启动 3D 模型推理');
  return response.json() as Promise<CreatePointCloudTaskResponse>;
};

export const createFusionTask = async (taskIds: string[], signal?: AbortSignal): Promise<CreateFusionTaskResponse> => {
  const response = await authFetch('/api/generation/fusions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ taskIds }),
    signal,
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as { detail?: string; error?: { message?: string } } | null;
    throw new Error(failure?.error?.message ?? failure?.detail ?? '无法启动融合');
  }
  const result = await response.json() as CreateFusionTaskResponse;
  if (!result || typeof result.taskId !== 'string' || typeof result.prompt !== 'string') throw new Error('融合服务返回了无效任务');
  return result;
};

export const listGenerationTasks = async (signal?: AbortSignal): Promise<GenerationTaskSummary[]> => {
  const response = await authFetch('/api/generation/tasks', { signal });
  if (!response.ok) throw new Error('无法读取模型记录');
  return response.json() as Promise<GenerationTaskSummary[]>;
};

export const getPointCloudPreview = async (taskId: string, version: number, signal: AbortSignal): Promise<PointCloudData> => {
  const response = await authFetch(`/api/generation/tasks/${encodeURIComponent(taskId)}/previews/${version}`, { signal });
  if (!response.ok) throw new Error('无法恢复点云预览');
  return response.json() as Promise<PointCloudData>;
};

export const fetchTaskResult = async (taskId: string, signal?: AbortSignal): Promise<Blob> => {
  const response = await authFetch(`/api/generation/tasks/${encodeURIComponent(taskId)}/result`, { signal });
  if (!response.ok) {
    if (response.status === 409) throw new Error('3D 模型仍在生成，请稍候');
    throw new Error(await response.text() || '无法读取 3D 模型');
  }
  return response.blob();
};

export const conceptImageUrl = (taskId: string): string =>
  authenticatedUrl(`/api/generation/tasks/${encodeURIComponent(taskId)}/concept`);
