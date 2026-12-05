// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BackgroundSlideshow from "../../src/components/background/BackgroundSlideshow";
import { backgroundConfig as config } from "../../src/config/backgrounds";
let reduced = false,
  mobile = false;
beforeEach(() => {
  vi.useFakeTimers();
  config.desktop = ["/a.webp", "/b.webp", "/c.webp"];
  config.mobile = ["/m.webp", "/n.webp"];
  vi.stubGlobal("React", React);
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("reduced") ? reduced : mobile,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "Image",
    class {
      onload: () => void = () => {};
      onerror: () => void = () => {};
      set src(url: string) {
        queueMicrotask(() =>
          url.includes("missing") ? this.onerror() : this.onload(),
        );
      }
    },
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  reduced = false;
  mobile = false;
  config.desktop = [];
  config.mobile = [];
});
const flush = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
};
describe("background lifecycle", () => {
  it("pauses timers while hidden and resumes safely", async () => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    render(<BackgroundSlideshow />);
    await flush();
    expect(vi.getTimerCount()).toBe(1);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(vi.getTimerCount()).toBe(0);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await flush();
    expect(vi.getTimerCount()).toBe(1);
  });
  it("starts transitions each 10 seconds and loops with 2 second opacity fades", async () => {
    const { container } = render(<BackgroundSlideshow />);
    await flush();
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/a.webp");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(
      [...container.querySelectorAll("img")]
        .find((el) => el.style.opacity === "1")
        ?.getAttribute("src"),
    ).toBe("/b.webp");
    expect(container.querySelector("img")?.style.transition).toContain(
      "2000ms",
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(
      [...container.querySelectorAll("img")]
        .find((el) => el.style.opacity === "1")
        ?.getAttribute("src"),
    ).toBe("/a.webp");
  });
  it("uses only the mobile list on mobile", async () => {
    mobile = true;
    const { container } = render(<BackgroundSlideshow />);
    await flush();
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/m.webp");
  });
  it("has no interval for one image or reduced motion", async () => {
    reduced = true;
    render(<BackgroundSlideshow />);
    await flush();
    expect(vi.getTimerCount()).toBe(0);
    cleanup();
    reduced = false;
    config.desktop = ["/a.webp"];
    render(<BackgroundSlideshow />);
    await flush();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("skips an unavailable next image", async () => {
    config.desktop = ["/a.webp", "/missing.webp", "/c.webp"];
    const { container } = render(<BackgroundSlideshow />);
    await flush();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(
      [...container.querySelectorAll("img")]
        .find((el) => el.style.opacity === "1")
        ?.getAttribute("src"),
    ).toBe("/c.webp");
  });
  it("cleans timers when unmounted", async () => {
    const { unmount } = render(<BackgroundSlideshow />);
    await flush();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
