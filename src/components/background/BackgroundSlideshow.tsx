"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { backgroundConfig as config } from "@/config/backgrounds";
import { useIntroComplete } from "@/components/layout/IntroPreloader";
export default function BackgroundSlideshow() {
  const introComplete = useIntroComplete();
  const [layers, setLayers] = useState(["", ""]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let index = 0;
    let slot = 0;
    let busy = false;
    const mobile = matchMedia("(width < 768px)");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let generation = 0;
    const load = (url: string) =>
      new Promise<boolean>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = url;
      });
    const start = async () => {
      const version = ++generation;
      clearInterval(timer);
      const slides = mobile.matches ? config.mobile : config.desktop;
      index = 0;
      busy = true;
      for (let i = 0; i < slides.length; i++) {
        if (await load(slides[i])) {
          if (disposed || version !== generation) return;
          index = i;
          setLayers((old) => {
            const next = [...old];
            next[slot] = slides[i];
            return next;
          });
          break;
        }
      }
      busy = false;
      if (
        disposed ||
        version !== generation ||
        motion.matches ||
        slides.length < 2 ||
        document.hidden ||
        !introComplete
      )
        return;
      let nextReady = false;
      let nextIndex = index;
      let preloading = false;
      const preload = async () => {
        if (preloading) return;
        preloading = true;
        nextReady = false;
        for (let n = 1; n < slides.length; n++) {
          const candidate = (index + n) % slides.length;
          if (await load(slides[candidate])) {
            if (version === generation) {
              nextIndex = candidate;
              nextReady = true;
            }
            break;
          }
        }
        preloading = false;
      };
      void preload();
      timer = setInterval(() => {
        if (document.hidden || busy || !nextReady) {
          if (!nextReady) void preload();
          return;
        }
        index = nextIndex;
        slot = 1 - slot;
        setLayers((old) => {
          const next = [...old];
          next[slot] = slides[index];
          return next;
        });
        setActive(slot);
        void preload();
      }, config.intervalMs);
    };
    const visibility = () => {
      if (document.hidden) {
        clearInterval(timer);
        generation++;
      } else void start();
    };
    mobile.addEventListener("change", start);
    motion.addEventListener("change", start);
    document.addEventListener("visibilitychange", visibility);
    void start();
    return () => {
      disposed = true;
      generation++;
      clearInterval(timer);
      mobile.removeEventListener("change", start);
      motion.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [introComplete]);
  return (
    <div className="background" aria-hidden="true">
      {layers.map(
        (url, i) =>
          url && (
            <img
              key={i}
              src={url}
              alt=""
              style={{
                opacity: active === i ? 1 : 0,
                transition: `opacity ${config.transitionMs}ms cubic-bezier(.4,0,.2,1)`,
                objectPosition: config.objectPosition,
              }}
            />
          ),
      )}
      <div
        className="overlay"
        style={{
          background: config.overlayColor,
          opacity: config.overlayOpacity,
        }}
      />
    </div>
  );
}
