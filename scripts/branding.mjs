import sharp from "sharp";
import { mkdir, writeFile, access } from "node:fs/promises";
const input = "public/branding/favicon.png";
try {
  await access(input);
} catch {
  console.error("Supply the approved rabbit favicon at " + input);
  process.exit(1);
}
await mkdir("public/branding", { recursive: true });
const sizes = [16, 32, 48, 180, 192, 512];
const buffers = [];
for (const size of sizes) {
  const png = await sharp(input)
    .resize(size, size, { fit: "contain", background: "#080808" })
    .ensureAlpha()
    .png()
    .toBuffer();
  await writeFile(`public/branding/icon-${size}.png`, png);
  if (size <= 48) buffers.push({ size, png });
  if (size === 192) await writeFile("src/app/icon.png", png);
  if (size === 180) await writeFile("src/app/apple-icon.png", png);
}
const header = Buffer.alloc(6 + 16 * buffers.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(buffers.length, 4);
let offset = header.length;
buffers.forEach(({ size, png }, i) => {
  const at = 6 + 16 * i;
  header[at] = size;
  header[at + 1] = size;
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(png.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += png.length;
});
await writeFile(
  "src/app/favicon.ico",
  Buffer.concat([header, ...buffers.map((b) => b.png)]),
);
console.log("Approved favicon variants generated.");
