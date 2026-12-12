// PNG's single zlib stream can span many canvas strips. Never allocate a full
// uncompressed bitmap for an unusually long statement on a phone.
const crcTable = Uint32Array.from({length: 256}, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  return crc;
});

function chunk(name: string, data: Uint8Array<ArrayBuffer>) {
  const header = new Uint8Array(8);
  new DataView(header.buffer).setUint32(0, data.length);
  header.set(new TextEncoder().encode(name), 4);
  let crc = 0xffffffff;
  for (const part of [header.subarray(4), data]) {
    for (let i = 0; i < part.length; i++) crc = crcTable[(crc ^ part[i]) & 255] ^ (crc >>> 8);
  }
  const checksum = new Uint8Array(4);
  new DataView(checksum.buffer).setUint32(0, crc ^ 0xffffffff);
  return new Blob([header, data, checksum]);
}

export async function longPng(width: number, height: number, strips: AsyncIterable<Uint8ClampedArray>) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6], 8); // 8-bit RGBA
  const stream = new CompressionStream("deflate");
  const writer = stream.writable.getWriter();
  const output = new Response(stream.readable).arrayBuffer();
  const stride = width * 4;
  let lines = 0;
  try {
    for await (const rgba of strips) {
      if (rgba.length % stride !== 0) throw new Error("圖片列寬有誤，請重新匯出。");
      const rows = rgba.length / stride;
      lines += rows;
      // Each scanline starts with filter type 0.
      const block = new Uint8Array((stride + 1) * rows);
      for (let row = 0; row < rows; row++) {
        block.set(rgba.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1);
      }
      await writer.write(block);
    }
    if (lines !== height) throw new Error("圖片內容不完整，請重新匯出。");
    await writer.close();
  } catch (error) {
    await writer.abort(error).catch(() => {});
    await output.catch(() => {});
    throw error;
  }
  return new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", new Uint8Array(await output)),
    chunk("IEND", new Uint8Array(0)),
  ], {type: "image/png"});
}
