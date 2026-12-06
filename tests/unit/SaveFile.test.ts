import { describe, expect, it, vi } from 'vitest';
import {
  downloadSave,
  importFromFile,
  pickSaveFile,
  type DocumentLike,
} from '../../src/services/SaveFile';
import { defaultSave, SaveService, type StorageLike } from '../../src/services/SaveService';

class MemStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

/** Minimal element stub: records clicks and dispatches listeners on demand. */
class FakeElement {
  href = '';
  download = '';
  type = '';
  accept = '';
  style: Record<string, string> = {};
  files: File[] | null = null;
  clicked = 0;
  removed = false;
  private listeners = new Map<string, () => void>();
  onClick: (() => void) | null = null;
  click() {
    this.clicked++;
    this.onClick?.();
  }
  remove() {
    this.removed = true;
  }
  addEventListener(type: string, fn: () => void) {
    this.listeners.set(type, fn);
  }
  fire(type: string) {
    this.listeners.get(type)?.();
  }
}

const fakeDoc = () => {
  const created: FakeElement[] = [];
  const appended: FakeElement[] = [];
  const doc = {
    createElement: () => {
      const el = new FakeElement();
      created.push(el);
      return el;
    },
    body: { appendChild: (el: FakeElement) => appended.push(el) },
  } as unknown as DocumentLike;
  return { doc, created, appended };
};

const profile = () => ({ ...defaultSave('uk'), stardust: 140, tutorialSeen: ['drag'] });
const file = (text: string) => new File([text], 'block-puzzles-save.json');

describe('SaveFile — export (S-14)', () => {
  it('downloads the profile as block-puzzles-save.json and frees the URL', async () => {
    const save = new SaveService(new MemStorage());
    save.data = profile();
    const { doc, created, appended } = fakeDoc();
    let blob: Blob | null = null;
    const urlApi = {
      createObjectURL: vi.fn((b: Blob) => {
        blob = b;
        return 'blob:1';
      }),
      revokeObjectURL: vi.fn(),
    };
    downloadSave(save, doc, urlApi);
    const a = created[0]!;
    expect(a.download).toBe('block-puzzles-save.json');
    expect(a.href).toBe('blob:1');
    expect(a.clicked).toBe(1);
    expect(appended).toEqual([a]);
    expect(a.removed).toBe(true);
    expect(urlApi.revokeObjectURL).toHaveBeenCalledWith('blob:1');
    expect(blob!.type).toBe('application/json');
    expect(JSON.parse(await blob!.text())).toEqual(profile());
  });
});

describe('SaveFile — file picker', () => {
  it('resolves with the chosen .json file', async () => {
    const { doc, created } = fakeDoc();
    const chosen = file('{}');
    const p = pickSaveFile(doc);
    const input = created[0]!;
    expect(input.type).toBe('file');
    expect(input.accept).toBe('.json,application/json');
    expect(input.clicked).toBe(1);
    input.files = [chosen];
    input.fire('change');
    await expect(p).resolves.toBe(chosen);
  });

  it('resolves with null when nothing was chosen or the picker is cancelled', async () => {
    const a = fakeDoc();
    const p1 = pickSaveFile(a.doc);
    a.created[0]!.fire('change');
    await expect(p1).resolves.toBeNull();
    const b = fakeDoc();
    const p2 = pickSaveFile(b.doc);
    b.created[0]!.fire('cancel');
    await expect(p2).resolves.toBeNull();
  });
});

describe('SaveFile — import (S-14, S-16)', () => {
  const service = () => {
    const s = new SaveService(new MemStorage());
    s.data = defaultSave('uk');
    return s;
  };

  it('valid file + confirmation → the profile is replaced and saved', async () => {
    const s = service();
    const confirm = vi.fn(() => Promise.resolve(true));
    const r = await importFromFile(s, {
      pick: async () => file(JSON.stringify(profile())),
      confirm,
    });
    expect(r).toEqual({ status: 'imported', data: profile() });
    expect(confirm).toHaveBeenCalledWith(profile());
    expect(s.data).toEqual(profile());
  });

  it('confirms by default', async () => {
    const s = service();
    const r = await importFromFile(s, { pick: async () => file(JSON.stringify(profile())) });
    expect(r.status).toBe('imported');
  });

  it('declined confirmation keeps the profile', async () => {
    const s = service();
    const r = await importFromFile(s, {
      pick: async () => file(JSON.stringify(profile())),
      confirm: () => false,
    });
    expect(r).toEqual({ status: 'declined' });
    expect(s.data).toEqual(defaultSave('uk'));
  });

  it('cancelled picker changes nothing', async () => {
    const s = service();
    expect(await importFromFile(s, { pick: async () => null })).toEqual({ status: 'cancelled' });
    expect(s.data).toEqual(defaultSave('uk'));
  });

  it('broken JSON, invalid schema and unreadable files are reported without asking', async () => {
    const s = service();
    const confirm = vi.fn(() => true);
    const run = (f: File) => importFromFile(s, { pick: async () => f, confirm });
    expect(await run(file('{nope'))).toEqual({ status: 'error', error: 'json' });
    expect(await run(file('{"version":2}'))).toEqual({ status: 'error', error: 'schema' });
    const unreadable = { text: () => Promise.reject(new Error('io')) } as unknown as File;
    expect(await run(unreadable)).toEqual({ status: 'error', error: 'read' });
    expect(confirm).not.toHaveBeenCalled();
    expect(s.data).toEqual(defaultSave('uk'));
  });

  it('uses the browser picker when no source is given', async () => {
    const created: FakeElement[] = [];
    const g = globalThis as unknown as { document?: unknown };
    const prev = g.document;
    g.document = {
      createElement: () => {
        const el = new FakeElement();
        el.onClick = () => el.fire('cancel');
        created.push(el);
        return el;
      },
    };
    try {
      expect(await importFromFile(service())).toEqual({ status: 'cancelled' });
      expect(created).toHaveLength(1);
    } finally {
      g.document = prev;
    }
  });
});
