export function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
export function validPassword(value) {
  return typeof value === "string" && value.length >= 12 && value.length <= 128;
}
export function validName(value) {
  return typeof value === "string" && value.trim().length >= 2 && value.trim().length <= 100;
}
export function validUUID(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
