import * as fs from 'fs';
import type { PathMapper } from '../PathMapper';
import type { ResourceTracker } from '../ResourceTracker';
import { filterError } from '../utils/ErrorFilter';
import { VirtualDir } from '../wrappers/VirtualDir';
import { VirtualDirent } from '../wrappers/VirtualDirent';
import { Readable } from 'stream';

/**
 * Create access denied error for write operations
 */
function createEACCESError(syscall: string, path: string): NodeJS.ErrnoException {
  const error = new Error(`${syscall}: operation not permitted, ${syscall} '${path}'`) as NodeJS.ErrnoException;
  error.code = 'EACCES';
  error.errno = -13;
  error.syscall = syscall;
  error.path = path;
  return error;
}

/**
 * Wrap an async operation with error filtering and closed check
 */
async function wrapOperation<T>(
  operation: () => Promise<T>,
  pathMapper: PathMapper,
  resourceTracker: ResourceTracker
): Promise<T> {
  resourceTracker.assertNotClosed();
  try {
    return await operation();
  } catch (error) {
    throw filterError(error as Error, pathMapper);
  }
}

/**
 * Read file operations
 */
export function createReadFileOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<Buffer | string> => {
    return wrapOperation(async () => {
      const realPath = pathMapper.toRealPath(virtualPath);
      
      // Handle AbortSignal if present
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      return fs.promises.readFile(realPath, options);
    }, pathMapper, resourceTracker);
  };
}

export function createReaddirOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<string[] | Buffer[] | fs.Dirent[]> => {
    return wrapOperation(async () => {
      // Gather mount-only children
      const mountChildren = pathMapper.listMountChildren(virtualPath);

      // Try to read real directory entries
      let realDirents: fs.Dirent[] = [];
      let realExists = false;
      try {
        const realPath = pathMapper.toRealPath(virtualPath);
        if (options?.signal) {
          resourceTracker.registerAbortListener(options.signal, () => {});
        }

        try {
          const raw = (await fs.promises.readdir(realPath, { withFileTypes: true } as any)) as unknown as fs.Dirent[];
          // Filter out symlinks
          realDirents = raw.filter((d: fs.Dirent) => !d.isSymbolicLink());
          realExists = true;
        } catch (err: any) {
          if (err && err.code === 'ENOENT') {
            realDirents = [];
          } else {
            throw err;
          }
        }
      } catch (err) {
        // toRealPath may throw for invalid virtual paths; rethrow
        throw err;
      }

      // Prepare name sets and merge (mount overrides underlying)
      const realNames = new Set(realDirents.map(d => d.name));
      const mergedNames = Array.from(new Set([...Array.from(realNames), ...mountChildren])).sort();

      // If callers requested Dirent objects
      if (options && options.withFileTypes) {
        const mountSet = new Set(mountChildren);
        const results: fs.Dirent[] = mergedNames.map(name => {
          // Mounts override underlying entries
          if (mountSet.has(name)) {
            return VirtualDirent.createSynthetic(name, virtualPath === '/' ? `/${name}` : `${virtualPath}/${name}`);
          }
          const real = realDirents.find(r => r.name === name);
          if (real) {
            return new VirtualDirent(real, virtualPath === '/' ? `/${name}` : `${virtualPath}/${name}`, name);
          }
          // Fallback synthetic (shouldn't normally happen)
          return VirtualDirent.createSynthetic(name, virtualPath === '/' ? `/${name}` : `${virtualPath}/${name}`);
        });
        return results;
      }

      // Names (string or Buffer)
      if (options && options.encoding === 'buffer') {
        return mergedNames.map(n => Buffer.from(n));
      }

      return mergedNames;
    }, pathMapper, resourceTracker);
  };
}

