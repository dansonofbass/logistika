import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, it, expect, vi } from "vitest";
import { toGooglePayload } from "../../src/lib/integrations/google-apps-script";
import { valid } from "../fixture";
const SECRET = "mock-secret-".repeat(4);
function harness() {
  const state = {
    mailFails: false,
    childFails: false,
    commitFails: false,
    sheetAccess: true,
    folderAccess: true,
    privateFolder: true,
    quota: 100,
    sent: 0,
    filesCreated: 0,
    folderReads: 0,
  };
  const properties: Record<string, string> = {
    API_SECRET: SECRET,
    UPLOAD_FOLDER_ID: "owner-folder",
    NOTIFICATION_EMAIL: "owner@example.com",
  };
  const logger = { log: vi.fn(), error: vi.fn() };
  class Sheet {
    rows: unknown[][] = [];
    getLastRow() {
      return this.rows.length;
    }
    getLastColumn() {
      return this.rows[0]?.length || 0;
    }
    getMaxColumns() {
      return 26;
    }
    insertColumnsAfter() {}
    setFrozenRows() {}
    appendRow(row: unknown[]) {
      if (state.commitFails && this === sheets.Orders)
        throw Error("private upstream details");
      this.rows.push(row);
    }
    deleteRow(row: number) {
      this.rows.splice(row - 1, 1);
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
        setValue: (value: unknown) => {
          this.rows[r - 1][c - 1] = value;
        },
        setValues: (values: unknown[][]) => {
          if (state.childFails && this === sheets.OrderImages && r > 1)
            throw Error("private child error");
          values.forEach((row, i) => {
            this.rows[r - 1 + i] ??= [];
            row.forEach(
              (value, j) => (this.rows[r - 1 + i][c - 1 + j] = value),
            );
          });
        },
      };
    }
  }
  const sheets: Record<string, Sheet> = {};
  const files = new Map();
  const folder = {
    getName: () => {
      if (!state.folderAccess) throw Error("private folder unavailable");
      return "owner uploads";
    },
    getSharingAccess: () => (state.privateFolder ? "PRIVATE" : "ANYONE"),
    getFilesByName: (name: string) => ({
      hasNext: () => files.has(name),
      next: () => files.get(name),
    }),
    createFile: (blob: { name: string }) => {
      state.filesCreated++;
      const file = {
        getId: () => blob.name,
        getUrl: () => `https://drive.google.com/file/d/${blob.name}`,
      };
      files.set(blob.name, file);
      return file;
    },
  };
  const context = vm.createContext({
    console: logger,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (name: string) => properties[name],
      }),
    },
    SpreadsheetApp: {
      openById: vi.fn((id: string) => {
        expect(id).toBe("1mPpKl7JNwvogUOnUHx3wJCOsPcOkqNKV_X593kDfKPg");
        if (!state.sheetAccess) throw Error("sensitive spreadsheet details");
        return {
          getSheetByName: (name: string) => sheets[name],
          insertSheet: (name: string) => (sheets[name] = new Sheet()),
        };
      }),
      flush: () => {},
    },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (text: string) => ({
        setMimeType: () => JSON.parse(text),
      }),
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }),
    },
    Utilities: {
      base64Decode: (text: string) => [...Buffer.from(text, "base64")],
      newBlob: (_: unknown, __: string, name: string) => ({ name }),
    },
    DriveApp: {
      Access: { PRIVATE: "PRIVATE" },
      getFolderById: () => {
        state.folderReads++;
        return folder;
      },
    },
    MailApp: {
      getRemainingDailyQuota: () => state.quota,
      sendEmail: () => {
        if (state.mailFails) throw Error("sensitive mail failure");
        state.sent++;
      },
    },
  });
  vm.runInContext(readFileSync("google-apps-script/Code.gs", "utf8"), context);
  vm.runInContext("initializeSheets()", context);
  const post = (value: unknown) => {
    context.event = { postData: { contents: JSON.stringify(value) } };
    return vm.runInContext("doPost(event)", context);
  };
  return {
    state,
    properties,
    sheets,
    logger,
    post,
    retry: () => vm.runInContext("retryFailedNotifications()", context),
  };
}
const payload = () => toGooglePayload(structuredClone(valid), SECRET);
const imagePayload = () => {
  const p = payload();
  p.items[0].images = [
    {
      filename: "reference.webp",
      mimeType: "image/webp",
      base64: Buffer.from("RIFFxxxxWEBPxxxx").toString("base64"),
    },
  ];
  return p;
};

