/**
 * Shapes of the Settings › Letterhead API (GET /settings/letterhead, PUT and DELETE /settings/letterhead/:variant). Kept here until they
 * move to lib/types.ts; the names match what the API sends.
 */

export type LetterheadVariant = 'colour' | 'bw';

/** One uploaded picture (never the bytes). `sha256` is the first 12 hex characters. */
export interface LetterheadUpload {
  content_type: 'image/jpeg' | 'image/png';
  size: number;
  sha256: string;
  uploaded_at: string;
  uploaded_by_name: string;
}

/** GET /settings/letterhead, also the answer to an upload or a removal. */
export interface LetterheadInfo {
  colour: LetterheadUpload | null;
  bw: LetterheadUpload | null;
  /** What documents use now. */
  in_use: { colour: 'uploaded' | 'built-in'; bw: 'uploaded' | 'colour-in-grey' };
  max_bytes: number;
  types: string[];
}
