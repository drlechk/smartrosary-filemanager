// Fixed at build time so the device bundle can omit USB-only services.
export const embedded = import.meta.env.MODE === "device";
