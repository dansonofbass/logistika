"use client";
/* eslint-disable @next/next/no-img-element */
import { createContext, useContext, useEffect, useRef, useState } from "react";

const IntroContext = createContext(true);
export const useIntroComplete = () => useContext(IntroContext);
let completedInThisDocument = false;
export const INTRO_DURATION_MS = 3000;

export default function IntroPreloader({
  children,
}: {
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(() => !completedInThisDocument);
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const previousOverflow = document.body.style.overflow;
    const surface = content.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    document.body.style.overflow = "hidden";
    const finish = () => {
      completedInThisDocument = true;
      setActive(false);
    };
    const animationTime = overlay.current?.getAnimations?.()[0]?.currentTime;
    const elapsed = typeof animationTime === "number" ? animationTime : 0;
    const timer = motion.matches
      ? undefined
      : setTimeout(finish, Math.max(0, INTRO_DURATION_MS - elapsed));
    if (motion.matches) finish();
    const onMotion = () => {
      if (motion.matches) finish();
    };
    motion.addEventListener("change", onMotion);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener("change", onMotion);
      document.body.style.overflow = previousOverflow;
      // Wait until React removes inert before restoring a useful focus target.
      queueMicrotask(() => {
        const target =
          previousFocus &&
          previousFocus !== document.body &&
          previousFocus.isConnected
            ? previousFocus
            : surface?.querySelector<HTMLElement>("[data-intro-focus]");
        if (target && !target.closest("[inert]"))
          target.focus({ preventScroll: true });
      });
    };
  }, [active]);
  return (
    <IntroContext.Provider value={!active}>
      <div ref={content} inert={active} aria-hidden={active ? true : undefined}>
        {children}
      </div>
      {active && (
        <div
          ref={overlay}
          className="intro-preloader"
          data-intro-active
          aria-hidden="true"
        >
          <img
            src="/branding/logo.png"
            alt=""
            fetchPriority="high"
            loading="eager"
            className="intro-preloader__logo"
          />
        </div>
      )}
    </IntroContext.Provider>
  );
}
