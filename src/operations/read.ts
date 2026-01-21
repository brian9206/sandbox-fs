import * as fs from 'fs';
import type { PathMapper } from '../PathMapper';
import type { ResourceTracker } from '../ResourceTracker';
import { filterError } from '../utils/ErrorFilter';
import { VirtualDir } from '../wrappers/VirtualDir';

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
      const realPath = pathMapper.toRealPath(virtualPath);
      
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      return fs.promises.readdir(realPath, options);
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
      
      const stats = await fs.promises.stat(realPath, options);
      
      // Return EACCES for symlinks
      if (stats.isSymbolicLink()) {
        throw createEACCESError('stat', virtualPath);
      }
      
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
      
      // Convert back to virtual path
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
      const realPath = pathMapper.toRealPath(virtualPath);
      
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      const realDir = await fs.promises.opendir(realPath, options);
      return new VirtualDir(realDir, virtualPath, pathMapper);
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
      const stream = new (require('stream').Readable)({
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
