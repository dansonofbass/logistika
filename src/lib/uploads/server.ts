import sharp from "sharp";
import type { RequestData } from "@/lib/validation/request";
export async function validateAndCompressImages(data: RequestData) {
  for (const product of data.products)
    for (const image of product.images) {
      if (
        !image.data ||
        image.data.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data)
      )
        throw Error("Invalid image");
      const bytes = Buffer.from(image.data, "base64");
      if (
        bytes.length >= 2 * 1024 * 1024 ||
        bytes.toString("base64") !== image.data
      )
        throw Error("Invalid image");
      const signature =
        bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
          ? "jpeg"
          : bytes
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            ? "png"
            : bytes.subarray(0, 4).toString() === "RIFF" &&
                bytes.subarray(8, 12).toString() === "WEBP"
              ? "webp"
              : null;
      if (!signature || image.mime !== `image/${signature}`)
        throw Error("Invalid image");
      const meta = await sharp(bytes, {
        limitInputPixels: 40_000_000,
        animated: false,
      }).metadata();
      if (
        meta.format !== signature ||
        !meta.width ||
        !meta.height ||
        meta.width * meta.height > 40_000_000
      )
        throw Error("Invalid image");
      // Full decoding validates pixels; re-encoding removes EXIF/location metadata.
      const clean = await sharp(bytes, {
        limitInputPixels: 40_000_000,
        animated: false,
      })
        .rotate()
        .resize({
          width: 1400,
          height: 1400,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 78 })
        .toBuffer();
      if (clean.length >= 2 * 1024 * 1024) throw Error("Invalid image");
      image.data = clean.toString("base64");
      image.mime = "image/webp";
    }
}
