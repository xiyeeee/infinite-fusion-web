export interface CreatePointCloudTaskResponse {
  taskId: string;
  status: string;
  snapshotPath: string;
  eventsPath: string;
}

export interface PointCloudData {
  taskId: string;
  previewVersion: number;
  sourceStep: number;
  pointCount: number;
  positions: number[][];
}

export const createPointCloudTask = async (generatedImageDataUrl: string, signal?: AbortSignal): Promise<CreatePointCloudTaskResponse> => {
  const response = await fetch('/api/generation/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ generatedImageDataUrl }),
    signal,
  });
  if (!response.ok) throw new Error(await response.text() || '无法启动 3D 模型推理');
  return response.json() as Promise<CreatePointCloudTaskResponse>;
};

export const getPointCloudPreview = async (taskId: string, version: number, signal: AbortSignal): Promise<PointCloudData> => {
  const response = await fetch(`/api/generation/tasks/${encodeURIComponent(taskId)}/previews/${version}`, { signal });
  if (!response.ok) throw new Error('无法恢复点云预览');
  return response.json() as Promise<PointCloudData>;
};

export const fetchTaskResult = async (taskId: string, signal?: AbortSignal): Promise<Blob> => {
  const response = await fetch(`/api/generation/tasks/${encodeURIComponent(taskId)}/result`, { signal });
  if (!response.ok) {
    if (response.status === 409) throw new Error('3D 模型仍在生成，请稍候');
    throw new Error(await response.text() || '无法读取 3D 模型');
  }
  return response.blob();
};
