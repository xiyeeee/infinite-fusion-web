import { authFetch } from '../../auth/session';

export interface ConceptImage {
  imageDataUrl: string;
  revisedPrompt: string;
  agentModel: string;
  imageModel: string;
}

export const generateConceptImage = async (prompt: string, signal: AbortSignal): Promise<ConceptImage> => {
  const response = await authFetch('/api/generation/images', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
    signal,
  });
  if (!response.ok) {
    if (response.status === 402) {
      throw new Error('图像生成服务余额不足或当前模型未授权，请检查服务商账户与模型权限');
    }
    const failure = await response.json().catch(() => null) as { detail?: string; error?: { message?: string } } | null;
    throw new Error(failure?.error?.message ?? failure?.detail ?? '概念图生成失败，请稍后重试');
  }

  const result: unknown = await response.json();
  if (!result || typeof result !== 'object') throw new Error('文生图服务返回了无效结果');
  const image = result as Record<string, unknown>;
  if (typeof image.imageDataUrl !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(image.imageDataUrl)) {
    throw new Error('文生图服务没有返回有效 PNG/JPEG 图片');
  }
  return {
    imageDataUrl: image.imageDataUrl,
    revisedPrompt: typeof image.revisedPrompt === 'string' ? image.revisedPrompt : prompt,
    agentModel: typeof image.agentModel === 'string' ? image.agentModel : 'text-to-image-agent',
    imageModel: typeof image.imageModel === 'string' ? image.imageModel : 'image-generation',
  };
};
