// Browser glue for the S-14 "Export" / "Import" buttons (GDD §14.5). The parsing and
// validation live in SaveService; this file only moves text between files and the service.
import {
  parseImport,
  SAVE_FILE_NAME,
  type ParseError,
  type SaveData,
  type SaveService,
} from './SaveService';

/** The parts of `document` these helpers use (a stub can be passed in tests). */
export type DocumentLike = Pick<Document, 'createElement' | 'body'>;

export interface UrlApi {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

/** «Експортувати»: downloads the profile as block-puzzles-save.json. */
export function downloadSave(
  save: SaveService,
  doc: DocumentLike = document,
  urlApi: UrlApi = URL,
): void {
  const blob = new Blob([save.exportJson()], { type: 'application/json' });
  const url = urlApi.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = SAVE_FILE_NAME;
  a.style.display = 'none';
  doc.body.appendChild(a);
  a.click();
  a.remove();
  urlApi.revokeObjectURL(url);
}

/**
 * Opens the browser's file picker for a .json file. Resolves with the file, or null when
 * the picker is closed without a choice.
 */
export function pickSaveFile(doc: DocumentLike = document): Promise<File | null> {
  return new Promise((resolve) => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

export type FileImportResult =
  | { status: 'imported'; data: SaveData }
  | { status: 'cancelled' }
  | { status: 'declined' }
  | { status: 'error'; error: ParseError | 'read' };

export interface ImportOptions {
  /** Asks the player to confirm the replacement (S-16); resolve false to keep the profile. */
  confirm?: (data: SaveData) => boolean | Promise<boolean>;
  /** File source; defaults to the browser picker. */
  pick?: () => Promise<File | null>;
}

/**
 * «Імпортувати»: pick a file → validate → confirm → replace the profile and save.
 * Any failure or a declined confirmation leaves the current profile unchanged.
 */
export async function importFromFile(
  save: SaveService,
  { confirm = () => true, pick = () => pickSaveFile() }: ImportOptions = {},
): Promise<FileImportResult> {
  const file = await pick();
  if (!file) return { status: 'cancelled' };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { status: 'error', error: 'read' };
  }
  const parsed = parseImport(text, save.data.settings.lang);
  if (!parsed.ok) return { status: 'error', error: parsed.error };
  if (!(await confirm(parsed.data))) return { status: 'declined' };
  const result = save.importJson(text);
  /* v8 ignore next */
  if (!result.ok) return { status: 'error', error: result.error };
  return { status: 'imported', data: save.data };
}
