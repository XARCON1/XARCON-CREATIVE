import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { Symbol } from "./Logo";

export default function ImmersiveWorld() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let cancelled = false;
    let started = false;
    let dispose: (() => void) | undefined;
    const root = host.closest<HTMLElement>(".immersive-home");
    const hero = root?.querySelector<HTMLElement>(".hero");
    const shouldStart = () => {
      if (started || cancelled || document.hidden) return;
      // The photograph covers the 3D world at the top of the home page.
      // Start before the first section where the sculpture becomes visible.
      if (hero && !reduced && hero.getBoundingClientRect().top > -hero.clientHeight * 0.08) return;
      started = true;
      window.removeEventListener("scroll", shouldStart);
      window.removeEventListener("resize", shouldStart);
      document.removeEventListener("visibilitychange", shouldStart);
      import("../graphics/world").then(({ mountWorld }) => {
        if (cancelled) return;
        try {
          dispose = mountWorld(host, Boolean(reduced));
        } catch {
          host.dataset.sceneState = "fallback";
        }
      }).catch(() => { if (!cancelled) host.dataset.sceneState = "fallback"; });
    };
    // Keep the original static brand fallback while the renderer is not needed.
    host.dataset.sceneState = "loading";
    window.addEventListener("scroll", shouldStart, { passive: true });
    window.addEventListener("resize", shouldStart, { passive: true });
    document.addEventListener("visibilitychange", shouldStart);
    shouldStart();
    return () => {
      cancelled = true;
      window.removeEventListener("scroll", shouldStart);
      window.removeEventListener("resize", shouldStart);
      document.removeEventListener("visibilitychange", shouldStart);
      dispose?.();
    };
  }, [reduced]);
  return (
    <div className="immersive-world" ref={ref} aria-hidden="true" data-scene-state="loading">
      <div className="world-atmosphere" />
      <div className="world-fallback"><Symbol /></div>
      <div className="world-vignette" />
    </div>
  );
}