export function createStatOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<fs.Stats> => {
    return wrapOperation(async () => {
      const realPath = pathMapper.toRealPath(virtualPath);

      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }

      // Check lstat first so we can reject symlink entries with EACCES
      const lstats = await fs.promises.lstat(realPath, options);
      if (lstats.isSymbolicLink()) {
        throw createEACCESError('stat', virtualPath);
      }

      const stats = await fs.promises.stat(realPath, options);
      return stats;
    }, pathMapper, resourceTracker);
  };
}

export function createLstatOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<fs.Stats> => {
    return wrapOperation(async () => {
      const realPath = pathMapper.toRealPath(virtualPath);
      
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      const stats = await fs.promises.lstat(realPath, options);
      
      // Return EACCES for symlinks
      if (stats.isSymbolicLink()) {
        throw createEACCESError('lstat', virtualPath);
      }
      
      return stats;
    }, pathMapper, resourceTracker);
  };
}

export function createAccessOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, mode?: number): Promise<void> => {
    return wrapOperation(async () => {
      const realPath = pathMapper.toRealPath(virtualPath);
      return fs.promises.access(realPath, mode);
    }, pathMapper, resourceTracker);
  };
}

export function createRealpathOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<string | Buffer> => {
    return wrapOperation(async () => {
      const realPath = pathMapper.toRealPath(virtualPath);

      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }

      const resolvedRealPath = await fs.promises.realpath(realPath, options);

      // Convert back to virtual path (handles mounts)
      const resolvedStr = Buffer.isBuffer(resolvedRealPath) ? resolvedRealPath.toString() : resolvedRealPath;
      const resolvedVirtualPath = pathMapper.toVirtualPath(resolvedStr);

      // Return as buffer if encoding option is 'buffer'
      if (options && typeof options === 'object' && options.encoding === 'buffer') {
        return Buffer.from(resolvedVirtualPath) as any;
      }
      return resolvedVirtualPath as any;
    }, pathMapper, resourceTracker);
  };
}

export function createOpenOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, flags?: string | number, mode?: number): Promise<number> => {
    return wrapOperation(async () => {
      // Check if flags indicate write mode
      const flagsStr = typeof flags === 'number' ? flags.toString() : (flags || 'r');
      const isWriteMode = /w|a|\+/.test(flagsStr.toString());
      
      if (isWriteMode) {
        throw createEACCESError('open', virtualPath);
      }
      
      const realPath = pathMapper.toRealPath(virtualPath);
      const fd = await fs.promises.open(realPath, flags, mode);
      
      // Track the file descriptor
      resourceTracker.trackFD(fd.fd, {
        virtualPath,
        realPath,
        flags: flags || 'r',
        mode,
        isStream: false,
      });
      
      return fd.fd;
    }, pathMapper, resourceTracker);
  };
}

export function createReadOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (
    fd: number,
    buffer: NodeJS.ArrayBufferView,
    offset: number,
    length: number,
    position: number | null
  ): Promise<{ bytesRead: number; buffer: NodeJS.ArrayBufferView }> => {
    return wrapOperation(async () => {
      // Verify FD is tracked
      if (!resourceTracker.isTracked(fd)) {
        const error = new Error('bad file descriptor') as NodeJS.ErrnoException;
        error.code = 'EBADF';
        error.errno = -9;
        error.syscall = 'read';
        throw error;
      }
      
      // Use fs.read with callback wrapped in promise
      return new Promise<{ bytesRead: number; buffer: NodeJS.ArrayBufferView }>((resolve, reject) => {
        fs.read(fd, buffer, offset, length, position, (err, bytesRead) => {
          if (err) reject(err);
          else resolve({ bytesRead, buffer });
        });
      });
    }, pathMapper, resourceTracker);
  };
}

