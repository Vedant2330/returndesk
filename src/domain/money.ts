export function fromPaise(value: string) {
  const digits = value.padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}
