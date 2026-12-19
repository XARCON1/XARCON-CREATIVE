import { useEffect, useRef } from "react";
import { drawPlane, pulses, type SkyLayer, type SkySize } from "./skyArtwork";
import "./atmosphere.css";

// The bitmap and its light paths share coordinates. Only transforms and small
// moving highlights animate, never the thousands of samples in the artwork.
export default function AdminBackdrop() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sky = ref.current;
    if (!sky) return;
    const layers = sky.querySelectorAll("canvas");
    let worker: Worker | undefined;
    let timer: number;
    const setPaths = (canvas: HTMLCanvasElement, paths: string[]) => {
      canvas.parentElement?.querySelectorAll("i").forEach((node, i) => {
        node.style.offsetPath = `path("${paths[i]}")`;
      });
      canvas.parentElement?.classList.add("is-ready");
    };

    const render = () => {
      const width = layers[0].clientWidth, height = layers[0].clientHeight;
      if (!width || !height) return;
      const scale = Math.min(devicePixelRatio, 1.75, Math.sqrt(2800000 / (width * height)));
      const size: SkySize = { width, height, scale };
      const fallback = () => {
        worker?.terminate();
        layers.forEach((canvas, index) => {
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          ctx.scale(scale, scale);
          setPaths(canvas, drawPlane(ctx, width, height, index === 1));
        });
      };
      if (!window.OffscreenCanvas || !window.Worker) return fallback();
      try {
        const painter = new Worker(new URL("./sky.worker.ts", import.meta.url), { type: "module" });
        worker = painter;
        painter.onmessage = ({ data }: MessageEvent<SkyLayer>) => {
          const { index, bitmap, paths } = data;
          if (worker !== painter) return bitmap.close();
          const canvas = layers[index];
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
          bitmap.close();
          setPaths(canvas, paths);
          if (index === layers.length - 1) painter.terminate();
        };
        painter.onerror = () => { if (worker === painter) fallback(); };
        painter.postMessage(size);
      } catch {
        fallback();
      }
    };
    const resize = new ResizeObserver(() => {
      worker?.terminate();
      worker = undefined;
      clearTimeout(timer);
      timer = window.setTimeout(render, 100);
    });
    const visibility = () => sky.classList.toggle("is-paused", document.hidden);
    resize.observe(sky);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      resize.disconnect();
      clearTimeout(timer);
      worker?.terminate();
      worker = undefined;
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  return (
    <div className="hq-sky" aria-hidden="true" ref={ref}>
      {["far", "near"].map((plane) => (
        <div key={plane} className={`hq-sky-plane ${plane}`}>
          <canvas />
          {pulses.map((v, i) => (
            <i key={v} style={{ animationDuration: `${8 + (i * 5) % 11}s`, animationDelay: `-${2.25 + i * 5.17}s` }} />
          ))}
        </div>
      ))}
    </div>
  );
}
