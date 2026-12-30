"use client";
import { useEffect, useState } from "react";
// A single message survives client navigation. No customer data is stored.
let next = "";
export function announceNext(text: string) {
  next = text;
}
export function Notice() {
  const [message, set] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      set(next);
      next = "";
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return message ? (
    <p role="status" className="success">
      {message}
    </p>
  ) : null;
}
