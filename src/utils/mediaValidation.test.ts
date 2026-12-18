import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndSortMediaItems,
  formatMediaFileSize,
  isSafeMediaPlaybackUrl,
  isValidMediaStorageKey,
  validateDeviceMediaFile,
  verifyMediaMagicBytes,
} from './mediaValidation';

test('validateDeviceMediaFile accepts valid JPG, PNG, WebP, GIF images and MP4, MOV, WebM videos', () => {
  const jpg = validateDeviceMediaFile({ name: 'poster.jpg', type: 'image/jpeg', size: 2_000_000 });
  assert.equal(jpg.ok, true);
  assert.equal(jpg.kind, 'image');
  assert.equal(jpg.mimeType, 'image/jpeg');

  const png = validateDeviceMediaFile({ name: 'logo.png', type: 'image/png', size: 500_000 });
  assert.equal(png.ok, true);
  assert.equal(png.kind, 'image');

  const movWithEmptyMime = validateDeviceMediaFile({
    name: 'ugc-cut.MOV',
    type: '',
    size: 18_000_000,
  });
  assert.equal(movWithEmptyMime.ok, true);
  assert.equal(movWithEmptyMime.kind, 'video');
  assert.equal(movWithEmptyMime.mimeType, 'video/quicktime');

  const mp4 = validateDeviceMediaFile({
    name: 'showreel.mp4',
    type: 'video/mp4',
    size: 40_000_000,
  });
  assert.equal(mp4.ok, true);
  assert.equal(mp4.kind, 'video');

  const webm = validateDeviceMediaFile({
    name: 'loop.webm',
    type: 'video/webm',
    size: 8_000_000,
  });
  assert.equal(webm.ok, true);
  assert.equal(webm.kind, 'video');
});

test('validateDeviceMediaFile blocks SVG, HTML, executables, oversized files, and mismatched slots', () => {
  const svg = validateDeviceMediaFile({
    name: 'xss.svg',
    type: 'image/svg+xml',
    size: 1200,
  });
  assert.equal(svg.ok, false);

  const exe = validateDeviceMediaFile({
    name: 'payload.exe',
    type: 'application/octet-stream',
    size: 1200,
  });
  assert.equal(exe.ok, false);

  const oversizedImg = validateDeviceMediaFile({
    name: 'huge.png',
    type: 'image/png',
    size: 40 * 1024 * 1024,
  });
  assert.equal(oversizedImg.ok, false);

  const videoInImageSlot = validateDeviceMediaFile(
    { name: 'clip.mp4', type: 'video/mp4', size: 1_000_000 },
    { expectedKind: 'image' },
  );
  assert.equal(videoInImageSlot.ok, false);
});

test('verifyMediaMagicBytes checks authentic binary headers', () => {
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
  assert.equal(verifyMediaMagicBytes(pngBytes, 'image', 'image/png'), true);
  assert.equal(verifyMediaMagicBytes(pngBytes, 'image', 'image/jpeg'), false);

  const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(verifyMediaMagicBytes(jpgBytes, 'image', 'image/jpeg'), true);

  const mp4Bytes = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  assert.equal(verifyMediaMagicBytes(mp4Bytes, 'video', 'video/mp4'), true);

  const fakeHtmlBytes = new TextEncoder().encode('<script>alert(1)</script>');
  assert.equal(verifyMediaMagicBytes(fakeHtmlBytes, 'image', 'image/png'), false);
  assert.equal(verifyMediaMagicBytes(fakeHtmlBytes, 'video', 'video/mp4'), false);
});

test('isValidMediaStorageKey blocks path traversal and enforces clean filenames', () => {
  assert.equal(isValidMediaStorageKey('media_17951699_abc123.mp4'), true);
  assert.equal(isValidMediaStorageKey('../server.ts'), false);
  assert.equal(isValidMediaStorageKey('evil.svg'), false);
  assert.equal(isValidMediaStorageKey('a/b.png'), false);
});

test('isSafeMediaPlaybackUrl rejects script or SVG data URIs and protocol-relative URLs', () => {
  assert.equal(isSafeMediaPlaybackUrl('/api/media/file/clip_123456.mp4'), true);
  assert.equal(isSafeMediaPlaybackUrl('https://cdn.example.com/reel.mp4'), true);
  assert.equal(isSafeMediaPlaybackUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaPlaybackUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeMediaPlaybackUrl('//evil.com/x.mp4'), false);
});

test('formatMediaFileSize and filterAndSortMediaItems work accurately', () => {
  assert.equal(formatMediaFileSize(512), '512 B');
  assert.equal(formatMediaFileSize(2048), '2.0 KB');
  assert.equal(formatMediaFileSize(3 * 1024 * 1024), '3.0 MB');

  const items = [
    {
      id: '1',
      kind: 'image' as const,
      title: 'Aethel Hero Shot',
      originalName: 'aethel.webp',
      url: '/api/media/file/aethel_123456.webp',
      createdAtMs: 100,
      tags: ['brand'],
    },
    {
      id: '2',
      kind: 'video' as const,
      title: 'Skincare Reel Cut',
      originalName: 'reel.mp4',
      url: '/api/media/file/reel_123456.mp4',
      createdAtMs: 200,
      tags: ['ugc'],
    },
  ];
  assert.deepEqual(
    filterAndSortMediaItems(items, 'all').map((i) => i.id),
    ['2', '1'],
  );
  assert.deepEqual(
    filterAndSortMediaItems(items, 'video', 'reel').map((i) => i.id),
    ['2'],
  );
});
