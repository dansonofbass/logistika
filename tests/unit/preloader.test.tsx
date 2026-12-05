// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
let Intro: typeof import("../../src/components/layout/IntroPreloader").default;
let reduced = false;
beforeEach(async () => {
  vi.resetModules();
  vi.doMock("react", () => React);
  vi.useFakeTimers();
  vi.stubGlobal("React", React);
  vi.stubGlobal("matchMedia", () => ({
    matches: reduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Intro = (await import("../../src/components/layout/IntroPreloader")).default;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock("react");
  document.body.style.overflow = "";
  reduced = false;
});
describe("full-document intro", () => {
  it("shows only the approved artwork above mounted inert content and completes at 3 seconds", async () => {
    const { container } = render(
      <Intro>
        <h1 tabIndex={-1} data-intro-focus>
          Request
        </h1>
        <input defaultValue="preserved" />
      </Intro>,
    );
    const layer = container.querySelector(".intro-preloader");
    expect(layer).not.toBeNull();
    expect(layer?.querySelector("img")?.getAttribute("src")).toBe(
      "/branding/logo.png",
    );
    expect(layer?.textContent).toBe("");
    expect(container.querySelector("[inert]")).not.toBeNull();
    expect(document.body.style.overflow).toBe("hidden");
    const input = container.querySelector("input");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999);
    });
    expect(container.querySelector(".intro-preloader")).not.toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(container.querySelector(".intro-preloader")).toBeNull();
    expect(container.querySelector("[inert]")).toBeNull();
    expect(container.querySelector("input")).toBe(input);
    expect(input?.value).toBe("preserved");
    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(container.querySelector("h1"));
  });
  it("does not restart on rerender or a later mount in the same document", async () => {
    const first = render(
      <Intro>
        <input defaultValue="one" />
      </Intro>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    first.rerender(
      <Intro>
        <input defaultValue="two" />
      </Intro>,
    );
    expect(first.container.querySelector(".intro-preloader")).toBeNull();
    first.unmount();
    const next = render(
      <Intro>
        <p>Client navigation</p>
      </Intro>,
    );
    expect(next.container.querySelector(".intro-preloader")).toBeNull();
  });
  it("reveals immediately for reduced motion without a three-second timer", () => {
    reduced = true;
    const { container } = render(
      <Intro>
        <p>Ready</p>
      </Intro>,
    );
    expect(container.querySelector(".intro-preloader")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(document.body.style.overflow).toBe("");
  });
  it("cleans up its timer and restores the previous scroll setting on unmount", () => {
    document.body.style.overflow = "auto";
    const { unmount } = render(
      <Intro>
        <p>Ready</p>
      </Intro>,
    );
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(document.body.style.overflow).toBe("auto");
  });
});
