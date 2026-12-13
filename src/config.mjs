import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchSettings } from './launch-copy.mjs';

export const root = dirname(dirname(fileURLToPath(import.meta.url)));
export const loadConfig = (overrides = {}) => {
  const port = Number(process.env.PORT || 3000);
  const production = process.env.NODE_ENV === 'production';
  const siteUrl = new URL(process.env.SITE_URL || `http://localhost:${port}`);
  if (production && siteUrl.protocol !== 'https:') throw new Error('Production requires an HTTPS SITE_URL');
  return {
    port, production, siteUrl: siteUrl.origin, host: process.env.HOST || '127.0.0.1',
    dataDir: resolve(process.env.DATA_DIR || resolve(root, 'data')),
    adminEmail: process.env.ADMIN_EMAIL, adminPassword: process.env.ADMIN_PASSWORD,
    mailFrom: process.env.MAIL_FROM, mailKey: process.env.RESEND_API_KEY,
    s3Bucket: process.env.S3_BUCKET, s3Region: process.env.AWS_REGION || 'us-east-1',
    s3Endpoint: process.env.S3_ENDPOINT, ...launchSettings(), ...overrides
  };
};
