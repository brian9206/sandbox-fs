import * as fs from 'fs';

/**
 * Virtual Dirent that wraps a real fs.Dirent and exposes virtual paths
 * Also supports synthetic (mount-only) dirents
 */
export class VirtualDirent implements fs.Dirent {
  private realDirent: fs.Dirent | null;
  private _virtualPath: string;
  private _name: string;
  private _synthetic: boolean;

  constructor(realDirent: fs.Dirent | null, virtualPath: string, name?: string, synthetic = false) {
    this.realDirent = realDirent;
    this._virtualPath = virtualPath;
    this._name = name || (realDirent ? realDirent.name : '');
    this._synthetic = synthetic;
  }

  static createSynthetic(name: string, virtualPath: string): VirtualDirent {
    return new VirtualDirent(null, virtualPath, name, true);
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
    if (this._synthetic) return false;
    return !!this.realDirent && this.realDirent.isFile();
  }

  isDirectory(): boolean {
    if (this._synthetic) return true; // mounts are directories
    return !!this.realDirent && this.realDirent.isDirectory();
  }

  isBlockDevice(): boolean {
    if (this._synthetic) return false;
    return !!this.realDirent && this.realDirent.isBlockDevice();
  }

  isCharacterDevice(): boolean {
    if (this._synthetic) return false;
    return !!this.realDirent && this.realDirent.isCharacterDevice();
  }

  isSymbolicLink(): boolean {
    if (this._synthetic) return false;
    return !!this.realDirent && this.realDirent.isSymbolicLink();
  }

  isFIFO(): boolean {
    if (this._synthetic) return false;
    return !!this.realDirent && this.realDirent.isFIFO();
  }

  isSocket(): boolean {
    if (this._synthetic) return false;
    return !!this.realDirent && this.realDirent.isSocket();
  }
}
