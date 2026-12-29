export const MAX_SHARE_BYTES = 24 * 1024 * 1024;

interface ShareBridge {
  postMessage(request: { name: string; data: string }): Promise<boolean>;
}

/** Present the system share sheet and wait for completion or cancellation. */
export async function shareFile(file: File) {
  const bridge = (window as Window & { webkit?: { messageHandlers?: { demiShare?: ShareBridge } } })
    .webkit?.messageHandlers?.demiShare;
  if (!bridge || !file.size || file.size > MAX_SHARE_BYTES) throw new Error('Cannot share this file.');
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(',')[1]!);
    reader.readAsDataURL(file);
  });
  return bridge.postMessage({ name: file.name, data });
}
