import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../../landing/motion";

/**
 * Smoothly interpolates numeric figures when live telemetry updates arrive.
 * Respects `prefers-reduced-motion` and snaps immediately on first mount.
 */
export function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString("en-US"),
  duration = 360,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(value);
  const currentRef = useRef(value);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      currentRef.current = value;
      setShown(value);
      return;
    }
    if (!Number.isFinite(value) || prefersReducedMotion() || duration <= 0) {
      currentRef.current = value;
      setShown(value);
      return;
    }
    const start = currentRef.current;
    const delta = value - start;
    if (Math.abs(delta) < 1e-6) return;

    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = start + delta * eased;
      currentRef.current = next;
      setShown(next);
      if (p < 1) {
        raf = window.requestAnimationFrame(step);
      } else {
        currentRef.current = value;
        setShown(value);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{format(shown)}</>;
}
