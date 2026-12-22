// Default to the public contact number displayed by Four Bridges.
const configured = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/[+()\s-]/g, "") ?? "";
export const whatsappNumber = /^[1-9]\d{7,14}$/.test(configured) ? configured : "34631817242";
export const whatsappUrl = `https://wa.me/${whatsappNumber}`;
