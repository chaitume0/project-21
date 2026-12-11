"use client";
import { useEffect } from "react";

/** Gives buttons a small "real" feel: a soft ripple where you press, and a tiny tap buzz on phones that support it.
 *  One listener for the whole app. It skips users who prefer reduced motion. */
export function Ripple() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function onDown(e: PointerEvent) {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(".btn, .btn-primary, .btn-quiet, .btn-danger, .lg-submit, [role='tab']");
      if (!el || (el as HTMLButtonElement).disabled) return;
      if (e.pointerType === "touch" && "vibrate" in navigator) navigator.vibrate(8);
      if (reduce) return;
      const r = el.getBoundingClientRect();
      const d = Math.max(r.width, r.height) * 2.2;
      const dot = document.createElement("span");
      dot.className = "ripple";
      dot.style.width = dot.style.height = `${d}px`;
      dot.style.left = `${e.clientX - r.left - d / 2}px`;
      dot.style.top = `${e.clientY - r.top - d / 2}px`;
      el.appendChild(dot);
      dot.addEventListener("animationend", () => dot.remove(), { once: true });
      setTimeout(() => dot.remove(), 900);
    }
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
