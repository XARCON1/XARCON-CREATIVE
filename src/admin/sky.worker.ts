import { drawPlane, type SkyLayer, type SkySize } from "./skyArtwork";

self.onmessage = ({ data }: MessageEvent<SkySize>) => {
  const { width, height, scale } = data;
  for (let index = 0; index < 2; index++) {
    const canvas = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D unavailable");
    ctx.scale(scale, scale);
    const paths = drawPlane(ctx, width, height, index === 1);
    const bitmap = canvas.transferToImageBitmap();
    const layer: SkyLayer = { index, paths, bitmap };
    self.postMessage(layer, { transfer: [bitmap] });
  }
};
