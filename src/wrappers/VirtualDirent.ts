import * as fs from 'fs';

/**
 * Virtual Dirent that wraps a real fs.Dirent and exposes virtual paths
 */
export class VirtualDirent implements fs.Dirent {
  private realDirent: fs.Dirent;
  private _virtualPath: string;
  private _name: string;

  constructor(realDirent: fs.Dirent, virtualPath: string, name?: string) {
    this.realDirent = realDirent;
    this._virtualPath = virtualPath;
    this._name = name || realDirent.name;
  }

  get name(): string {
    return this._name;
  }

  get path(): string {
    return this._virtualPath;
  }

  get parentPath(): string {
    // Return the parent directory path
    const parts = this._virtualPath.split('/').filter(Boolean);
    if (parts.length === 0) return '/';
    parts.pop();
    return '/' + parts.join('/');
  }

  isFile(): boolean {
    return this.realDirent.isFile();
  }

  isDirectory(): boolean {
    return this.realDirent.isDirectory();
  }

  isBlockDevice(): boolean {
    return this.realDirent.isBlockDevice();
  }

  isCharacterDevice(): boolean {
    return this.realDirent.isCharacterDevice();
  }

  isSymbolicLink(): boolean {
    return this.realDirent.isSymbolicLink();
  }

  isFIFO(): boolean {
    return this.realDirent.isFIFO();
  }

  isSocket(): boolean {
    return this.realDirent.isSocket();
  }
}
