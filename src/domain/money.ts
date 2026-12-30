export function fromPaise(value: string) {
  const digits = value.padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function toPaise(value: string) {
  if (!/^(0|[1-9][0-9]{0,7})([.][0-9]{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const amount = BigInt(whole + fraction.padEnd(2, "0"));
  return amount > 0n ? amount.toString() : null;
}
