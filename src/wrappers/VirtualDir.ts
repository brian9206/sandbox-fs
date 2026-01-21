import * as fs from 'fs';
import { VirtualDirent } from './VirtualDirent';
import type { PathMapper } from '../PathMapper';

/**
 * Virtual Dir that wraps a real fs.Dir and returns VirtualDirent instances
 */
export class VirtualDir implements AsyncIterable<VirtualDirent> {
  private realDir: fs.Dir;
  private _virtualPath: string;
  private pathMapper: PathMapper;

  constructor(realDir: fs.Dir, virtualPath: string, pathMapper: PathMapper) {
    this.realDir = realDir;
    this._virtualPath = virtualPath;
    this.pathMapper = pathMapper;
  }

  get path(): string {
    return this._virtualPath;
  }

  /**
   * Read the next directory entry
   */
  async read(): Promise<VirtualDirent | null> {
    const realDirent = await this.realDir.read();
    if (realDirent === null) {
      return null;
    }

    // Construct virtual path for this entry
    const virtualEntryPath = this._virtualPath === '/' 
      ? `/${realDirent.name}` 
      : `${this._virtualPath}/${realDirent.name}`;

    return new VirtualDirent(realDirent, virtualEntryPath, realDirent.name);
  }

  /**
   * Synchronously read the next directory entry
   */
  readSync(): VirtualDirent | null {
    const realDirent = this.realDir.readSync();
    if (realDirent === null) {
      return null;
    }

    const virtualEntryPath = this._virtualPath === '/' 
      ? `/${realDirent.name}` 
      : `${this._virtualPath}/${realDirent.name}`;

    return new VirtualDirent(realDirent, virtualEntryPath, realDirent.name);
  }

  /**
   * Close the directory
   */
  async close(): Promise<void> {
    await this.realDir.close();
  }

  /**
   * Synchronously close the directory
   */
  closeSync(): void {
    this.realDir.closeSync();
  }

  /**
   * Async iterator support
   */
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
