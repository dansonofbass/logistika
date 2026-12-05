import { design } from "./design";
// Ordered, optimized assets. Add or reorder paths here to change the slideshow.
export const backgroundConfig = {
  desktop: [
    "/backgrounds/desktop/slide-01.webp",
    "/backgrounds/desktop/slide-02.webp",
    "/backgrounds/desktop/slide-03.webp",
  ],
  mobile: [
    "/backgrounds/mobile/slide-01.webp",
    "/backgrounds/mobile/slide-02.webp",
    "/backgrounds/mobile/slide-03.webp",
  ],
  intervalMs: design.BACKGROUND_SLIDE_INTERVAL,
  transitionMs: design.BACKGROUND_FADE_DURATION,
  overlayColor: design.BACKGROUND_OVERLAY_COLOR,
  overlayOpacity: design.BACKGROUND_OVERLAY_OPACITY,
  objectPosition: "center center",
};
