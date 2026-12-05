import { z } from "zod";
import { isValidPhoneNumber } from "libphonenumber-js";
import { DESTINATION_COUNTRY } from "@/config/delivery";
export const imageSchema = z.object({
  name: z.string().max(160),
  mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
  data: z.string().max(1000000),
});
const text = (max = 200) => z.string().trim().min(1).max(max);
export const requestSchema = z
  .object({
    locale: z.enum(["en", "fa", "ru", "hy"]),
    idempotencyKey: z.uuid(),
    orderDate: z.string().regex(/^20\d{6}$/),
    orderId: z
      .string()
      .regex(/^LG-[A-Za-z0-9-]{8,80}$/)
      .optional(),
    website: z.string().max(0),
    products: z
      .array(
        z.object({
          name: text(),
          quantity: z.number().positive().max(1e9),
          unit: z.enum(["kg", "g", "piece", "box", "carton", "package"]),
          description: z.string().max(2000),
          images: z.array(imageSchema).max(3),
        }),
      )
      .min(1)
      .max(15),
    country: z.literal(DESTINATION_COUNTRY),
    city: text(),
    address: z.string().max(500),
    date: z.string().refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v)),
    urgency: z.enum(["ECONOMY", "STANDARD", "EXPRESS"]),
    name: text(),
    business: z.string().max(200),
    email: z.email().max(254),
    phone: text(40).refine((v) => isValidPhoneNumber(v)),
    contact: z.enum(["Phone", "Email", "WhatsApp", "Telegram"]),
    telegram: z.string().max(80),
    notes: z.string().max(3000),
    consent: z.literal(true),
  })
  .refine(
    (data) => {
      const random = data.idempotencyKey.replaceAll("-", "").toUpperCase();
      return (
        !data.orderId ||
        data.orderId === `LG-${data.orderDate}-${random}` ||
        data.orderId === `LG-${random}`
      );
    },
    { path: ["orderId"], message: "Invalid request identifier" },
  );
export type RequestData = z.infer<typeof requestSchema>;
