// Reading files the user chose. The browser hands over File objects; we copy their bytes and nothing else. No file content is ever evaluated.
import type { FileEntry } from '../core';
const MAX_BYTES_PER_FILE = 16 * 1024 * 1024; // read cap only; the framework's 4 MiB member limit is enforced by the inspector and reported as a finding

export async function readFiles(files: File[], dropRoot = true): Promise<{ entries: FileEntry[]; unreadable: string[] }> {
  const entries: FileEntry[] = []; const unreadable: string[] = [];
  for (const f of files) {
    const rel = (f as any).webkitRelativePath as string | undefined;
    // a chosen directory reports "<root>/<name>"; keep anything deeper than one level visible so admission refuses it
    const name = rel ? (dropRoot ? rel.split('/').slice(1).join('/') : rel) : f.name;
    if (f.size > MAX_BYTES_PER_FILE) { entries.push({ name, bytes: new Uint8Array(0) }); unreadable.push(name); continue; }
    try { entries.push({ name, bytes: new Uint8Array(await f.arrayBuffer()) }); } catch { unreadable.push(name); }
  }
  return { entries, unreadable };
}
