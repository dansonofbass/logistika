// Update the EXISTING deployment to a new version. Do not create another /exec URL.
const CONFIG = {
  SPREADSHEET_ID: "1mPpKl7JNwvogUOnUHx3wJCOsPcOkqNKV_X593kDfKPg",
  VERSION: "LG_BACKEND_20261205_2",
  MAX_ITEMS: 15,
  MAX_IMAGES_PER_ITEM: 3,
  MAX_IMAGE_BYTES: 2 * 1024 * 1024,
  MAX_BODY_CHARS: 3000000,
};
const HEADERS = {
  Orders: [
    "order_id",
    "created_at_utc",
    "locale",
    "customer_name",
    "business_name",
    "email",
    "phone",
    "preferred_contact",
    "destination_country",
    "destination_city",
    "destination_address",
    "requested_delivery_date",
    "urgency",
    "additional_notes",
    "consent",
    "status",
    "notification_status",
    "notification_sent_at",
  ],
  OrderItems: [
    "order_id",
    "item_index",
    "product_name",
    "quantity",
    "unit",
    "product_notes",
  ],
  OrderImages: [
    "order_id",
    "item_index",
    "image_index",
    "drive_file_id",
    "drive_file_url",
    "original_filename",
    "mime_type",
  ],
};
function backendError(code, stage) {
  const error = new Error(code);
  error.safeCode = code;
  error.safeStage = stage;
  return error;
}
function operation(code, stage, fn) {
  try {
    return fn();
  } catch (error) {
    if (error.safeCode) throw error;
    throw backendError(code, stage);
  }
}
function report(error, orderId) {
  // Never log payloads, exception messages, addresses, credentials or stack traces.
  console.error(
    JSON.stringify({
      event: "logistika_backend_failure",
      version: CONFIG.VERSION,
      orderId: orderId || null,
      code: error.safeCode || "INTERNAL_ERROR",
      stage: error.safeStage || "internal",
    }),
  );
}
function respond(data) {
  return ContentService.createTextOutput(
    JSON.stringify(Object.assign({ backendVersion: CONFIG.VERSION }, data)),
  ).setMimeType(ContentService.MimeType.JSON);
}
function settings() {
  const p = operation("SCRIPT_PROPERTIES_FAILED", "read_properties", () =>
    PropertiesService.getScriptProperties(),
  );
  return {
    secret: p.getProperty("API_SECRET"),
    folder: p.getProperty("UPLOAD_FOLDER_ID"),
    email: p.getProperty("NOTIFICATION_EMAIL"),
  };
}
function authenticate(payload, s) {
  if (!s.secret || s.secret.length < 32)
    throw backendError("API_SECRET_CONFIGURATION", "authenticate");
  if (typeof payload.secret !== "string" || payload.secret !== s.secret)
    throw backendError("AUTH_FAILED", "authenticate");
}
function sheets(initialize) {
  const ss = operation("SPREADSHEET_ACCESS_FAILED", "open_spreadsheet", () =>
    SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID),
  );
  const result = {};
  Object.keys(HEADERS).forEach((name) => {
    const sh = operation("SHEET_READ_FAILED", "read_sheet", () => {
      let current = ss.getSheetByName(name);
      if (!current && initialize) current = ss.insertSheet(name);
      if (!current) throw backendError("SHEET_MISSING", "read_sheet");
      const width = HEADERS[name].length;
      if (initialize && current.getMaxColumns() < width)
        current.insertColumnsAfter(
          current.getMaxColumns(),
          width - current.getMaxColumns(),
        );
      if (initialize && !current.getLastRow())
        current.getRange(1, 1, 1, width).setValues([HEADERS[name]]);
      const actual = current.getRange(1, 1, 1, width).getValues()[0];
      if (actual.some((v, i) => v !== HEADERS[name][i]))
        throw backendError("SHEET_HEADERS_MISMATCH", "check_headers");
      return current;
    });
    result[name] = sh;
  });
  return result;
}
function initializeSheets() {
  const db = sheets(true);
  Object.keys(db).forEach((name) => db[name].setFrozenRows(1));
  console.log(
    JSON.stringify({
      event: "logistika_headers_checked",
      version: CONFIG.VERSION,
    }),
  );
}
function clean(value, max) {
  return String(value == null ? "" : value)
    .trim()
    .slice(0, max == null ? 3000 : max);
}
function safeCell(value) {
  const text = clean(value);
  return /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
}
function html(value) {
  return clean(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
}
function validateOrder(p) {
  const invalid = () => {
    throw backendError("VALIDATION_FAILED", "validate_order");
  };
  if (
    !/^LG-[A-Za-z0-9-]{8,80}$/.test(p.orderId || "") ||
    !["en", "fa", "ru", "hy"].includes(p.locale) ||
    p.consent !== true ||
    !p.customer ||
    !p.delivery
  )
    invalid();
  const c = p.customer,
    d = p.delivery;
  if (
    !clean(c.name, 150) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(c.email, 254)) ||
    !/^\+[1-9][0-9]{6,14}$/.test(c.phone || "") ||
    !["phone", "email", "whatsapp", "telegram"].includes(c.preferredContact)
  )
    invalid();
  if (
    !clean(d.country, 200) ||
    !clean(d.city, 200) ||
    !["economy", "standard", "express"].includes(d.urgency) ||
    (d.requestedDate && !/^\d{4}-\d{2}-\d{2}$/.test(d.requestedDate))
  )
    invalid();
  if (
    !Array.isArray(p.items) ||
    p.items.length < 1 ||
    p.items.length > CONFIG.MAX_ITEMS
  )
    invalid();
  p.items.forEach((item) => {
    if (
      !clean(item.name, 200) ||
      typeof item.quantity !== "number" ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > 1e9 ||
      !["kg", "g", "piece", "box", "carton", "package"].includes(item.unit)
    )
      invalid();
    if (item.images == null) item.images = [];
    if (
      !Array.isArray(item.images) ||
      item.images.length > CONFIG.MAX_IMAGES_PER_ITEM
    )
      invalid();
  });
}
function findOrder(sheet, id) {
  if (sheet.getLastRow() < 2) return 0;
  const index = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .getValues()
    .findIndex((row) => row[0] === id);
  return index < 0 ? 0 : index + 2;
}
function relatedRows(sheet, id) {
  if (sheet.getLastRow() < 2) return [];
  return sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .getValues()
    .map((row, i) => (row[0] === id ? i + 2 : -1))
    .filter((i) => i !== -1);
}
function uploadFolder(s) {
  if (!s.folder)
    throw backendError("UPLOAD_FOLDER_CONFIGURATION", "open_upload_folder");
  // Accept an existing folder ID or pasted Drive folder URL without altering it.
  const value = s.folder.trim();
  const match = value.match(
    /^https:\/\/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders|folders)\/([A-Za-z0-9_-]+)/,
  );
  const id = match ? match[1] : value;
  if (!/^[A-Za-z0-9_-]+$/.test(id))
    throw backendError("UPLOAD_FOLDER_CONFIGURATION", "open_upload_folder");
  return operation("DRIVE_ACCESS_FAILED", "open_upload_folder", () => {
    const folder = DriveApp.getFolderById(id);
    folder.getName();
    if (folder.getSharingAccess() !== DriveApp.Access.PRIVATE)
      throw backendError("UPLOAD_FOLDER_NOT_PRIVATE", "check_folder_privacy");
    return folder;
  });
}
function saveImage(folder, orderId, itemIndex, imageIndex, image) {
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[
    image.mimeType
  ];
  if (
    !ext ||
    typeof image.base64 !== "string" ||
    image.base64.length > 2800000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(image.base64)
  )
    throw backendError("IMAGE_INVALID", "validate_image");
  const bytes = operation("IMAGE_INVALID", "decode_image", () =>
    Utilities.base64Decode(image.base64),
  );
  if (!bytes.length || bytes.length >= CONFIG.MAX_IMAGE_BYTES)
    throw backendError("IMAGE_SIZE_LIMIT", "validate_image");
  const u = (i) => (bytes[i] + 256) % 256;
  const jpeg =
    bytes.length >= 3 && u(0) === 255 && u(1) === 216 && u(2) === 255;
  const png =
    bytes.length >= 8 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => u(i) === v);
  const webp =
    bytes.length >= 12 &&
    String.fromCharCode.apply(null, bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode.apply(null, bytes.slice(8, 12)) === "WEBP";
  if (!(
    (ext === "jpg" && jpeg) ||
    (ext === "png" && png) ||
    (ext === "webp" && webp)
  ))
    throw backendError("IMAGE_SIGNATURE_INVALID", "validate_image");
  const name =
    orderId + "_item-" + itemIndex + "_image-" + imageIndex + "." + ext;
  const file = operation("DRIVE_WRITE_FAILED", "save_image", () => {
    const existing = folder.getFilesByName(name);
    return existing.hasNext()
      ? existing.next()
      : folder.createFile(Utilities.newBlob(bytes, image.mimeType, name));
  });
  return [
    orderId,
    itemIndex,
    imageIndex,
    file.getId(),
    file.getUrl(),
    safeCell(image.filename || name),
    image.mimeType,
  ];
}
function diagnoseConfiguration() {
  const s = settings();
  sheets(false);
  const folder = s.folder ? uploadFolder(s) : null;
  return {
    ok: true,
    diagnostic: true,
    backendVersion: CONFIG.VERSION,
    spreadsheet: "accessible",
    drive: folder ? "accessible_private" : "not_configured",
    notification: s.email ? "configured" : "not_configured",
  };
}
function doPost(e) {
  let id = "",
    committed = false;
  try {
    if (
      !e ||
      !e.postData ||
      !e.postData.contents ||
      e.postData.contents.length > CONFIG.MAX_BODY_CHARS
    )
      throw backendError("REQUEST_SIZE_LIMIT", "read_request");
    const p = operation("JSON_INVALID", "parse_request", () =>
      JSON.parse(e.postData.contents),
    );
    const s = settings();
    authenticate(p, s);
    delete p.secret;
    if (p.action === "diagnose") return respond(diagnoseConfiguration());
    validateOrder(p);
    id = p.orderId;
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) throw backendError("BUSY", "acquire_lock");
    let duplicate = false;
    try {
      const db = sheets(false);
      duplicate = !!findOrder(db.Orders, id);
      if (!duplicate) {
        // No images means no Drive access: optional images must remain optional.
        const hasImages = p.items.some((item) => item.images.length > 0);
        const folder = hasImages ? uploadFolder(s) : null;
        const itemRows = [],
          imageRows = [];
        p.items.forEach((item, i) => {
          itemRows.push([
            id,
            i + 1,
            safeCell(item.name),
            item.quantity,
            item.unit,
            safeCell(item.notes),
          ]);
          item.images.forEach((image, j) =>
            imageRows.push(saveImage(folder, id, i + 1, j + 1, image)),
          );
        });
        operation("SHEETS_WRITE_FAILED", "save_children", () => {
          [db.OrderItems, db.OrderImages].forEach((sheet) =>
            relatedRows(sheet, id)
              .reverse()
              .forEach((row) => sheet.deleteRow(row)),
          );
          if (itemRows.length)
            db.OrderItems.getRange(
              db.OrderItems.getLastRow() + 1,
              1,
              itemRows.length,
              6,
            ).setValues(itemRows);
          if (imageRows.length)
            db.OrderImages.getRange(
              db.OrderImages.getLastRow() + 1,
              1,
              imageRows.length,
              7,
            ).setValues(imageRows);
          SpreadsheetApp.flush();
        });
        operation("SHEETS_WRITE_FAILED", "commit_order", () => {
          const c = p.customer,
            d = p.delivery;
          db.Orders.appendRow([
            id,
            new Date().toISOString(),
            p.locale,
            safeCell(c.name),
            safeCell(c.businessName),
            safeCell(c.email),
            safeCell(c.phone),
            safeCell(c.preferredContact),
            safeCell(d.country),
            safeCell(d.city),
            safeCell(d.address),
            safeCell(d.requestedDate),
            d.urgency,
            safeCell(p.notes),
            true,
            "New",
            "Pending",
            "",
          ]);
          SpreadsheetApp.flush();
        });
      }
      committed = true;
    } finally {
      lock.releaseLock();
    }
    let notificationStatus = "Pending";
    try {
      notificationStatus = sendOrderNotification(id);
    } catch (error) {
      report(error, id);
      notificationStatus = "Failed";
    }
    return respond({
      ok: true,
      persisted: true,
      orderId: id,
      duplicate,
      notificationStatus,
    });
  } catch (error) {
    report(error, id);
    if (committed)
      return respond({
        ok: true,
        persisted: true,
        orderId: id,
        notificationStatus: "Pending",
      });
    return respond({
      ok: false,
      persisted: false,
      orderId: id || undefined,
      error: "Could not confirm request. Retry with the same order ID.",
      code: error.safeCode || "INTERNAL_ERROR",
      stage: error.safeStage || "internal",
    });
  }
}
function sendOrderNotification(orderId) {
  const s = settings(),
    db = sheets(false),
    sheet = db.Orders;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw backendError("BUSY", "notify_lock");
  let row, order;
  try {
    row = findOrder(sheet, orderId);
    if (!row) throw backendError("ORDER_NOT_FOUND", "notify_read");
    order = sheet.getRange(row, 1, 1, 18).getValues()[0];
    if (order[16] === "Sent") return "Sent";
    if (
      order[16] === "Sending" &&
      (!order[17] || Date.now() - Date.parse(order[17]) < 300000)
    )
      return "Pending";
    sheet
      .getRange(row, 17, 1, 2)
      .setValues([["Sending", new Date().toISOString()]]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  try {
    if (!s.email || !/^\S+@\S+\.\S+$/.test(s.email))
      throw backendError("NOTIFICATION_CONFIGURATION", "notify_email");
    const records = (name) =>
      relatedRows(db[name], orderId).map(
        (r) => db[name].getRange(r, 1, 1, HEADERS[name].length).getValues()[0],
      );
    const products = records("OrderItems")
      .map(
        (r) =>
          "<li>" +
          html(r[2]) +
          " — " +
          html(r[3]) +
          " " +
          html(r[4]) +
          "<p>" +
          html(r[5]) +
          "</p></li>",
      )
      .join("");
    const images = records("OrderImages")
      .map(
        (r) => '<li><a href="' + html(r[4]) + '">' + html(r[5]) + "</a></li>",
      )
      .join("");
    const details = HEADERS.Orders.map(
      (label, i) =>
        "<tr><th>" + html(label) + "</th><td>" + html(order[i]) + "</td></tr>",
    ).join("");
    const sheetUrl =
      "https://docs.google.com/spreadsheets/d/" +
      CONFIG.SPREADSHEET_ID +
      "/edit";
    operation("NOTIFICATION_SEND_FAILED", "send_email", () => {
      if (MailApp.getRemainingDailyQuota() < 1)
        throw backendError("NOTIFICATION_QUOTA", "send_email");
      MailApp.sendEmail({
        to: s.email,
        subject: "[LOGISTIKA] New Order — " + orderId + " — " + order[12],
        body: "New order " + orderId + "\n" + sheetUrl,
        htmlBody:
          '<div style="font:15px Arial"><h2 style="color:#CC3333">LOGISTIKA</h2><table>' +
          details +
          "</table><h3>Products</h3><ul>" +
          products +
          "</ul><h3>Private reference images</h3><ul>" +
          images +
          '</ul><a href="' +
          sheetUrl +
          '">Open Google Sheet</a></div>',
        name: "LOGISTIKA",
      });
    });
    sheet
      .getRange(row, 17, 1, 2)
      .setValues([["Sent", new Date().toISOString()]]);
    return "Sent";
  } catch (error) {
    sheet.getRange(row, 17).setValue("Failed");
    throw error;
  }
}
function retryFailedNotifications() {
  const sh = sheets(false).Orders;
  if (sh.getLastRow() < 2) return;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 18).getValues();
  rows
    .filter(
      (row) =>
        row[16] === "Pending" ||
        row[16] === "Failed" ||
        (row[16] === "Sending" &&
          row[17] &&
          Date.now() - Date.parse(row[17]) >= 300000),
    )
    .slice(0, 20)
    .forEach((row) => {
      try {
        sendOrderNotification(String(row[0]));
      } catch (error) {
        report(error, String(row[0]));
      }
    });
}
function testNotification() {
  const s = settings();
  if (!s.email)
    throw backendError("NOTIFICATION_CONFIGURATION", "notify_email");
  MailApp.sendEmail({
    to: s.email,
    subject: "[LOGISTIKA] Test Notification",
    body: "Your existing LOGISTIKA notification channel is working.",
  });
}
