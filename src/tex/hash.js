// Stands in for blake3-wasm, whose browser build lacks a file. The engine only asks whether a text has changed, so a
// fast 64-bit hash without cryptographic claims is enough (cyrb53 by bryc, public domain, with all bits kept).
export function hash(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return { toString: () => [a, b].map((part) => (part >>> 0).toString(16).padStart(8, '0')).join('') };
}
