import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

// Stable, deterministic positions keep the scene consistent across renders.
const flakes = Array.from({ length: 44 }, (_, i) => {
  const near = i % 7 === 0;
  const crystal = near || i % 3 === 0;
  const duration = (near ? 18 : 24) + (i * 7 % 17);
  return {
    crystal,
    style: {
      "--snow-x": ((i * 37 + 13) % 100) + "%",
      "--snow-size": (near ? 15 + i % 7 : crystal ? 8 + i % 5 : 2 + i % 4) + "px",
      "--snow-opacity": near ? .69 : crystal ? .44 : .38 + (i % 4) * .09,
      "--snow-duration": duration + "s",
      "--snow-delay": -(duration * ((i * 43 + 5) % 100) / 100) + "s",
      "--snow-drift": (i % 2 ? 1 : -1) * (22 + i * 17 % 76) + "px",
      "--snow-spin": (8 + i % 11) + "s",
      "--snow-rest": ((i * 29 + 7) % 96) + "%",
    } as CSSProperties,
  };
});

function Crystal() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    {[0,60,120].map(angle => <g key={angle} transform={`rotate(${angle} 12 12)`}><path d="M12 2v20M8.8 5.4l3.2 3.2 3.2-3.2M8.8 18.6l3.2-3.2 3.2 3.2"/></g>)}
    <circle cx="12" cy="12" r="2.2" />
  </svg>;
}

function Snowfall() {
  return <div className="launch-snow" aria-hidden="true">
    {flakes.map(({ crystal, style }, i) =>
      <span className="launch-snow-track" style={style} key={i}>
        <i className={"launch-snow-flake" + (crystal ? " is-crystal" : "")}>{crystal && <Crystal />}</i>
      </span>
    )}
  </div>;
}

/** Animation work pauses when the pricing stage or tab is not visible. */
export function ChristmasStage({ active, children }: { active: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inMotion, setInMotion] = useState(false);
  useEffect(() => {
    const stage = ref.current;
    if (!active || !stage) { setInMotion(false); return; }
    let inView = false;
    const update = () => setInMotion(inView && !document.hidden);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    if (observer) observer.observe(stage);
    else { inView = true; update(); }
    document.addEventListener("visibilitychange", update);
    return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, [active]);
  return <div ref={ref} className="launch-campaign-stage" data-motion={inMotion ? "running" : "paused"}>
    {active && <Snowfall />}
    {children}
  </div>;
}

/** Original vector illustration; gradients have instance-specific IDs. */
export function ChristmasHat() {
  const uid = useId();
  const felt = uid + "-felt", fur = uid + "-fur", pom = uid + "-pom";
  return <svg className="launch-price-hat" viewBox="0 0 110 81" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={felt} x1="0%" y1="0%" x2="83%" y2="100%"><stop stopColor="#fc6963"/><stop offset=".38" stopColor="#c82e3c"/><stop offset="1" stopColor="#721832"/></linearGradient>
      <linearGradient id={fur} x1="8%" y1="0%" x2="50%" y2="100%"><stop stopColor="#fffdfa"/><stop offset=".47" stopColor="#f1eee7"/><stop offset="1" stopColor="#b9d0da"/></linearGradient>
      <radialGradient id={pom} cx=".32" cy=".26" r=".8"><stop stopColor="#fff"/><stop offset=".6" stopColor="#f3f5f3"/><stop offset="1" stopColor="#c0ccd3"/></radialGradient>
    </defs>
    <g transform="rotate(-9 48 66)">
      <path d="M12 57C18 47 23 28 36 17C47 7 60 5 73 12C84 18 88 32 95 37L84 51C76 48 67 37 62 29C60 44 60 56 66 64L12 68Z" fill={`url(#${felt})`} stroke="#842139" strokeWidth=".7" />
      <path d="M28 46C35 27 48 17 62 17C72 17 80 25 83 34" stroke="#ffb2a0" strokeWidth="2.3" strokeLinecap="round" fill="none" opacity=".55"/>
      <path d="M62 29Q54 34 50 47" stroke="#771a30" strokeWidth="2" fill="none" opacity=".52" strokeLinecap="round"/>
      <path d="M8 60Q12 54 22 54L62 54Q70 54 73 59L73 67Q73 73 65 75L16 76Q8 75 6 69Z" fill={`url(#${fur})`} stroke="#dfe6e8" strokeWidth=".7"/>
      <path d="M14 61Q40 57 65 61" stroke="white" strokeWidth="2.1" strokeLinecap="round" opacity=".85" fill="none"/>
      <circle cx="92" cy="45" r="12.5" fill={`url(#${pom})`} stroke="#eef4f2" strokeWidth=".6"/>
      <path d="M87 39Q90 35 95 39" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity=".8"/>
    </g>
  </svg>;
}

export function ChristmasLights() {
  return <div className="launch-card-lights" aria-hidden="true">
    {Array.from({length: 9}, (_, i) => <i key={i} style={{"--light-delay": -(i * .61) + "s", "--light-color": ["#f4dba0","#f7f7e8","#d75d69","#9de1c1"][i % 4]} as CSSProperties}/>)}
  </div>;
}
