// Inspect only EXIF containers. Ignore camera model, dates, orientation and
// unrelated metadata. Never return coordinates or modify the original bytes.
export function hasPhotoLocation(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = view.byteLength;
  function exif(start: number, end: number) {
    if (
      end - start >= 6 &&
      view.getUint32(start) === 0x45786966 &&
      view.getUint16(start + 4) === 0
    )
      start += 6;
    if (end - start < 8) return false;
    const t = new DataView(bytes.buffer, bytes.byteOffset + start, end - start);
    const little = t.getUint32(0) === 0x49492a00;
    if (!little && t.getUint32(0) !== 0x4d4d002a) return false;
    const u16 = (i: number) => t.getUint16(i, little);
    const u32 = (i: number) => t.getUint32(i, little);
    function field(dir: number, tag: number, type: number, count: number) {
      if (dir < 8 || dir + 2 > t.byteLength) return;
      const n = u16(dir);
      if (n > 1024 || dir + 2 + 12 * n > t.byteLength) return;
      for (let i = dir + 2; i < dir + 2 + n * 12; i += 12)
        if (u16(i) === tag && u16(i + 2) === type && u32(i + 4) === count)
          return i + 8;
    }
    const pointer = field(u32(4), 0x8825, 4, 1);
    if (!pointer) return false;
    const gps = u32(pointer);
    let nonzero = false;
    function valid(tag: number, max: number) {
      const entry = field(gps, tag, 5, 3);
      if (!entry) return false;
      const off = u32(entry);
      if (off < 8 || off + 24 > t.byteLength) return false;
      const part = (i: number) => u32(off + i) / u32(off + i + 4);
      const d = part(0),
        m = part(8),
        s = part(16);
      if (d || m || s) nonzero = true;
      return m < 60 && s < 60 && d + m / 60 + s / 3600 <= max;
    }
    // Some cameras write zero for both coordinates when there is no fix.
    return valid(2, 90) && valid(4, 180) && nonzero;
  }
  if (size < 12) return false;
  if (view.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 4 <= size && bytes[i] === 255;) {
      const marker = bytes[i + 1];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 255) {
        i++;
        continue;
      }
      const length = view.getUint16(i + 2),
        end = i + 2 + length;
      if (length < 2 || end > size) break;
      if (marker === 0xe1 && exif(i + 4, end)) return true;
      i = end;
    }
  }
  const png =
    view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a;
  const webp =
    view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250;
  if (png || webp) {
    for (let i = png ? 8 : 12; i + 8 <= size;) {
      const len = view.getUint32(png ? i : i + 4, webp),
        end = i + 8 + len;
      if (end > size) break;
      if (
        view.getUint32(png ? i + 4 : i) === (png ? 0x65584966 : 0x45584946) &&
        exif(i + 8, end)
      )
        return true;
      i = end + (png ? 4 : len % 2);
    }
  }
  return false;
}
