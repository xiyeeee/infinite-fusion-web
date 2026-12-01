const FALLBACK_TINT = '#d5b57c';

/** 从概念图取样主色，作为无贴图 GLB 的预览材质颜色。 */
export const extractImageTint = async (dataUrl: string): Promise<string> => {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();

  const size = 24;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return FALLBACK_TINT;

  context.drawImage(image, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;

  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = pixels[index + 3];
    if (alpha < 32) continue;
    const r = pixels[index];
    const g = pixels[index + 1];
    const b = pixels[index + 2];
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // 跳过接近纯白或纯黑的背景像素，尽量取主体颜色。
    if (luminance > 0.9 || luminance < 0.06) continue;
    red += r;
    green += g;
    blue += b;
    count += 1;
  }

  if (count === 0) return FALLBACK_TINT;
  const toHex = (value: number) => Math.round(value / count).toString(16).padStart(2, '0');
  return `#${toHex(red)}${toHex(green)}${toHex(blue)}`;
};
