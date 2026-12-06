import { useEffect, useRef, useState } from "react";

/**
 * Real frame-rate meter in the bottom-right corner. It counts actual browser
 * frames, so lowering graphics (less work per frame) makes the number rise.
 * The readout updates twice per second to stay essentially free.
 */
export default function FpsCounter() {
  const [fps, setFps] = useState(0);
  const frames = useRef(0);
  const windowStart = useRef(performance.now());

  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      frames.current += 1;
      const elapsed = now - windowStart.current;
      if (elapsed >= 500) {
        setFps(Math.round((frames.current * 1000) / elapsed));
        frames.current = 0;
        windowStart.current = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const tone = fps >= 50 ? "good" : fps >= 30 ? "ok" : "bad";

  return (
    <div className={`fps-counter fps-${tone}`} role="status" aria-live="off" aria-label={`${fps} FPS`}>
      <b>{fps}</b>
      <span>FPS</span>
    </div>
  );
}
