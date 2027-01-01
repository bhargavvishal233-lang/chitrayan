import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export type AssetTier = 'public' | 'protected';

export interface InspectedMediaFile {
  id: string;
  tier: AssetTier;
  folder: string;
  fileName: string;
  publicOrApiPath: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  sha256: string;
}

export interface StorageCapabilities {
  driver: 'repo_bundled';
  sparkPlanSafe: true;
  billingEnabled: false;
  writableInCurrentRuntime: boolean;
  externalProviderConnected: null;
  protectedRootRelative: string;
  publicRootRelative: string;
  recommendedNoCostProviders: Array<{
    id: string;
    name: string;
    freeTierSummary: string;
    notes: string;
  }>;
}

const MIME_BY_EXT: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

export function inferMimeFromFilename(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

export function validateFileMagicBytes(buf: Buffer, ext: string): boolean {
  const lower = ext.toLowerCase();
  if (lower === '.webp') {
    return (
      buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  if (lower === '.png') {
    return (
      buf.length >= 24 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (lower === '.jpg' || lower === '.jpeg') {
    return buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (lower === '.pdf') {
    return buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-';
  }
  if (lower === '.ogg') {
    return buf.length >= 4 && buf.toString('ascii', 0, 4) === 'OggS';
  }
  if (lower === '.mp3') {
    return (
      buf.length >= 3 &&
      (buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0))
    );
  }
  if (lower === '.m4a') {
    return buf.length >= 8 && buf.toString('ascii', 4, 8) === 'ftyp';
  }
  return false;
}

export function parseImageDimensions(
  buf: Buffer,
  ext: string,
): { width: number | null; height: number | null } {
  const lower = ext.toLowerCase();
  try {
    if (lower === '.png' && buf.length >= 24) {
      return {
        width: buf.readUInt32BE(16),
        height: buf.readUInt32BE(20),
      };
    }

    if (lower === '.webp' && buf.length >= 30 && buf.toString('ascii', 12, 16) === 'VP8 ') {
      return {
        width: buf.readUInt16LE(26) & 0x3fff,
        height: buf.readUInt16LE(28) & 0x3fff,
      };
    }
    if (lower === '.webp' && buf.length >= 25 && buf.toString('ascii', 12, 16) === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    if (lower === '.webp' && buf.length >= 30 && buf.toString('ascii', 12, 16) === 'VP8X') {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { width: w, height: h };
    }

    if ((lower === '.jpg' || lower === '.jpeg') && buf.length >= 4) {
      let offset = 2;
      while (offset + 9 < buf.length) {
        if (buf[offset] !== 0xff) break;
        const marker = buf[offset + 1];
        if (
          marker === 0xc0 ||
          marker === 0xc1 ||
          marker === 0xc2 ||
          marker === 0xc3
        ) {
          return {
            height: buf.readUInt16BE(offset + 5),
            width: buf.readUInt16BE(offset + 7),
          };
        }
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {
    return { width: null, height: null };
  }
  return { width: null, height: null };
}

export async function isWorkspaceDiskWritable(): Promise<boolean> {
  if (process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return false;
  }
  try {
    const checkDir = path.resolve(process.cwd(), 'server-assets');
    await fs.mkdir(checkDir, { recursive: true });
    const probe = path.join(checkDir, `.write-probe-${process.pid}`);
    await fs.writeFile(probe, 'ok');
    await fs.rm(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

export async function getStorageCapabilities(): Promise<StorageCapabilities> {
  return {
    driver: 'repo_bundled',
    sparkPlanSafe: true,
    billingEnabled: false,
    writableInCurrentRuntime: await isWorkspaceDiskWritable(),
    externalProviderConnected: null,
    protectedRootRelative: 'server-assets/protected-books',
    publicRootRelative: 'public/art',
    recommendedNoCostProviders: [
      {
        id: 'vercel-blob',
        name: 'Vercel Blob (Hobby Free Tier)',
        freeTierSummary: 'Included in Vercel Hobby plan with private/public signed blobs',
        notes: 'Best fit for permanent runtime uploads without leaving Vercel or enabling Firebase Blaze.',
      },
      {
        id: 'cloudflare-r2',
        name: 'Cloudflare R2',
        freeTierSummary: '10 GB/month storage & zero egress fees (S3-compatible pre-signed URLs)',
        notes: 'Ideal for high-resolution 27-page illustrations, downloadable PDFs, and future audio tracks.',
      },
      {
        id: 'repo-bundled',
        name: 'Repository-Backed Bundled Assets (Active)',
        freeTierSummary: '100% free inside Git + Vercel function bundle (up to 250 MB)',
        notes: 'Currently active: works locally for dev uploads and deploys protected assets cleanly via Git push.',
      },
    ],
  };
}

export async function inspectBundledMediaFiles(): Promise<InspectedMediaFile[]> {
  const results: InspectedMediaFile[] = [];
  const cwd = process.cwd();

  const walkPublicArt = path.resolve(cwd, 'public', 'art');
  try {
    const entries = await fs.readdir(walkPublicArt, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (!MIME_BY_EXT[ext]) continue;
      const fullPath = path.join(walkPublicArt, ent.name);
      const buf = await fs.readFile(fullPath);
      const dims = parseImageDimensions(buf, ext);
      results.push({
        id: `public__${ent.name}`,
        tier: 'public',
        folder: 'storefront-art',
        fileName: ent.name,
        publicOrApiPath: `/art/${ent.name}`,
        mimeType: inferMimeFromFilename(ent.name),
        sizeBytes: buf.byteLength,
        width: dims.width,
        height: dims.height,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      });
    }
  } catch {
    // public/art optional in isolated serverless unit tests
  }

  const protectedRoot = path.resolve(cwd, 'server-assets', 'protected-books');
  try {
    const folders = await fs.readdir(protectedRoot, { withFileTypes: true });
    for (const folderEnt of folders) {
      if (!folderEnt.isDirectory()) continue;
      const folderDir = path.join(protectedRoot, folderEnt.name);
      const files = await fs.readdir(folderDir, { withFileTypes: true });
      for (const f of files) {
        if (!f.isFile()) continue;
        const ext = path.extname(f.name).toLowerCase();
        if (!MIME_BY_EXT[ext]) continue;
        const fullPath = path.join(folderDir, f.name);
        const buf = await fs.readFile(fullPath);
        const dims = parseImageDimensions(buf, ext);
        results.push({
          id: `protected__${folderEnt.name}__${f.name}`,
          tier: 'protected',
          folder: folderEnt.name,
          fileName: f.name,
          publicOrApiPath: `server-assets/protected-books/${folderEnt.name}/${f.name}`,
          mimeType: inferMimeFromFilename(f.name),
          sizeBytes: buf.byteLength,
          width: dims.width,
          height: dims.height,
          sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        });
      }
    }
  } catch {
    // server-assets optional in unit tests
  }

  return results.sort((a, b) => a.folder.localeCompare(b.folder) || a.fileName.localeCompare(b.fileName));
}

export async function writeRepoBundledAsset(params: {
  tier: AssetTier;
  folder: string;
  fileName: string;
  buffer: Buffer;
}): Promise<{ ok: true; file: InspectedMediaFile } | { ok: false; code: string; message: string }> {
  if (!(await isWorkspaceDiskWritable())) {
    return {
      ok: false,
      code: 'READ_ONLY_PRODUCTION_FS',
      message:
        'Vercel serverless production filesystems are read-only. Upload files locally on dev (`vercel dev`) to bundle into `server-assets/` via Git, or connect a zero-cost external object store (Vercel Blob / Cloudflare R2).',
    };
  }

  const ext = path.extname(params.fileName).toLowerCase();
  if (!MIME_BY_EXT[ext]) {
    return { ok: false, code: 'UNSUPPORTED_FILE_TYPE', message: `Unsupported file extension ${ext}.` };
  }
  if (!validateFileMagicBytes(params.buffer, ext)) {
    return {
      ok: false,
      code: 'INVALID_FILE_SIGNATURE',
      message: `File binary contents do not match ${ext} signature.`,
    };
  }
  if (params.buffer.byteLength > 8 * 1024 * 1024) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      message: 'Asset exceeds 8 MB single-file repository limit.',
    };
  }

  const cwd = process.cwd();
  const safeFolder = params.folder.replace(/[^a-z0-9-]/g, '').slice(0, 80) || 'general';
  const safeFile = path.basename(params.fileName).toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  const destDir =
    params.tier === 'protected'
      ? path.resolve(cwd, 'server-assets', 'protected-books', safeFolder)
      : path.resolve(cwd, 'public', 'art');
  const destPath = path.resolve(destDir, safeFile);
  if (!destPath.startsWith(destDir + path.sep)) {
    return { ok: false, code: 'INVALID_PATH', message: 'Invalid destination path.' };
  }

  await fs.mkdir(destDir, { recursive: true });
  await fs.writeFile(destPath, params.buffer);

  const dims = parseImageDimensions(params.buffer, ext);
  return {
    ok: true,
    file: {
      id:
        params.tier === 'protected'
          ? `protected__${safeFolder}__${safeFile}`
          : `public__${safeFile}`,
      tier: params.tier,
      folder: params.tier === 'protected' ? safeFolder : 'storefront-art',
      fileName: safeFile,
      publicOrApiPath:
        params.tier === 'protected'
          ? `server-assets/protected-books/${safeFolder}/${safeFile}`
          : `/art/${safeFile}`,
      mimeType: inferMimeFromFilename(safeFile),
      sizeBytes: params.buffer.byteLength,
      width: dims.width,
      height: dims.height,
      sha256: crypto.createHash('sha256').update(params.buffer).digest('hex'),
    },
  };
}
