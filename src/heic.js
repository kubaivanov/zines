// HEIC/HEIF photos from iPhones cannot be decoded by most browsers, so they
// are converted to JPEG once, at ingestion. The conversion runs locally in the
// browser; the photo never leaves the device. The decoder loads on demand as a
// separate chunk, only when a HEIC file actually appears.
const HEIC_TYPES = new Set(['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence']);
const HEIC_NAME = /\.hei[cf]$/i;

export function isHeic(file) {
  return HEIC_TYPES.has(file.type) || HEIC_NAME.test(file.name ?? '');
}

export async function prepareImageFile(file) {
  if (!isHeic(file)) return file;
  let converted;
  try {
    const { default: heic2any } = await import('heic2any');
    converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
  } catch {
    throw new Error('HEIC fotku se nepodařilo převést. Vyexportuj ji jako JPG a zkus to znovu.');
  }
  const blob = Array.isArray(converted) ? converted[0] : converted;
  const name = (file.name ?? 'fotka').replace(HEIC_NAME, '') + '.jpg';
  return new File([blob], name, { type: 'image/jpeg' });
}
