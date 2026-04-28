export const IMAGE_TYPES = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/webp': [0x52, 0x49, 0x46, 0x46],
  'image/gif': [0x47, 0x49, 0x46, 0x38],
  'image/svg+xml': null,
} as const;

export const DOCUMENT_TYPES = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    0x50, 0x4b, 0x03, 0x04,
  ],
  'text/csv': null,
  'text/plain': null,
} as const;

export const UPLOAD_LIMITS = {
  image: {
    maxSizeBytes: 5 * 1024 * 1024,
    maxSizeMB: 5,
    allowedTypes: Object.keys(IMAGE_TYPES),
  },
  document: {
    maxSizeBytes: 20 * 1024 * 1024,
    maxSizeMB: 20,
    allowedTypes: Object.keys(DOCUMENT_TYPES),
  },
  avatar: {
    maxSizeBytes: 2 * 1024 * 1024,
    maxSizeMB: 2,
    allowedTypes: ['image/jpeg', 'image/png', 'image/webp'],
  },
} as const;

export type UploadCategory = keyof typeof UPLOAD_LIMITS;

export async function validateMagicBytes(
  buffer: ArrayBuffer,
  mimeType: string,
): Promise<boolean> {
  const bytes = new Uint8Array(buffer.slice(0, 8));
  const allTypes = { ...IMAGE_TYPES, ...DOCUMENT_TYPES };
  const magicBytes = allTypes[mimeType as keyof typeof allTypes];
  if (magicBytes === null) return true;
  if (magicBytes === undefined) return false;
  return magicBytes.every((byte, i) => bytes[i] === byte);
}

export function sanitizeFilename(filename: string): string {
  return filename
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\.\./g, '-')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .slice(0, 255);
}
