import * as path from 'path';
import * as fs from 'fs';

/**
 * Handles conversion between virtual Unix-style paths and real platform-native paths
 */
export class PathMapper {
  private readonly normalizedRoot: string;

  constructor(rootPath: string) {
    // Normalize and resolve the root path to absolute platform-native format
    this.normalizedRoot = path.resolve(rootPath);

    // Validate that the root path exists
    if (!fs.existsSync(this.normalizedRoot)) {
      throw new Error(`VFS root path does not exist: ${rootPath}`);
    }

    // Validate that it's a directory
    const stats = fs.statSync(this.normalizedRoot);
    if (!stats.isDirectory()) {
      throw new Error(`VFS root path is not a directory: ${rootPath}`);
    }
  }

  /**
   * Get the normalized root path
   */
  getRoot(): string {
    return this.normalizedRoot;
  }

  /**
   * Convert a virtual path (Unix-style with forward slashes) to a real platform-native path
   * @param virtualPath - Virtual path starting with /
   * @returns Real absolute path
   * @throws Error if path traversal is detected
   */
  toRealPath(virtualPath: string): string {
    // Validate virtual path format
    if (!virtualPath.startsWith('/')) {
      throw new Error(`Virtual path must start with /: ${virtualPath}`);
    }

    // Remove leading slash and normalize
    const relativePath = virtualPath.slice(1);

    // Join with root to get real path
    const realPath = path.join(this.normalizedRoot, relativePath);

    // Resolve to get absolute path (handles .. and .)
    const resolvedPath = path.resolve(realPath);

    // Security check: ensure resolved path is within root
    // Use path.relative to check if we've escaped the root
    const rel = path.relative(this.normalizedRoot, resolvedPath);
    
    // If relative path starts with .. or is an absolute path, we've escaped
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Path traversal detected: ${virtualPath}`);
    }

    return resolvedPath;
  }

  /**
   * Convert a real platform-native path to a virtual Unix-style path
   * @param realPath - Real absolute path
   * @returns Virtual path starting with /
   * @throws Error if real path is not within VFS root
   */
  toVirtualPath(realPath: string): string {
    // Normalize the real path
    const normalized = path.resolve(realPath);

    // Get relative path from root
    const rel = path.relative(this.normalizedRoot, normalized);

    // Check if path is outside root
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Real path is outside VFS root: ${realPath}`);
    }

    // Convert platform separators to forward slashes
    const virtualPath = '/' + rel.split(path.sep).join('/');

    return virtualPath;
  }

  /**
   * Check if a real path is within the VFS root
   */
  isWithinRoot(realPath: string): boolean {
    try {
      const normalized = path.resolve(realPath);
      const rel = path.relative(this.normalizedRoot, normalized);
      return !rel.startsWith('..') && !path.isAbsolute(rel);
    } catch {
      return false;
    }
  }
}