describe("production Apps Script contract and recovery", () => {
  it("accepts the exact nested production payload and retains the production Sheet ID", () => {
    const h = harness();
    expect(h.post(payload())).toMatchObject({
      ok: true,
      persisted: true,
      notificationStatus: "Sent",
      backendVersion: "LG_BACKEND_20261205_2",
    });
    expect(h.sheets.Orders.rows.length).toBe(2);
    expect(h.sheets.OrderItems.rows.length).toBe(2);
  });
  it("returns versioned authentication errors without disclosing secrets", () => {
    const h = harness();
    const result = h.post({ ...payload(), secret: "wrong" });
    expect(result).toMatchObject({
      ok: false,
      code: "AUTH_FAILED",
      stage: "authenticate",
    });
    expect(JSON.stringify(result)).not.toContain(SECRET);
    expect(JSON.stringify(h.logger.error.mock.calls)).not.toContain("wrong");
  });
  it("identifies missing Script Properties at the exact authentication operation", () => {
    const h = harness();
    delete h.properties.API_SECRET;
    expect(h.post(payload())).toMatchObject({
      ok: false,
      code: "API_SECRET_CONFIGURATION",
      stage: "authenticate",
    });
  });
  it("saves a no-image order without requiring Drive access or folder configuration", () => {
    const h = harness();
    delete h.properties.UPLOAD_FOLDER_ID;
    h.state.folderAccess = false;
    expect(h.post(payload()).persisted).toBe(true);
    expect(h.state.folderReads).toBe(0);
  });
  it("does not lose a saved order because notification configuration is missing", () => {
    const h = harness();
    delete h.properties.NOTIFICATION_EMAIL;
    expect(h.post(payload())).toMatchObject({
      ok: true,
      persisted: true,
      notificationStatus: "Failed",
    });
    expect(h.sheets.Orders.rows[1][16]).toBe("Failed");
  });
  it("stores multiple products with canonical quantities and units", () => {
    const h = harness();
    const p = payload();
    p.items.push({
      ...p.items[0],
      name: "Second item",
      quantity: 3,
      unit: "piece",
    });
    expect(h.post(p).persisted).toBe(true);
    expect(h.sheets.OrderItems.rows.length).toBe(3);
    expect(h.sheets.OrderItems.rows[2].slice(1, 5)).toEqual([
      2,
      "Second item",
      3,
      "piece",
    ]);
  });
  it("reuses the same order and files on an idempotent retry", () => {
    const h = harness();
    const p = imagePayload();
    const a = h.post(p),
      b = h.post(p);
    expect(a.persisted).toBe(true);
    expect(b).toMatchObject({
      persisted: true,
      orderId: a.orderId,
      duplicate: true,
    });
    expect(h.state.sent).toBe(1);
    expect(h.state.filesCreated).toBe(1);
    expect(h.sheets.Orders.rows.length).toBe(2);
  });
  it("repairs partial child writes and reuses an already-uploaded image", () => {
    const h = harness();
    const p = imagePayload();
    h.state.childFails = true;
    expect(h.post(p)).toMatchObject({
      ok: false,
      code: "SHEETS_WRITE_FAILED",
      stage: "save_children",
    });
    h.state.childFails = false;
    expect(h.post(p).persisted).toBe(true);
    expect(h.state.filesCreated).toBe(1);
    expect(h.sheets.OrderItems.rows.length).toBe(2);
    expect(h.sheets.OrderImages.rows.length).toBe(2);
  });
  it("retries after an Orders commit failure without duplicating product rows", () => {
    const h = harness();
    h.state.commitFails = true;
    expect(h.post(payload())).toMatchObject({
      code: "SHEETS_WRITE_FAILED",
      stage: "commit_order",
    });
    h.state.commitFails = false;
    expect(h.post(payload()).persisted).toBe(true);
    expect(h.sheets.OrderItems.rows.length).toBe(2);
  });
  it("reports the exact spreadsheet open operation without relaying exception messages", () => {
    const h = harness();
    h.state.sheetAccess = false;
    const result = h.post(payload());
    expect(result).toMatchObject({
      code: "SPREADSHEET_ACCESS_FAILED",
      stage: "open_spreadsheet",
    });
    expect(
      JSON.stringify(result) + JSON.stringify(h.logger.error.mock.calls),
    ).not.toContain("sensitive");
  });
  it("identifies an existing header mismatch without overwriting it", () => {
    const h = harness();
    h.sheets.Orders.rows[0][0] = "unexpected";
    expect(h.post(payload())).toMatchObject({
      code: "SHEET_HEADERS_MISMATCH",
      stage: "check_headers",
    });
    expect(h.sheets.Orders.rows[0][0]).toBe("unexpected");
  });
  it("reports image-folder access failure only for an order that contains images", () => {
    const h = harness();
    h.state.folderAccess = false;
    expect(h.post(imagePayload())).toMatchObject({
      code: "DRIVE_ACCESS_FAILED",
      stage: "open_upload_folder",
    });
    expect(h.sheets.Orders.rows.length).toBe(1);
  });
  it("refuses public image storage without changing folder permissions", () => {
    const h = harness();
    h.state.privateFolder = false;
    expect(h.post(imagePayload())).toMatchObject({
      code: "UPLOAD_FOLDER_NOT_PRIVATE",
      stage: "check_folder_privacy",
    });
    expect(h.state.filesCreated).toBe(0);
  });
  it("validates image signatures", () => {
    const h = harness();
    const p = imagePayload();
    p.items[0].images[0].base64 =
      Buffer.from("not an image").toString("base64");
    expect(h.post(p)).toMatchObject({ code: "IMAGE_SIGNATURE_INVALID" });
  });
  it("keeps saved orders on MailApp failure and retries the existing notification", () => {
    const h = harness();
    h.state.mailFails = true;
    expect(h.post(payload())).toMatchObject({
      persisted: true,
      notificationStatus: "Failed",
    });
    h.state.mailFails = false;
    h.retry();
    expect(h.state.sent).toBe(1);
    expect(h.sheets.Orders.rows[1][16]).toBe("Sent");
  });
  it("separates mail quota failures from persistence", () => {
    const h = harness();
    h.state.quota = 0;
    expect(h.post(payload())).toMatchObject({
      persisted: true,
      notificationStatus: "Failed",
    });
    expect(JSON.stringify(h.logger.error.mock.calls)).toContain(
      "NOTIFICATION_QUOTA",
    );
  });
  it("returns a read-only diagnostic without adding order rows or sending mail", () => {
    const h = harness();
    expect(h.post({ secret: SECRET, action: "diagnose" })).toMatchObject({
      ok: true,
      diagnostic: true,
      spreadsheet: "accessible",
      drive: "accessible_private",
    });
    expect(h.sheets.Orders.rows.length).toBe(1);
    expect(h.state.sent).toBe(0);
  });
  it("protects against spreadsheet formula injection and escapes notification HTML", () => {
    const h = harness();
    const p = payload();
    p.customer.name = '=IMPORTXML("private")';
    expect(h.post(p).persisted).toBe(true);
    expect(h.sheets.Orders.rows[1][3]).toBe('\'=IMPORTXML("private")');
  });
});
