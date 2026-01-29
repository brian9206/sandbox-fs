import * as path from 'path';
import * as fs from 'fs';

/**
 * Handles conversion between virtual Unix-style paths and real platform-native paths
 */

export interface MountSpec {
  virtual: string; // e.g. '/app'
  real: string; // absolute or relative platform path
}

export interface MountInfo {
  virtual: string;
  real: string;
  realResolved: string;
}

interface MountEntry {
  virtual: string; // normalized: leading '/', no trailing (except root '/')
  real: string; // original provided path
  realResolved: string; // absolute resolved real path
}

export class PathMapper {
  private readonly normalizedRoot: string;
  // Mounts sorted by virtual path length (descending) for longest-prefix lookup
  private mounts: MountEntry[] = [];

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

  /** Normalize virtual paths: ensure leading '/', no trailing slash (except root) */
  private normalizeVirtual(virtual: string): string {
    if (!virtual.startsWith('/')) {
      virtual = '/' + virtual;
    }
    // Remove trailing slash unless it's root
    if (virtual.length > 1 && virtual.endsWith('/')) {
      virtual = virtual.slice(0, -1);
    }
    return virtual;
  }

  /** Insert mount entry keeping mounts sorted by virtual path length desc */
  private insertMount(entry: MountEntry) {
    this.mounts.push(entry);
    this.mounts.sort((a, b) => b.virtual.length - a.virtual.length);
  }

  /**
   * Mount APIs
   */
  mountSync(spec: MountSpec): void {
    const virtual = this.normalizeVirtual(spec.virtual);
    // Resolve to canonical real path (resolve symlinks) for robust reverse mapping
    const realResolved = fs.realpathSync(spec.real);

    // Validate real exists
    if (!fs.existsSync(realResolved)) {
      throw new Error(`Mount real path does not exist: ${spec.real}`);
    }

    // Validate real is a directory
    const st = fs.lstatSync(spec.real);
    if (!st.isDirectory()) {
      throw new Error(`Mount target must be a directory: ${spec.real}`);
    }

    // Reject symlink targets explicitly
    if (st.isSymbolicLink()) {
      throw new Error(`Mount target must not be a symlink: ${spec.real}`);
    }

    // Prevent mounting virtual as empty string or '.'
    if (!virtual || virtual === '.') {
      throw new Error(`Invalid virtual mount path: ${spec.virtual}`);
    }

    // Replace any existing mount with same virtual path
    this.mounts = this.mounts.filter(m => m.virtual !== virtual);

    this.insertMount({ virtual, real: spec.real, realResolved });
  }

  async mount(spec: MountSpec): Promise<void> {
    // Async wrapper for convenience
    this.mountSync(spec);
  }

  unmount(virtual: string): void {
    const v = this.normalizeVirtual(virtual);
    this.mounts = this.mounts.filter(m => m.virtual !== v);
  }

  listMounts(): MountInfo[] {
    return this.mounts.map(m => ({ virtual: m.virtual, real: m.real, realResolved: m.realResolved }));
  }

  /**
   * Return immediate mount children names under a parent virtual path
   */
  listMountChildren(parentVirtual: string): string[] {
    const parent = this.normalizeVirtual(parentVirtual);
    const children = new Set<string>();

    for (const m of this.mounts) {
      if (m.virtual === parent) {
        // Mount at same path does not contribute a child name under parent
        continue;
      }

      if (m.virtual === '/') {
        if (parent === '/') continue; // root mount is not a child
      }

      if (!m.virtual.startsWith(parent === '/' ? '/' : parent + '/')) {
        continue;
      }

      // compute suffix after parent
      const suffix = parent === '/' ? m.virtual.slice(1) : m.virtual.slice(parent.length + 1);
      if (!suffix) continue;
      const first = suffix.split('/')[0];
      if (first) children.add(first);
    }

    return Array.from(children).sort();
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

    // Find longest-prefix mount that matches
    for (const mount of this.mounts) {
      const mv = mount.virtual;
      if (mv === '/') {
        // root mount matches everything
        // check specially
        // suffix is virtualPath.slice(1)
        const suffix = virtualPath === '/' ? '' : virtualPath.slice(1);
        const candidate = path.resolve(path.join(mount.realResolved, suffix));
        const rel = path.relative(mount.realResolved, candidate);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
          throw new Error(`Path traversal detected in mount ${mv}: ${virtualPath}`);
        }
        return candidate;
      }

      if (virtualPath === mv || virtualPath.startsWith(mv + '/')) {
        const suffix = virtualPath === mv ? '' : virtualPath.slice(mv.length + 1);
        const candidate = path.resolve(path.join(mount.realResolved, suffix));
        const rel = path.relative(mount.realResolved, candidate);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
          throw new Error(`Path traversal detected in mount ${mv}: ${virtualPath}`);
        }
        return candidate;
      }
    }

    // No mount matched — fallback to root behavior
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
    // Normalize/canonicalize the real path (prefer realpath, fall back to resolve)
    let normalized: string;
    try {
      normalized = fs.realpathSync(realPath);
    } catch {
      normalized = path.resolve(realPath);
    }

    // Try mount reverse lookup (longest matching realResolved prefix)
    let best: MountEntry | null = null;
    for (const m of this.mounts) {
      const rel = path.relative(m.realResolved, normalized);
      if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
        if (!best || m.realResolved.length > best.realResolved.length) {
          best = m;
        }
      }
    }

    if (best) {
      const rel = path.relative(best.realResolved, normalized);
      const suffix = rel === '' ? '' : rel.split(path.sep).join('/');
      const virtual = suffix ? `${best.virtual}/${suffix}` : best.virtual;
      return virtual;
    }

    // Fallback to root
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
