"use client";

import { useEffect } from "react";
import { calm } from "@/lib/motion";

type Asks = { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * The shine on glass moves when the phone tilts. `--light` goes from -1 to 1, side to side, and `--shade` up and down.
 * Safari asks people before a page can feel the phone move, and a shine isn't worth a question. The app says yes for
 * them, so only the app asks.
 */
export function GlassLight() {
  useEffect(() => {
    if (calm() || typeof DeviceOrientationEvent === "undefined" || !window.matchMedia("(pointer: coarse)").matches) return;
    const page = window as Window & { udgTilt?: number };
    const { requestPermission } = DeviceOrientationEvent as unknown as Asks;
    if (requestPermission && page.udgTilt !== 1) return;

    const now = { x: 0, y: 0 };
    const goal = { x: 0, y: 0 };
    let rest: { x: number; y: number } | null = null;
    let shown = { x: 9, y: 9 };
    let raf = 0;
    let glass: HTMLElement[] = [];
    let looked = 0;

    const draw = (time: number) => {
      now.x += (goal.x - now.x) * 0.16;
      now.y += (goal.y - now.y) * 0.16;
      raf = Math.hypot(goal.x - now.x, goal.y - now.y) > 0.01 ? window.requestAnimationFrame(draw) : 0;
      // A hand is never still. Only real moves are worth painting.
      if (Math.hypot(now.x - shown.x, now.y - shown.y) < 0.025) return;
      shown = { ...now };
      if (time - looked > 400) {
        looked = time;
        glass = [...document.querySelectorAll<HTMLElement>(".glass")];
      }
      for (const box of glass) {
        box.style.setProperty("--light", now.x.toFixed(2));
        box.style.setProperty("--shade", now.y.toFixed(2));
      }
    };
    const feel = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      // Which way is down, seen from the screen. The angles themselves jump around when the phone's held upright.
      const x = Math.cos((beta * Math.PI) / 180) * Math.sin((gamma * Math.PI) / 180);
      const y = Math.sin((beta * Math.PI) / 180);
      rest ??= { x, y };
      // However somebody holds it soon counts as straight.
      rest.x += (x - rest.x) * 0.006;
      rest.y += (y - rest.y) * 0.006;
      goal.x = Math.max(-1, Math.min(1, (x - rest.x) * 2.6));
      goal.y = Math.max(-1, Math.min(1, (y - rest.y) * 2.6));
      if (!raf && Math.hypot(goal.x - now.x, goal.y - now.y) > 0.025) raf = window.requestAnimationFrame(draw);
    };

    const listen = () => window.addEventListener("deviceorientation", feel);
    const ask = () => void requestPermission?.().then((said) => said === "granted" && listen()).catch(() => undefined);
    // It can only be asked for from a tap.
    if (requestPermission) window.addEventListener("click", ask, { once: true });
    else listen();
    return () => {
      window.removeEventListener("click", ask);
      window.removeEventListener("deviceorientation", feel);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}
