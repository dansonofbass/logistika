import type { RequestData } from "../src/lib/validation/request";
export const valid: RequestData = {
  orderDate: "20261205",
  idempotencyKey: "b35a7fcf-8fa9-4f80-82ee-0870b6c9e204",
  locale: "en",
  website: "",
  products: [
    {
      name: "پسته · Պիստակ · Фисташки",
      quantity: 1.5,
      unit: "kg",
      description: "Raw",
      images: [],
    },
  ],
  country: "Armenia",
  city: "Yerevan",
  address: "",
  date: "",
  urgency: "STANDARD",
  name: "Test Customer",
  business: "",
  email: "test@example.com",
  phone: "+37494123456",
  contact: "Email",
  telegram: "",
  notes: "",
  consent: true,
};
