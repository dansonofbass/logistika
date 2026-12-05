export const contactConfig = {
  whatsapp: {
    display: "+374 93 561 409",
    number: "37493561409",
    url: "https://wa.me/37493561409",
  },
  phone: {
    display: "+374 93 561 409",
    number: "+37493561409",
    url: "tel:+37493561409",
  },
} as const;

export function whatsappUrl(message: string) {
  return `${contactConfig.whatsapp.url}?text=${encodeURIComponent(message)}`;
}
