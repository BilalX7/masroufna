import Decimal from "decimal.js";
import { useLayoutEffect, useState, type ComponentProps } from "react";
import { Amount } from "./Amount.tsx";

const countUpTiming = { duration: 1100, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" } as const;

export function AnimatedUsdAmount({ value, className, ...options }: Omit<ComponentProps<typeof Amount>, "currency">) {
  const [frame, setFrame] = useState<{ target: string; value: string } | null>(null);

  useLayoutEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches || Number(value) === 0 || typeof Animation === "undefined" || typeof KeyframeEffect === "undefined") {
      setFrame(null);
      return;
    }

    const target = new Decimal(value);
    const effect = new KeyframeEffect(null, [], countUpTiming);
    const animation = new Animation(effect, document.timeline);
    setFrame({ target: value, value: "0" });
    animation.play();
    let frameId = requestAnimationFrame(update);
    preference.addEventListener("change", finish);

    function update() {
      const progress = effect.getComputedTiming().progress ?? 0;
      if (progress >= 1) {
        finish();
        return;
      }
      setFrame({ target: value, value: target.times(progress).toFixed(2, Decimal.ROUND_HALF_UP) });
      frameId = requestAnimationFrame(update);
    }

    function stop() {
      cancelAnimationFrame(frameId);
      animation.cancel();
      preference.removeEventListener("change", finish);
    }

    function finish() {
      stop();
      setFrame(null);
    }

    return stop;
  }, [value]);

  return <>
    <span aria-hidden="true">
      <Amount {...options} currency="USD" className={className} value={frame?.target === value ? frame.value : value} />
    </span>
    <Amount {...options} currency="USD" className="sr-only" value={value} />
  </>;
}
