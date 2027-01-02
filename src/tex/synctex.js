// SyncTeX: which place on the page comes from which line of the source, and back.
// Distances are in PDF points (1/72 inch) from the top left corner of the page.

export function parseSyncTex(text, files) {
  const known = new Set(files);
  const inputs = new Map();
  const header = {};
  const pages = new Map();
  let page = null;
  let unit = 1;
  const file = (path) => {
    const clean = path.replace(/^(\.\/|\/)+/, '').replace(/\/\.\//g, '/');
    return known.has(clean) ? clean : null;
  };
  for (const line of text.split('\n')) {
    const kind = line[0];
    if (!page) {
      const match = line.match(/^(Unit|Magnification|X Offset|Y Offset):(-?\d+)/);
      if (match) header[match[1]] = Number(match[2]);
    }
    if (line.startsWith('Input:')) {
      const at = line.indexOf(':', 6);
      inputs.set(Number(line.slice(6, at)), file(line.slice(at + 1)));
    } else if (kind === '{') {
      // A scaled point is 1/65536 of a TeX point, of which 72.27 make an inch.
      unit = ((header.Unit || 1) * (header.Magnification || 1000)) / 1000 / 65781.76;
      page = [];
      pages.set(Number(line.slice(1)), page);
    } else if (kind === '}') page = null;
    else if (page && '[(hvxkg$'.includes(kind)) {
      const match = line.match(/^.(\d+),(\d+)(?:,-?\d+)?:(-?\d+),(-?\d+)(?::(-?\d+)(?:,(-?\d+),(-?\d+))?)?/);
      const source = match && inputs.get(Number(match[1]));
      if (!source) continue;
      const [x, y, width, height, depth] = [3, 4, 5, 6, 7].map((i) => Number(match[i] ?? 0) * unit);
      const box = '[(hv'.includes(kind);
      page.push({ box, vertical: kind === '[' || kind === 'v', file: source, line: Number(match[2]), x, y, width, height: box ? height : 0, depth: box ? depth : 0 });
    }
  }
  return pages;
}

/** Where a line of the source ended up, or null. */
export function toPage(pages, file, line) {
  let best = null;
  for (const [number, records] of pages) {
    for (const r of records) {
      if (r.file !== file || r.vertical) continue;
      // A line without output of its own belongs to what follows it.
      const distance = r.line >= line ? r.line - line : (line - r.line) * 1.5 + 0.5;
      if (!best || distance < best.distance || (distance === best.distance && number === best.page && r.y < best.y - 1)) best = { distance, page: number, x: r.x, y: r.y, line: r.line };
    }
  }
  if (!best || best.distance > 60) return null;
  // Spaces above a paragraph carry its line too. The place is the first row with something to see.
  const rows = [];
  for (const r of pages.get(best.page)) {
    if (r.file !== file || r.line !== best.line || r.vertical) continue;
    const row = rows.find((other) => Math.abs(other[0].y - r.y) < 1);
    if (row) row.push(r);
    else rows.push([r]);
  }
  const extent = (row) => Math.max(...row.map((r) => r.x + Math.max(0, r.width))) - Math.min(...row.map((r) => r.x));
  const same = rows.sort((a, b) => a[0].y - b[0].y).find((row) => extent(row) > 15) ?? rows[0];
  const left = Math.min(...same.map((r) => r.x));
  const right = Math.max(...same.map((r) => r.x + Math.max(0, r.width)));
  const height = Math.max(8, ...same.map((r) => r.height));
  return { page: best.page, x: left, y: same[0].y - height, width: Math.max(20, right - left), height: height + Math.max(2, ...same.map((r) => r.depth)) };
}

/** The source of a place on a page, or null. */
export function toSource(pages, number, x, y) {
  const records = pages.get(number) ?? [];
  let best = null;
  for (const r of records) {
    if (r.vertical) continue;
    const dy = r.box ? Math.max(0, r.y - r.height - y, y - r.y - r.depth) : Math.max(0, Math.abs(r.y - 3 - y) - 5);
    const dx = Math.max(0, r.x - x, x - r.x - Math.max(0, r.width));
    // Single letters and spaces know their line better than the box around the whole paragraph does.
    const score = dy * 12 + dx + (r.box ? 4 + r.width / 200 : 0);
    if (!best || score < best.score) best = { score, file: r.file, line: r.line };
  }
  return best && { file: best.file, line: best.line };
}
