'use strict';

// Decode on demand into the final worker buffer. Keep the file: path free of fetch().
async function unpackNetwork({base64, meta}) {
  let offset = 0;
  const gzip = new ReadableStream({
    pull(controller) {
      if (offset === base64.length) return controller.close();
      // Only split at a complete base64 quartet.
      const chunk = base64.slice(offset, offset + 1024 * 1024);
      offset += chunk.length;
      if (Uint8Array.fromBase64) {
        controller.enqueue(Uint8Array.fromBase64(chunk));
      } else {
        const text = atob(chunk);
        const bytes = new Uint8Array(text.length);
        for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        controller.enqueue(bytes);
      }
    }
  });
  const reader = gzip.pipeThrough(new DecompressionStream('gzip')).getReader();
  const output = new Uint8Array(meta.uncompressedBytes);
  let written = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    if (written + value.length > output.length) {
      await reader.cancel();
      throw new Error('Unexpected network size.');
    }
    output.set(value, written);
    written += value.length;
  }
  if (written !== output.length) throw new Error('Incomplete network.');
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', output);
    const hash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
    if (hash !== meta.sha256) throw new Error('Network integrity check failed.');
  }
  return output.buffer;
}

if (typeof module !== 'undefined') module.exports = unpackNetwork;
