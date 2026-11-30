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

export const loadBundledDemoImage = async (): Promise<string> => {
  const response = await fetch('/point-cloud-demo.png');
  if (!response.ok) throw new Error('点云演示图片加载失败');
  const image = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('演示图片读取失败'));
    reader.onerror = () => reject(new Error('演示图片读取失败'));
    reader.readAsDataURL(image);
  });
};