export function createCloseOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (fd: number): Promise<void> => {
    return wrapOperation(async () => {
      // Untrack before closing
      resourceTracker.untrackFD(fd);
      return new Promise<void>((resolve, reject) => {
        fs.close(fd, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }, pathMapper, resourceTracker);
  };
}

export function createFstatOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (fd: number, options?: any): Promise<fs.Stats> => {
    return wrapOperation(async () => {
      if (!resourceTracker.isTracked(fd)) {
        const error = new Error('bad file descriptor') as NodeJS.ErrnoException;
        error.code = 'EBADF';
        error.errno = -9;
        error.syscall = 'fstat';
        throw error;
      }
      
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      // @ts-ignore - fstat exists but types may not match perfectly
      return fs.promises.fstat(fd, options);
    }, pathMapper, resourceTracker);
  };
}

export function createOpendirOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<VirtualDir> => {
    return wrapOperation(async () => {
      const mountChildren = pathMapper.listMountChildren(virtualPath);

      // Try to read real directory entries
      let realDirents: fs.Dirent[] = [];
      try {
        const realPath = pathMapper.toRealPath(virtualPath);
        if (options?.signal) {
          resourceTracker.registerAbortListener(options.signal, () => {});
        }

        try {
          const raw = (await fs.promises.readdir(realPath, { withFileTypes: true } as any)) as unknown as fs.Dirent[];
          realDirents = raw.filter((d: fs.Dirent) => !d.isSymbolicLink());
        } catch (err: any) {
          if (err && err.code === 'ENOENT') {
            realDirents = [];
          } else {
            throw err;
          }
        }
      } catch (err) {
        // toRealPath may throw for invalid virtual paths; rethrow
        throw err;
      }

      // If neither real entries nor mount children, then ENOENT
      if (realDirents.length === 0 && mountChildren.length === 0) {
        const e: NodeJS.ErrnoException = new Error(`no such directory: ${virtualPath}`) as NodeJS.ErrnoException;
        e.code = 'ENOENT';
        e.path = virtualPath;
        throw e;
      }

      return new VirtualDir(realDirents, virtualPath, pathMapper, mountChildren);
    }, pathMapper, resourceTracker);
  };
}

export function createExistsOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string): Promise<boolean> => {
    resourceTracker.assertNotClosed();
    try {
      const realPath = pathMapper.toRealPath(virtualPath);
      await fs.promises.access(realPath);
      return true;
    } catch {
      // If real path missing, an implicit parent or mount-only path may still exist
      const normalized = virtualPath.startsWith('/') ? virtualPath : `/${virtualPath}`;
      const v = normalized.length > 1 && normalized.endsWith('/') ? normalized.slice(0, -1) : normalized;
      if (pathMapper.listMountChildren(v).length > 0) return true;
      if (pathMapper.listMounts().some(m => m.virtual === v)) return true;
      return false;
    }
  };
}

export function createCreateReadStreamOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return (virtualPath: string, options?: any): fs.ReadStream => {
    resourceTracker.assertNotClosed();
    
    let realPath: string;
    try {
      realPath = pathMapper.toRealPath(virtualPath);
    } catch (error) {
      // Create a dummy stream that will emit an error
      const stream = new Readable({
        read() {}
      }) as fs.ReadStream;
      
      process.nextTick(() => {
        stream.destroy(filterError(error as Error, pathMapper));
      });
      
      return stream;
    }
    
    const realStream = fs.createReadStream(realPath, options);
    
    // Track the stream
    resourceTracker.trackStream(realStream);
    
    // Untrack when closed
    realStream.on('close', () => {
      resourceTracker.untrackStream(realStream);
    });
    
    // Create a proxy to override the path property and filter errors
    const streamProxy = new Proxy(realStream, {
      get(target, prop) {
        if (prop === 'path') {
          return virtualPath;
        }
        
        if (prop === 'on' || prop === 'once') {
          return function(event: string, listener: any) {
            if (event === 'error') {
              // Wrap error listener to filter errors
              const wrappedListener = (error: Error) => {
                listener(filterError(error, pathMapper));
              };
              return target[prop as 'on'](event, wrappedListener);
            }
            return target[prop as 'on'](event, listener);
          };
        }
        
        return target[prop as keyof fs.ReadStream];
      }
    });
    
    return streamProxy;
  };
}
