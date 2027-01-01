import type { StoryPageDraft } from './adminApi';

const ALLOWED_IMAGE_EXT = new Set(['.webp', '.png', '.jpg', '.jpeg', '.pdf']);
const SAFE_FILENAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,90}\.(json|webp|png|jpg|jpeg|pdf)$/i;
const MAX_ENTRY_BYTES = 8 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 35 * 1024 * 1024;
const MAX_ENTRIES = 120;

export interface ParsedZipMediaEntry {
  fileName: string;
  ext: string;
  sizeBytes: number;
  base64Data: string;
}

export interface ImportedStoryBundle {
  pages: Partial<StoryPageDraft>[];
  mediaFiles: ParsedZipMediaEntry[];
  warnings: string[];
}

export function sanitizePlainTextClient(raw: unknown, maxLen = 4000): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>?/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function validateStoryJsonInput(rawText: string): {
  pages: Partial<StoryPageDraft>[];
  warnings: string[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Malformed JSON story file. Expected valid UTF-8 JSON.');
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).pages)
      ? ((parsed as Record<string, unknown>).pages as unknown[])
      : null;

  if (!rawList || rawList.length === 0 || rawList.length > 200) {
    throw new Error('JSON must contain a non-empty pages array (1–200 items).');
  }

  const seenPages = new Set<number>();
  const warnings: string[] = [];
  const pages: Partial<StoryPageDraft>[] = rawList.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Invalid object entry at page index ${idx}.`);
    }
    const row = item as Record<string, unknown>;
    const pageNumber = Number(row.pageNumber ?? idx + 1);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 200) {
      throw new Error(`Invalid pageNumber "${String(row.pageNumber)}" at index ${idx}.`);
    }
    if (seenPages.has(pageNumber)) {
      warnings.push(`Duplicate pageNumber ${pageNumber} auto-normalized by order.`);
    }
    seenPages.add(pageNumber);

    const hindiTitle = sanitizePlainTextClient(row.hindiTitle, 160);
    if (!hindiTitle) {
      throw new Error(`Page ${pageNumber} is missing hindiTitle.`);
    }

    const rawAsset =
      typeof row.assetFileName === 'string' && row.assetFileName.trim()
        ? row.assetFileName.trim().toLowerCase()
        : typeof row.image === 'string' && /^art\/(\d{2})\.webp$/i.test(row.image.trim())
          ? `page-${row.image.trim().match(/^art\/(\d{2})\.webp$/i)![1]}.webp`
          : undefined;
    const assetFileName = rawAsset;
    if (assetFileName && !/^[a-z0-9][a-z0-9._-]{1,80}\.(webp|png|jpg|jpeg|pdf)$/i.test(assetFileName)) {
      throw new Error(`Unsafe asset filename "${assetFileName}" on page ${pageNumber}.`);
    }

    const blocks = Array.isArray(row.blocks)
      ? row.blocks
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
          .map((b) => {
            const text = sanitizePlainTextClient(b.text, 2000);
            const speaker = sanitizePlainTextClient(b.speaker, 80);
            return speaker ? { text, speaker } : { text };
          })
          .filter((b) => b.text.length > 0)
      : undefined;

    return {
      pageNumber,
      tier:
        row.tier === 'preview' || row.access === 'preview'
          ? 'preview'
          : row.tier === 'protected' || row.access === 'protected'
            ? 'protected'
            : undefined,
      chapterTitle: sanitizePlainTextClient(row.chapterTitle || row.chapter, 120),
      sectionLabel: sanitizePlainTextClient(row.chapter, 80) || null,
      hindiTitle,
      englishSubtitle: sanitizePlainTextClient(row.englishSubtitle, 160) || null,
      blocks,
      hindiText: sanitizePlainTextClient(row.hindiText, 4000),
      englishText: sanitizePlainTextClient(row.englishText, 4000) || null,
      characterName: sanitizePlainTextClient(row.characterName, 80) || null,
      characterDialogue: sanitizePlainTextClient(row.characterDialogue, 1000) || null,
      imagePath: typeof row.imagePath === 'string' ? row.imagePath.trim() : null,
      assetFileName: assetFileName ?? null,
      altText: sanitizePlainTextClient(row.altText ?? row.alt, 240) || hindiTitle,
    };
  });

  pages.sort((a, b) => (a.pageNumber ?? 0) - (b.pageNumber ?? 0));
  return { pages, warnings };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser DecompressionStream API unavailable for compressed ZIP entries.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Pure client-side validated ZIP extractor using ZIP local file headers & DecompressionStream.
 * Rejects path traversal, executables, zip bombs, and disallowed extensions without executing code.
 */
export async function parseValidatedStoryZip(file: File): Promise<ImportedStoryBundle> {
  if (file.size > MAX_ARCHIVE_BYTES) {
    throw new Error('ZIP archive exceeds 35 MB safety limit.');
  }
  const buf = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const decoder = new TextDecoder('utf-8');

  let offset = 0;
  let count = 0;
  let totalUncompressed = 0;
  let storyJsonText: string | null = null;
  const mediaFiles: ParsedZipMediaEntry[] = [];
  const warnings: string[] = [];

  while (offset + 30 <= buf.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    count += 1;
    if (count > MAX_ENTRIES) {
      throw new Error(`Archive exceeds maximum ${MAX_ENTRIES} entries.`);
    }

    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const uncompressedSize = view.getUint32(offset + 22, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);

    if ((flags & 0x08) !== 0 && compressedSize === 0) {
      throw new Error('Data-descriptor streamed ZIPs without sizes are rejected for size safety.');
    }

    const nameStart = offset + 30;
    const rawName = decoder.decode(buf.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buf.length) {
      throw new Error(`Truncated ZIP entry "${rawName}".`);
    }

    offset = dataEnd;

    if (rawName.endsWith('/') || rawName.startsWith('__MACOSX/')) {
      continue;
    }
    if (rawName.includes('..') || rawName.startsWith('/') || rawName.includes('\\')) {
      throw new Error(`Rejected unsafe archive path "${rawName}".`);
    }

    const baseName = rawName.split('/').pop() || '';
    if (!SAFE_FILENAME_RE.test(baseName)) {
      warnings.push(`Skipped unsupported entry "${rawName}".`);
      continue;
    }
    if (uncompressedSize > MAX_ENTRY_BYTES) {
      throw new Error(`Entry "${baseName}" exceeds 8 MB limit.`);
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_ARCHIVE_BYTES) {
      throw new Error('Extracted archive exceeds 35 MB safety cap.');
    }

    const rawSlice = buf.subarray(dataStart, dataEnd);
    let contentBytes: Uint8Array;
    if (method === 0) {
      contentBytes = rawSlice;
    } else if (method === 8) {
      contentBytes = await inflateRawBytes(rawSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} on "${baseName}".`);
    }

    const ext = baseName.slice(baseName.lastIndexOf('.')).toLowerCase();
    if (ext === '.json') {
      if (baseName.toLowerCase() === 'pages.json' || !storyJsonText) {
        if (baseName.toLowerCase() !== 'book.json') {
          storyJsonText = decoder.decode(contentBytes);
        }
      }
    } else if (ALLOWED_IMAGE_EXT.has(ext)) {
      const normalizedImgName = /^\d{2}\.webp$/i.test(baseName)
        ? `page-${baseName.toLowerCase()}`
        : baseName.toLowerCase();
      mediaFiles.push({
        fileName: normalizedImgName,
        ext,
        sizeBytes: contentBytes.byteLength,
        base64Data: uint8ToBase64(contentBytes),
      });
    }
  }

  if (!storyJsonText && mediaFiles.length === 0) {
    throw new Error('ZIP contained no valid story JSON or supported image/PDF assets.');
  }

  const parsedJson = storyJsonText
    ? validateStoryJsonInput(storyJsonText)
    : { pages: [], warnings: ['No story .json inside archive; only media files staged.'] };

  return {
    pages: parsedJson.pages,
    mediaFiles,
    warnings: [...warnings, ...parsedJson.warnings],
  };
}
