"use client";

import { useEffect, useRef, useState } from "react";

type AnimatedStatValueProps = {
  value: string;
};

export default function AnimatedStatValue({ value }: AnimatedStatValueProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const match = value.trim().match(/^(\d+(?:\.\d+)?)(.*)$/);
  const numericTarget = match ? Number(match[1]) : null;
  const suffix = match ? match[2] : "";
  const [display, setDisplay] = useState(value);
  const hasAnimated = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || numericTarget === null || !Number.isFinite(numericTarget)) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !hasAnimated.current) {
          hasAnimated.current = true;
          const duration = 900;
          const start = performance.now();
          const isDecimal = match?.[1]?.includes(".");

          const step = (now: number) => {
            const elapsed = now - start;
            const t = Math.min(1, elapsed / duration);
            // Smooth cubic ease-out
            const eased = 1 - Math.pow(1 - t, 3);
            const current = numericTarget * eased;
            const formatted = isDecimal
              ? current.toFixed(1)
              : String(Math.round(current));
            setDisplay(`${formatted}${suffix}`);
            if (t < 1) {
              requestAnimationFrame(step);
            } else {
              setDisplay(value);
            }
          };

          requestAnimationFrame(step);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [value, numericTarget, suffix, match]);

  return <span ref={ref}>{display}</span>;
}

