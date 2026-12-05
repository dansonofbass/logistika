import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { valid } from "../fixture";
function harness() {
  let mailFails = false,
    childFails = false;
  let sent = 0,
    filesCreated = 0;
  class Sheet {
    rows: unknown[][] = [];
    getLastRow() {
      return this.rows.length;
    }
    getLastColumn() {
      return this.rows[0]?.length || 0;
    }
    appendRow(r: unknown[]) {
      this.rows.push(r);
    }
    setFrozenRows() {}
    deleteRow(r: number) {
      this.rows.splice(r - 1, 1);
    }
    getRange(r: number, c: number, n = 1, m = 1) {
      return {
        getValues: () =>
          Array.from({ length: n }, (_, i) =>
            Array.from(
              { length: m },
              (_, j) => this.rows[r - 1 + i]?.[c - 1 + j] ?? "",
            ),
          ),
        getValue: () => this.rows[r - 1]?.[c - 1],
        setValue: (v: unknown) => {
          this.rows[r - 1][c - 1] = v;
        },
        setValues: (values: unknown[][]) => {
          if (childFails && this === sheets.OrderImages)
            throw Error("Simulated partial write");
          values.forEach((row, i) => {
            this.rows[r - 1 + i] ??= [];
            row.forEach((v, j) => (this.rows[r - 1 + i][c - 1 + j] = v));
          });
        },
      };
    }
  }
  const sheets: Record<string, Sheet> = {};
  const ss = {
    getSheetByName: (n: string) => sheets[n],
    insertSheet: (n: string) => (sheets[n] = new Sheet()),
    getUrl: () => "https://docs.google.com/spreadsheets/d/test",
  };
  const folders = new Map<
    string,
    { description: string; files: Map<string, unknown> }
  >();
  let current = "";
  const folder = (id: string) => ({
    getDescription: () => folders.get(id)!.description,
    setDescription: (s: string) => {
      folders.get(id)!.description = s;
    },
    getFilesByName: (name: string) => ({
      hasNext: () => folders.get(id)!.files.has(name),
      next: () => folders.get(id)!.files.get(name),
    }),
    createFile: (blob: { name: string }) => {
      filesCreated++;
      const file = {
        getId: () => blob.name,
        getUrl: () => "https://drive.google.com/file/d/" + blob.name,
      };
      folders.get(id)!.files.set(blob.name, file);
      return file;
    },
  });
  const ctx = vm.createContext({
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => ({
          SPREADSHEET_ID: "test",
          UPLOAD_FOLDER_ID: "private",
          NOTIFICATION_EMAIL: "owner@example.com",
          API_SECRET: "secret",
        }),
      }),
    },
    SpreadsheetApp: { openById: () => ss, flush: () => {} },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (s: string) => ({ setMimeType: () => JSON.parse(s) }),
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" },
      computeDigest: (_: unknown, s: string) => [
        ...createHash("sha256").update(s).digest(),
      ],
      base64Encode: (b: number[]) => Buffer.from(b).toString("base64"),
      base64Decode: (s: string) => [...Buffer.from(s, "base64")],
      newBlob: (_: unknown, __: unknown, name: string) => ({ name }),
    },
    DriveApp: {
      getFolderById: () => ({
        getFoldersByName: (id: string) => {
          current = id;
          return { hasNext: () => folders.has(id), next: () => folder(id) };
        },
        createFolder: () => {
          folders.set(current, { description: "", files: new Map() });
          return folder(current);
        },
      }),
    },
    MailApp: {
      sendEmail: () => {
        if (mailFails) throw Error("Quota");
        sent++;
      },
    },
  });
  vm.runInContext(readFileSync("google-apps-script/Code.gs", "utf8"), ctx);
  vm.runInContext("initializeSheets()", ctx);
  const post = (data: unknown) => {
    ctx.event = { postData: { contents: JSON.stringify(data) } };
    return vm.runInContext("doPost(event)", ctx);
  };
  return {
    post,
    sheets,
    setMailFail: (v: boolean) => {
      mailFails = v;
    },
    setChildFail: (v: boolean) => {
      childFails = v;
    },
    sent: () => sent,
    files: () => filesCreated,
    retry: () => vm.runInContext("retryFailedNotifications()", ctx),
  };
}
describe("Apps Script with in-memory Google service mocks", () => {
  it("rejects invalid credentials", () => {
    const h = harness();
    expect(h.post({ ...valid, secret: "wrong" }).ok).toBe(false);
    expect(h.sheets.Orders.rows.length).toBe(1);
  });
  it("saves once on repeated idempotency key", () => {
    const h = harness();
    const a = h.post({ ...valid, secret: "secret" }),
      b = h.post({ ...valid, secret: "secret" });
    expect(a.persisted).toBe(true);
    expect(b.orderId).toBe(a.orderId);
    expect(h.sheets.Orders.rows.length).toBe(2);
    expect(h.sent()).toBe(1);
  });
  it("preserves storage on email failure and retries notification", () => {
    const h = harness();
    h.setMailFail(true);
    expect(h.post({ ...valid, secret: "secret" })).toMatchObject({
      persisted: true,
      notificationStatus: "Failed",
    });
    h.setMailFail(false);
    h.retry();
    expect(h.sent()).toBe(1);
    expect(h.sheets.Orders.rows[1][16]).toBe("Sent");
  });
  it("repairs partial child writes and reuses uploaded images", () => {
    const h = harness();
    const data = {
      ...valid,
      secret: "secret",
      products: [
        {
          ...valid.products[0],
          images: [
            {
              name: "test.webp",
              mime: "image/webp",
              data: Buffer.from("RIFFxxxxWEBPxxxx").toString("base64"),
            },
          ],
        },
      ],
    };
    h.setChildFail(true);
    expect(h.post(data).persisted).toBe(false);
    h.setChildFail(false);
    expect(h.post(data).persisted).toBe(true);
    expect(h.files()).toBe(1);
    expect(h.sheets.OrderItems.rows.length).toBe(2);
    expect(h.sheets.OrderImages.rows.length).toBe(2);
  });
  it("neutralizes spreadsheet formulas", () => {
    const h = harness();
    h.post({ ...valid, secret: "secret", name: '=IMPORTXML("bad")' });
    expect(h.sheets.Orders.rows[1][3]).toBe('\'=IMPORTXML("bad")');
  });
});
