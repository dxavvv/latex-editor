const text = new TextDecoder();
const field = (block, from, length) => text.decode(block.subarray(from, from + length)).split('\0')[0];

/** The files of a tar archive. Long names come in an entry of their own before the file. */
export function untar(data) {
  const files = new Map();
  let long = null;
  for (let at = 0; at + 512 <= data.length && data[at];) {
    const head = data.subarray(at, at + 512);
    const size = parseInt(field(head, 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(head[156] || 48);
    const body = data.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if (type === 'L') long = field(body, 0, size);
    else if (type === 'x') long = text.decode(body).match(/^\d+ path=(.*)$/m)?.[1] ?? long;
    else if (type !== 'g') {
      const prefix = field(head, 257, 5) === 'ustar' ? field(head, 345, 155) : '';
      const name = long ?? (prefix ? `${prefix}/${field(head, 0, 100)}` : field(head, 0, 100));
      long = null;
      if (type === '0') files.set(name, body.slice());
    }
  }
  return files;
}

/** Where a file of an archive belongs in the TeX tree, or null if no TeX run reads it. */
export function treePath(name) {
  const path = name.replace(/^.*?texmf-dist\//, '');
  return /^(doc|source|scripts|tlpkg)\//.test(path) ? null : `/texlive/texmf-dist/${path}`;
}
