// @vitest-environment jsdom
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contactConfig, whatsappUrl } from "../../src/config/contact";
import SupportContacts from "../../src/components/support/SupportContacts";
import Footer from "../../src/components/layout/Footer";
import SuccessScreen from "../../src/components/forms/SuccessScreen";
import ProductImagePreview from "../../src/components/forms/ProductImagePreview";
import en from "../../src/messages/en.json";
import fa from "../../src/messages/fa.json";
import ru from "../../src/messages/ru.json";
import hy from "../../src/messages/hy.json";

const dictionaries = { en, fa, ru, hy };
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("React", React);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const wrap = (
  children: React.ReactNode,
  locale: keyof typeof dictionaries = "en",
) => (
  <NextIntlClientProvider locale={locale} messages={dictionaries[locale]}>
    {children}
  </NextIntlClientProvider>
);
describe("central support configuration", () => {
  it("uses the exact WhatsApp and phone destinations with correctly encoded text", () => {
    expect(contactConfig.whatsapp.url).toBe("https://wa.me/37493561409");
    expect(contactConfig.phone.url).toBe("tel:+37493561409");
    const text = "سلام LOGISTIKA & LG-TEST";
    expect(new URL(whatsappUrl(text)).searchParams.get("text")).toBe(text);
  });
  it("renders consistent links in the footer and confirmed-order panel", () => {
    render(
      wrap(
        <>
          <Footer />
          <SuccessScreen orderId="LG-REAL-REFERENCE" onNewRequest={() => {}} />
        </>,
      ),
    );
    const whatsapp = screen
      .getAllByRole("link")
      .filter((link) =>
        link.getAttribute("href")?.startsWith("https://wa.me/"),
      );
    expect(whatsapp).toHaveLength(2);
    for (const link of whatsapp) {
      expect(new URL(link.getAttribute("href")!).pathname).toBe("/37493561409");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(link.getAttribute("target")).toBe("_blank");
    }
    expect(
      new URL(whatsapp[1].getAttribute("href")!).searchParams.get("text"),
    ).toContain("LG-REAL-REFERENCE");
    expect(
      screen
        .getAllByRole("link")
        .filter(
          (link) => link.getAttribute("href") === contactConfig.phone.url,
        ),
    ).toHaveLength(2);
    expect(document.querySelectorAll("bdi[dir=ltr]")).toHaveLength(4);
  });
  it("changing only phone configuration leaves WhatsApp unchanged", () => {
    const phone = contactConfig.phone as {
      display: string;
      number: string;
      url: string;
    };
    const original = { ...phone };
    try {
      phone.display = "+374 00 000 000";
      phone.number = "+37400000000";
      phone.url = "tel:+37400000000";
      render(wrap(<SupportContacts />));
      expect(screen.getAllByRole("link")[1].getAttribute("href")).toBe(
        "tel:+37400000000",
      );
      expect(screen.getAllByRole("link")[0].getAttribute("href")).toContain(
        "https://wa.me/37493561409",
      );
    } finally {
      Object.assign(phone, original);
    }
  });
});
describe("confirmation experience", () => {
  it.each(["en", "fa", "ru", "hy"] as const)(
    "provides translated messages and support in %s",
    (locale) => {
      render(
        wrap(
          <SuccessScreen
            orderId="LG-SAVED-REFERENCE"
            onNewRequest={() => {}}
          />,
          locale,
        ),
      );
      expect(
        screen.getByRole("heading", {
          name: dictionaries[locale].confirmation.heading,
        }),
      ).toBeDefined();
      expect(
        screen.getByText(dictionaries[locale].confirmation.description),
      ).toBeDefined();
      expect(
        screen.getByRole("button", {
          name: dictionaries[locale].confirmation.newRequest,
        }),
      ).toBeDefined();
      expect(screen.getByText("LG-SAVED-REFERENCE").getAttribute("dir")).toBe(
        "ltr",
      );
    },
  );
  it("copies the actual reference, announces confirmation and focuses its heading", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const reset = vi.fn();
    render(
      wrap(<SuccessScreen orderId="LG-SAVED-REFERENCE" onNewRequest={reset} />),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(650);
    });
    expect(document.activeElement?.id).toBe("confirmation-heading");
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: en.confirmation.copy }),
      );
    });
    expect(writeText).toHaveBeenCalledWith("LG-SAVED-REFERENCE");
    expect(screen.getByText(en.copied)).toBeDefined();
    fireEvent.click(
      screen.getByRole("button", { name: en.confirmation.newRequest }),
    );
    expect(reset).toHaveBeenCalledOnce();
    expect(screen.getAllByRole("status")[0].textContent).toContain(
      "LG-SAVED-REFERENCE",
    );
  });
  it("shows copy errors accessibly instead of claiming a successful copy", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(Error()) },
    });
    render(
      wrap(
        <SuccessScreen orderId="LG-SAVED-REFERENCE" onNewRequest={() => {}} />,
      ),
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: en.confirmation.copy }),
      );
    });
    expect(screen.getByRole("alert").textContent).toBe(en.copyError);
  });
});

describe("preview removal feedback", () => {
  it("animates removal before updating form data", async () => {
    const remove = vi.fn();
    const image = {
      name: "sample.webp",
      mime: "image/webp" as const,
      data: "UklGRg==",
    };
    const { container } = render(
      wrap(
        <ProductImagePreview
          image={image}
          onRemove={remove}
          onReplace={() => {}}
          disabled={false}
        />,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: en.removeImage }));
    expect(container.querySelector(".image-preview--removing")).not.toBeNull();
    expect(remove).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(remove).toHaveBeenCalledOnce();
  });
  it("cleans the pending removal timer if a product is removed first", () => {
    const remove = vi.fn();
    const { unmount } = render(
      wrap(
        <ProductImagePreview
          image={{ name: "a.webp", mime: "image/webp", data: "UklGRg==" }}
          onRemove={remove}
          onReplace={() => {}}
          disabled={false}
        />,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: en.removeImage }));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).not.toHaveBeenCalled();
  });
});
