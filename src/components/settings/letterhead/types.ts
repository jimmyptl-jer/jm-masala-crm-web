/**
 * Shapes of the Settings › Letterhead API (GET /settings/letterhead-source, GET …/folder, PUT …). Kept here until they move to
 * lib/types.ts; the names match what the API sends.
 */

/** One Google Drive file as the API describes it. `usable` = a JPEG or PNG picture (a PDF cannot be drawn behind a document). */
export interface LetterheadDriveFile {
  id: string;
  name: string;
  mime_type: string;
  modified_time: string | null;
  size: number | null;
  web_view_link: string;
  usable: boolean;
}

/** One variant (colour or black and white). `in_use` is what documents use right now. */
export interface LetterheadVariantInfo {
  file_id: string | null;
  file: LetterheadDriveFile | null;
  /** null when no file is chosen. */
  reachable: boolean | null;
  problem: string | null;
  in_use: 'drive' | 'built-in' | 'colour-in-grey';
  in_use_modified_time: string | null;
}

/** GET /settings/letterhead-source */
export interface LetterheadSourceInfo {
  drive_configured: boolean;
  colour: LetterheadVariantInfo;
  bw: LetterheadVariantInfo;
  folder: { id: string; name: string | null; web_view_link: string; reachable: boolean; problem: string | null } | null;
  updated_at: string | null;
  updated_by_name: string | null;
}

/** GET /settings/letterhead-source/folder */
export interface LetterheadFolderList { folder_id: string | null; data: LetterheadDriveFile[]; problem: string | null }

/** PUT /settings/letterhead-source body: Drive ids or links; '' clears. */
export interface LetterheadSourceInput { colour_file_id: string; bw_file_id: string; folder_id: string }

export type LetterheadVariant = 'colour' | 'bw';
