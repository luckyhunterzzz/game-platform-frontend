import type { PercentCrop } from 'react-image-crop';

export type ImageSize = { width: number; height: number };

// Map both edges to the original pixels, independent of preview zoom and screen size.
export function pixelBounds(crop: PercentCrop, size: ImageSize) {
  const edge = (percent: number, length: number) =>
    Math.round(Math.max(0, Math.min(100, percent)) * length / 100);
  const x = edge(crop.x, size.width);
  const y = edge(crop.y, size.height);
  return {
    x, y,
    width: edge(crop.x + crop.width, size.width) - x,
    height: edge(crop.y + crop.height, size.height) - y,
  };
}

export async function cropScreenshot(image: HTMLImageElement, bounds: ReturnType<typeof pixelBounds>) {
  const { x, y, width, height } = bounds;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.drawImage(image, x, y, width, height, 0, 0, width, height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png');
  });
}
