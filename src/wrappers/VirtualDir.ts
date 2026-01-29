import * as fs from 'fs';
import { VirtualDirent } from './VirtualDirent';
import type { PathMapper } from '../PathMapper';

/**
 * Virtual Dir that merges real directory entries with synthetic mount entries
 */
export class VirtualDir implements AsyncIterable<VirtualDirent> {
  private _virtualPath: string;
  private pathMapper: PathMapper;
  private entries: VirtualDirent[] = [];
  private index = 0;

  /**
   * Construct with arrays of real dirents and synthetic child names
   * realDirents: array of fs.Dirent (already filtered of symlinks)
   * syntheticNames: array of strings representing mount-only entries
   */
  constructor(realDirents: fs.Dirent[] | null, virtualPath: string, pathMapper: PathMapper, syntheticNames: string[] = []) {
    this._virtualPath = virtualPath;
    this.pathMapper = pathMapper;

    const realMap = new Map<string, fs.Dirent>();
    if (realDirents) {
      for (const r of realDirents) {
        realMap.set(r.name, r);
      }
    }

    const merged = Array.from(new Set([...(realDirents ? realDirents.map(r => r.name) : []), ...syntheticNames])).sort();

    for (const name of merged) {
      const virtualEntryPath = this._virtualPath === '/' ? `/${name}` : `${this._virtualPath}/${name}`;
      const real = realMap.get(name);
      if (real) {
        this.entries.push(new VirtualDirent(real, virtualEntryPath, name));
      } else {
        this.entries.push(VirtualDirent.createSynthetic(name, virtualEntryPath));
      }
    }
  }

  get path(): string {
    return this._virtualPath;
  }

  async read(): Promise<VirtualDirent | null> {
    if (this.index >= this.entries.length) return null;
    const val = this.entries[this.index++];
    return val;
  }

  readSync(): VirtualDirent | null {
    if (this.index >= this.entries.length) return null;
    const val = this.entries[this.index++];
    return val;
  }

  async close(): Promise<void> {
    // no-op since we don't hold a real Dir handle here
    return;
  }

  closeSync(): void {
    // no-op
    return;
  }

  [Symbol.asyncIterator](): AsyncIterator<VirtualDirent> {
    return {
      next: async (): Promise<IteratorResult<VirtualDirent>> => {
        const dirent = await this.read();
        if (dirent === null) {
          return { done: true, value: undefined };
        }
        return { done: false, value: dirent };
      },
    };
  }
}
