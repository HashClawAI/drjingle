import { createHash } from 'node:crypto';

// Use a short, filesystem-safe identifier even for percent-encoded legacy links.
export const qrKey = (url: string) => createHash('sha256').update(url).digest('hex').slice(0, 24);
