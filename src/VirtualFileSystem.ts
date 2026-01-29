import { PathMapper, MountSpec, MountInfo } from './PathMapper';
import { ResourceTracker } from './ResourceTracker';
import { createFSModule } from './FSModule';
import { createPathModule } from './PathModule';

/**
 * Options for creating a VirtualFileSystem
 */
export interface VFSOptions {
  /**
   * The real filesystem path to use as the VFS root.
   * Can be a Windows path (C:\data) or Unix path (/opt/data).
   * All virtual paths will be mapped relative to this root.
   */
  root: string;

  /**
   * Optional initial mounts
   */
  mounts?: MountSpec[];
}

/**
 * A read-only virtual file system that maps Unix-style virtual paths
 * to a real directory root.
 * 
 * @example
 * ```typescript
 * const vfs = new VirtualFileSystem({ root: '/opt/data' });
 * const fs = vfs.createNodeFSModule();
 * const path = vfs.createNodePathModule();
 * 
 * // Read a file (real path: /opt/data/file.txt)
 * const content = fs.readFileSync('/file.txt', 'utf8');
 * 
 * // Write operations are denied
 * fs.writeFileSync('/file.txt', 'data'); // throws EACCES
 * 
 * // Clean up when done
 * vfs.close();
 * ```
 */
export class VirtualFileSystem {
  private pathMapper: PathMapper;
  private resourceTracker: ResourceTracker;

  /**
   * Create a new VirtualFileSystem instance
   * 
   * @param options - Configuration options
   * @throws Error if root path doesn't exist or is not a directory
   */
  constructor(options: VFSOptions) {
    this.pathMapper = new PathMapper(options.root);
    this.resourceTracker = new ResourceTracker();

    // Apply initial mounts if provided
    if (options.mounts && Array.isArray(options.mounts)) {
      for (const m of options.mounts) {
        // Use sync mount to surface errors synchronously during construction
        this.pathMapper.mountSync(m);
      }
    }
  }

  /**
   * Convert a virtual path to a real filesystem path
   * 
   * @param virtualPath - Virtual path (Unix-style, starts with /)
   * @returns Real filesystem path (platform-native)
   * @throws Error if path traversal is detected
   * 
   * @example
   * ```typescript
   * const vfs = new VirtualFileSystem({ root: 'C:\\data' });
   * vfs.toRealPath('/foo/bar.txt'); // Returns: C:\data\foo\bar.txt
   * ```
   */
  toRealPath(virtualPath: string): string {
    return this.pathMapper.toRealPath(virtualPath);
  }

  /**
   * Convert a real filesystem path to a virtual path
   * 
   * @param realPath - Real filesystem path (platform-native)
   * @returns Virtual path (Unix-style, starts with /)
   * @throws Error if real path is outside VFS root
   * 
   * @example
   * ```typescript
   * const vfs = new VirtualFileSystem({ root: 'C:\\data' });
   * vfs.toVirtualPath('C:\\data\\foo\\bar.txt'); // Returns: /foo/bar.txt
   * ```
   */
  toVirtualPath(realPath: string): string {
    return this.pathMapper.toVirtualPath(realPath);
  }

  /**
   * Create a Node.js fs-compatible module
   * 
   * Returns an object that matches the Node.js fs module API.
   * All read operations work normally, write operations return EACCES,
   * and symlink operations return EACCES. Error messages have real paths
   * filtered out and replaced with virtual paths.
   * 
   * @returns An fs-compatible object with both callback and promise APIs
   * 
   * @example
   * ```typescript
   * const vfs = new VirtualFileSystem({ root: '/opt/data' });
   * const fs = vfs.createNodeFSModule();
   * 
   * // Callback API
   * fs.readFile('/file.txt', 'utf8', (err, data) => {
   *   if (err) throw err;
   *   console.log(data);
   * });
   * 
   * // Promise API
   * const data = await fs.promises.readFile('/file.txt', 'utf8');
   * 
   * // Sync API
   * const data = fs.readFileSync('/file.txt', 'utf8');
   * ```
   */
  createNodeFSModule(): any {
    return createFSModule(this.pathMapper, this.resourceTracker);
  }

  /**
   * Create a Node.js path-compatible module
   * 
   * Returns an object that matches the Node.js path module API.
   * All operations use Unix-style paths with forward slashes.
   * The virtual current working directory is always '/'.
   * 
   * @returns A path-compatible object
   * 
   * @example
   * ```typescript
   * const vfs = new VirtualFileSystem({ root: '/opt/data' });
   * const path = vfs.createNodePathModule();
   * 
   * path.resolve('.');           // Returns: /
   * path.resolve('foo/bar.txt'); // Returns: /foo/bar.txt
   * path.join('/foo', 'bar');    // Returns: /foo/bar
   * path.sep;                     // Returns: /
   * ```
   */
  createNodePathModule(): any {
    return createPathModule();
  }

  /**
   * Mount management
   */
  async mount(real: string, virtual: string): Promise<void> {
    return this.pathMapper.mount({ real, virtual });
  }

  mountSync(real: string, virtual: string): void {
    return this.pathMapper.mountSync({ real, virtual });
  }

  unmount(virtual: string): void {
    return this.pathMapper.unmount(virtual);
  }

  listMounts(): MountInfo[] {
    return this.pathMapper.listMounts();
  }

  /**
   * Close the VFS and release all resources
   * 
   * Closes all tracked file descriptors, destroys all streams,
   * and marks the VFS as closed. After calling close(), all
   * subsequent fs operations will throw EBADF errors.
   * 
   * @example
   * ```typescript
   * const vfs = new VirtualFileSystem({ root: '/opt/data' });
   * const fs = vfs.createNodeFSModule();
   * 
   * const fd = fs.openSync('/file.txt', 'r');
   * 
   * vfs.close(); // Closes fd and all other resources
   * 
   * fs.readFileSync('/file.txt'); // Throws EBADF
   * ```
   */
  close(): void {
    this.resourceTracker.dispose();
  }

  /**
   * Check if the VFS has been closed
   */
  get closed(): boolean {
    return this.resourceTracker.closed;
  }
}
