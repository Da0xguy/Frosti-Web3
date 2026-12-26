/** Phones from before 2022 can't draw rounded boxes on a canvas or in a saved shape. */
for (const kind of [globalThis.CanvasRenderingContext2D, globalThis.Path2D]) {
  if (!kind || 'roundRect' in kind.prototype) continue;
  (kind.prototype as CanvasPath).roundRect = function roundRect(
    this: CanvasPath,
    x: number,
    y: number,
    w: number,
    h: number,
    radii?: number | DOMPointInit | Iterable<number | DOMPointInit>
  ): void {
    let tl = 0;
    let tr = 0;
    let br = 0;
    let bl = 0;

    const extract = (val: number | DOMPointInit | undefined): number => {
      if (typeof val === 'number') return Number.isFinite(val) ? Math.max(0, val) : 0;
      if (val && typeof val === 'object') {
        const rx = typeof val.x === 'number' && Number.isFinite(val.x) ? val.x : 0;
        const ry = typeof val.y === 'number' && Number.isFinite(val.y) ? val.y : rx;
        return Math.max(0, Math.min(rx, ry));
      }
      return 0;
    };

    if (typeof radii === 'number' || (radii && typeof radii === 'object' && !Symbol.iterator.toString && 'x' in radii)) {
      const r = extract(radii as number | DOMPointInit);
      tl = tr = br = bl = r;
    } else if (radii && typeof radii === 'object' && Symbol.iterator in radii) {
      const arr = Array.from(radii);
      if (arr.length === 1) {
        tl = tr = br = bl = extract(arr[0]);
      } else if (arr.length === 2) {
        tl = br = extract(arr[0]);
        tr = bl = extract(arr[1]);
      } else if (arr.length === 3) {
        tl = extract(arr[0]);
        tr = bl = extract(arr[1]);
        br = extract(arr[2]);
      } else if (arr.length >= 4) {
        tl = extract(arr[0]);
        tr = extract(arr[1]);
        br = extract(arr[2]);
        bl = extract(arr[3]);
      }
    } else if (radii !== undefined) {
      const r = extract(radii as DOMPointInit);
      tl = tr = br = bl = r;
    }

    const absW = Math.abs(w);
    const absH = Math.abs(h);
    const left = w >= 0 ? x : x + w;
    const top = h >= 0 ? y : y + h;
    const maxR = Math.min(absW / 2, absH / 2);
    tl = Math.min(tl, maxR);
    tr = Math.min(tr, maxR);
    br = Math.min(br, maxR);
    bl = Math.min(bl, maxR);

    this.moveTo(left + tl, top);
    this.lineTo(left + absW - tr, top);
    if (tr > 0) this.quadraticCurveTo(left + absW, top, left + absW, top + tr);
    else this.lineTo(left + absW, top);
    this.lineTo(left + absW, top + absH - br);
    if (br > 0) this.quadraticCurveTo(left + absW, top + absH, left + absW - br, top + absH);
    else this.lineTo(left + absW, top + absH);
    this.lineTo(left + bl, top + absH);
    if (bl > 0) this.quadraticCurveTo(left, top + absH, left, top + absH - bl);
    else this.lineTo(left, top + absH);
    this.lineTo(left, top + tl);
    if (tl > 0) this.quadraticCurveTo(left, top, left + tl, top);
    else this.lineTo(left, top);
    this.closePath();
  };
}
