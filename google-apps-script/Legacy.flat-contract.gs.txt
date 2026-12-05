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
function configuration() {
  const p = PropertiesService.getScriptProperties().getProperties();
  [
    "SPREADSHEET_ID",
    "UPLOAD_FOLDER_ID",
    "NOTIFICATION_EMAIL",
    "API_SECRET",
  ].forEach((k) => {
    if (!p[k]) throw Error("Missing configuration");
  });
  return p;
}
function initializeSheets() {
  const p = configuration(),
    ss = SpreadsheetApp.openById(p.SPREADSHEET_ID);
  Object.keys(HEADERS).forEach((name) => {
    const s = ss.getSheetByName(name) || ss.insertSheet(name);
    if (!s.getLastRow()) {
      s.appendRow(HEADERS[name]);
      s.setFrozenRows(1);
    } else if (
      JSON.stringify(
        s.getRange(1, 1, 1, HEADERS[name].length).getValues()[0],
      ) !== JSON.stringify(HEADERS[name])
    )
      throw Error("Unexpected sheet headers: " + name);
  });
}
function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function safe(value) {
  const s = String(value == null ? "" : value);
  return /^[\s]*[=+\-@\t\r]/.test(s) ? "'" + s : s;
}
function html(value) {
  return String(value == null ? "" : value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
function validate(d) {
  const str = (v, max, required) => {
    if (typeof v !== "string" || v.length > max || (required && !v.trim()))
      throw Error("Invalid field");
  };
  str(d.idempotencyKey, 36, true);
  if (
    !/^[a-f0-9-]{36}$/i.test(d.idempotencyKey) ||
    d.website !== "" ||
    !["en", "fa", "ru", "hy"].includes(d.locale) ||
    d.consent !== true
  )
    throw Error("Invalid request");
  if (
    !Array.isArray(d.products) ||
    !d.products.length ||
    d.products.length > 15
  )
    throw Error("Invalid products");
  d.products.forEach((p) => {
    str(p.name, 200, true);
    str(p.description, 2000, false);
    if (
      typeof p.quantity !== "number" ||
      !isFinite(p.quantity) ||
      p.quantity <= 0 ||
      p.quantity > 1e9 ||
      !["kg", "g", "piece", "box", "carton", "package"].includes(p.unit)
    )
      throw Error("Invalid product");
    if (!Array.isArray(p.images) || p.images.length > 3)
      throw Error("Invalid images");
    p.images.forEach((im) => {
      str(im.name, 160, true);
      str(im.data, 1000000, true);
      if (
        im.mime !== "image/webp" ||
        !/^UklGR[A-Za-z0-9+/]*={0,2}$/.test(im.data)
      )
        throw Error("Invalid image");
      const b = Utilities.base64Decode(im.data);
      if (
        b.length > 750000 ||
        String.fromCharCode.apply(null, b.slice(8, 12)) !== "WEBP"
      )
        throw Error("Invalid image");
    });
  });
  ["country", "city", "name"].forEach((k) => str(d[k], 200, true));
  str(d.business, 200, false);
  str(d.address, 500, false);
  str(d.notes, 3000, false);
  str(d.telegram, 80, false);
  str(d.date, 10, false);
  if (d.date && !/^\d{4}-\d{2}-\d{2}$/.test(d.date))
    throw Error("Invalid date");
  str(d.email, 254, true);
  str(d.phone, 40, true);
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) ||
    !/^\+[1-9][0-9 ()-]{6,30}$/.test(d.phone)
  )
    throw Error("Invalid contact");
  if (
    !["ECONOMY", "STANDARD", "EXPRESS"].includes(d.urgency) ||
    !["Phone", "Email", "WhatsApp", "Telegram"].includes(d.contact)
  )
    throw Error("Invalid selection");
}
function rowFor(sheet, id) {
  if (sheet.getLastRow() < 2) return 0;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  const i = rows.findIndex((r) => r[0] === id);
  return i < 0 ? 0 : i + 2;
}
function clearPartial(sheet, id) {
  if (sheet.getLastRow() < 2) return;
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--)
    if (ids[i][0] === id) sheet.deleteRow(i + 2);
}
function append(sheet, rows) {
  if (rows.length)
    sheet
      .getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length)
      .setValues(
        rows.map((row) =>
          row.map((v) => (typeof v === "string" ? safe(v) : v)),
        ),
      );
}
function doPost(e) {
  let confirmedOrderId = "";
  let lock;
  try {
    const p = configuration();
    if (!e || !e.postData || e.postData.contents.length > 3000000)
      return json({ ok: false, persisted: false });
    const d = JSON.parse(e.postData.contents);
    if (d.secret !== p.API_SECRET) return json({ ok: false, persisted: false });
    delete d.secret;
    validate(d);
    const digest = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      d.idempotencyKey,
    )
      .map((b) => ("0" + ((b + 256) % 256).toString(16)).slice(-2))
      .join("");
    // Deterministic random-derived identifier: same key always finds the same request.
    const id = "LG-" + digest.slice(0, 32).toUpperCase();
    const fingerprint = Utilities.base64Encode(
      Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        JSON.stringify(d),
      ),
    );
    lock = LockService.getScriptLock();
    if (!lock.tryLock(25000))
      return json({ ok: false, persisted: false, retryable: true });
    const ss = SpreadsheetApp.openById(p.SPREADSHEET_ID),
      orders = ss.getSheetByName("Orders"),
      items = ss.getSheetByName("OrderItems"),
      images = ss.getSheetByName("OrderImages");
    if (!orders || !items || !images) throw Error("Initialize sheets first");
    const existing = rowFor(orders, id);
    if (existing)
      return json({
        ok: true,
        persisted: true,
        orderId: id,
        notificationStatus: orders.getRange(existing, 17).getValue(),
      });
    const parent = DriveApp.getFolderById(p.UPLOAD_FOLDER_ID),
      folders = parent.getFoldersByName(id);
    const folder = folders.hasNext() ? folders.next() : parent.createFolder(id);
    if (folder.getDescription() && folder.getDescription() !== fingerprint)
      throw Error("Idempotency key conflict");
    folder.setDescription(fingerprint);
    // A retry reuses deterministic image filenames and repairs incomplete child rows.
    const imageRows = [];
    d.products.forEach((item, i) =>
      item.images.forEach((image, j) => {
        const name = id + "_item-" + (i + 1) + "_image-" + (j + 1) + ".webp";
        const files = folder.getFilesByName(name);
        const file = files.hasNext()
          ? files.next()
          : folder.createFile(
              Utilities.newBlob(
                Utilities.base64Decode(image.data),
                "image/webp",
                name,
              ),
            );
        imageRows.push([
          id,
          i + 1,
          j + 1,
          file.getId(),
          file.getUrl(),
          image.name,
          "image/webp",
        ]);
      }),
    );
    clearPartial(items, id);
    clearPartial(images, id);
    append(
      items,
      d.products.map((v, i) => [
        id,
        i + 1,
        v.name,
        v.quantity,
        v.unit,
        v.description,
      ]),
    );
    append(images, imageRows);
    SpreadsheetApp.flush();
    // Orders row is the commit marker, written only after every child record succeeds.
    append(orders, [
      [
        id,
        new Date().toISOString(),
        d.locale,
        d.name,
        d.business,
        d.email,
        d.phone,
        d.contact + (d.telegram ? " " + d.telegram : ""),
        d.country,
        d.city,
        d.address,
        d.date,
        d.urgency,
        d.notes,
        true,
        "New",
        "Pending",
        "",
      ],
    ]);
    SpreadsheetApp.flush();
    confirmedOrderId = id;
    let status = "Failed";
    try {
      sendOrderNotification(id);
      status = "Sent";
    } catch {
      const r = rowFor(orders, id);
      orders.getRange(r, 17).setValue("Failed");
    }
    return json({
      ok: true,
      persisted: true,
      orderId: id,
      notificationStatus: status,
    });
  } catch {
    if (confirmedOrderId)
      return json({
        ok: true,
        persisted: true,
        orderId: confirmedOrderId,
        notificationStatus: "Pending",
      });
    return json({
      ok: false,
      persisted: false,
      error: "Request could not be confirmed; retry with the same key.",
    });
  } finally {
    if (lock) lock.releaseLock();
  }
}
function sendOrderNotification(orderId) {
  const p = configuration(),
    ss = SpreadsheetApp.openById(p.SPREADSHEET_ID),
    sheet = ss.getSheetByName("Orders"),
    row = rowFor(sheet, orderId);
  if (!row) throw Error("Order missing");
  const order = sheet.getRange(row, 1, 1, 18).getValues()[0];
  if (order[16] === "Sent") return;
  const read = (name) => {
    const s = ss.getSheetByName(name);
    return s.getLastRow() < 2
      ? []
      : s
          .getRange(2, 1, s.getLastRow() - 1, s.getLastColumn())
          .getValues()
          .filter((r) => r[0] === orderId);
  };
  const details = HEADERS.Orders.map(
    (label, i) =>
      '<tr><th style="text-align:left;padding:8px">' +
      html(label) +
      "</th><td>" +
      html(order[i]) +
      "</td></tr>",
  ).join("");
  const products = read("OrderItems")
    .map(
      (r) =>
        "<li><strong>" +
        html(r[2]) +
        "</strong> — " +
        html(r[3]) +
        " " +
        html(r[4]) +
        "<p>" +
        html(r[5]) +
        "</p></li>",
    )
    .join("");
  const links = read("OrderImages")
    .map(
      (r) =>
        "<li>Item " +
        html(r[1]) +
        ': <a href="' +
        html(r[4]) +
        '">' +
        html(r[5]) +
        "</a></li>",
    )
    .join("");
  const body =
    '<div style="font:15px Arial;color:#151515"><h1 style="color:#cc3333">LOGISTIKA</h1><h2>New product request</h2><table>' +
    details +
    "</table><h3>Products</h3><ul>" +
    products +
    "</ul><h3>Private reference images</h3><ul>" +
    links +
    '</ul><p><a href="' +
    html(ss.getUrl()) +
    '">Open customer requests</a></p></div>';
  MailApp.sendEmail({
    to: p.NOTIFICATION_EMAIL,
    subject: "[LOGISTIKA] New Request — " + orderId + " — " + order[12],
    body: "New LOGISTIKA request " + orderId + "\n" + ss.getUrl(),
    htmlBody: body,
  });
  sheet.getRange(row, 17, 1, 2).setValues([["Sent", new Date().toISOString()]]);
}
function retryFailedNotifications() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const ss = SpreadsheetApp.openById(configuration().SPREADSHEET_ID),
      s = ss.getSheetByName("Orders");
    if (s.getLastRow() < 2) return;
    const rows = s.getRange(2, 1, s.getLastRow() - 1, 18).getValues();
    let attempts = 0;
    for (const r of rows) {
      if (["Pending", "Failed"].includes(r[16]) && attempts++ < 20) {
        try {
          sendOrderNotification(r[0]);
        } catch {
          /* Leave pending for the next scheduled retry. */
        }
      }
    }
  } finally {
    lock.releaseLock();
  }
}
