import * as fs from 'fs';
import * as path from 'path';
import type { PathMapper } from '../PathMapper';
import type { ResourceTracker } from '../ResourceTracker';
import { filterError } from '../utils/ErrorFilter';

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
 * glob - Pattern matching (Node.js 22+)
 */
export function createGlobOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async function* (pattern: string, options?: any): AsyncIterableIterator<string> {
    resourceTracker.assertNotClosed();
    
    try {
      // Check if glob is available (Node.js 22+)
      if (typeof (fs.promises as any).glob !== 'function') {
        throw new Error('glob is not supported in this Node.js version');
      }
      
      // Convert pattern to real path context
      const realRoot = pathMapper.getRoot();
      
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      // Execute glob in real path context
      const realOptions = { ...options, cwd: realRoot };
      const yielded = new Set<string>();

      const rootGlobIterator = (fs.promises as any).glob(pattern, realOptions);
      for await (const realPath of rootGlobIterator) {
        try {
          // Convert real path back to virtual path
          const virtualPath = pathMapper.toVirtualPath(realPath);
          if (!yielded.has(virtualPath)) {
            yielded.add(virtualPath);
            yield virtualPath;
          }
        } catch (error) {
          // Skip paths that can't be converted (outside VFS root)
          continue;
        }
      }

      // Also execute glob for each mount target so mounts outside the root are included
      for (const m of pathMapper.listMounts()) {
        try {
          const mountOptions = { ...options, cwd: m.realResolved };
          const it = (fs.promises as any).glob(pattern, mountOptions);
          for await (const realPath of it) {
            try {
              const absolute = path.isAbsolute(realPath) ? realPath : path.resolve(m.realResolved, realPath);
              const virtualPath = pathMapper.toVirtualPath(absolute);
              if (!yielded.has(virtualPath)) {
                yielded.add(virtualPath);
                yield virtualPath;
              }
            } catch {
              continue;
            }
          }
        } catch {
          // ignore mount glob errors to be permissive
          continue;
        }
      }
    } catch (error) {
      throw filterError(error as Error, pathMapper);
    }
  };
}

/**
 * statfs - File system statistics (Node.js 19+)
 */
export function createStatfsOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<fs.StatsFsBase<any>> => {
    return wrapOperation(async () => {
      // Check if statfs is available (Node.js 19+)
      if (typeof (fs.promises as any).statfs !== 'function') {
        throw new Error('statfs is not supported in this Node.js version');
      }
      
      const realPath = pathMapper.toRealPath(virtualPath);
      
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      return (fs.promises as any).statfs(realPath, options);
    }, pathMapper, resourceTracker);
  };
}

/**
 * cp - Copy files/directories (read source only, write dest is denied)
 */
export function createCpOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (source: string, destination: string, options?: any): Promise<void> => {
    // Always deny - this is a write operation
    throw createEACCESError('cp', destination);
  };
}

/**
 * openAsBlob - Open file as Blob (Node.js 19+)
 */
export function createOpenAsBlobOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (virtualPath: string, options?: any): Promise<Blob> => {
    return wrapOperation(async () => {
      // Check if openAsBlob is available (Node.js 19+)
      if (typeof (fs as any).openAsBlob !== 'function') {
        throw new Error('openAsBlob is not supported in this Node.js version');
      }
      
      const realPath = pathMapper.toRealPath(virtualPath);
      
      if (options?.signal) {
        resourceTracker.registerAbortListener(options.signal, () => {});
      }
      
      return (fs as any).openAsBlob(realPath, options);
    }, pathMapper, resourceTracker);
  };
}

/**
 * readv - Vector read (Node.js 13+)
 */
export function createReadvOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return async (fd: number, buffers: NodeJS.ArrayBufferView[], position?: number): Promise<number> => {
    return wrapOperation(async () => {
      if (!resourceTracker.isTracked(fd)) {
        const error = new Error('bad file descriptor') as NodeJS.ErrnoException;
        error.code = 'EBADF';
        error.errno = -9;
        error.syscall = 'readv';
        throw error;
      }
      
      // Check if readv is available
      if (typeof (fs.promises as any).readv !== 'function') {
        throw new Error('readv is not supported in this Node.js version');
      }
      
      return (fs.promises as any).readv(fd, buffers, position);
    }, pathMapper, resourceTracker);
  };
}

/**
 * watch - Watch for file changes
 */
export function createWatchOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return (virtualPath: string, options?: any): fs.FSWatcher => {
    resourceTracker.assertNotClosed();
    
    try {
      const realPath = pathMapper.toRealPath(virtualPath);
      const watcher = fs.watch(realPath, options);
      
      // Wrap error events to filter paths
      const originalOn = watcher.on.bind(watcher);
      watcher.on = function(event: string, listener: any) {
        if (event === 'error') {
          const wrappedListener = (error: Error) => {
            listener(filterError(error, pathMapper));
          };
          return originalOn(event, wrappedListener);
        }
        return originalOn(event, listener);
      };
      
      return watcher;
    } catch (error) {
      throw filterError(error as Error, pathMapper);
    }
  };
}

/**
 * watchFile - Watch a file for changes
 */
export function createWatchFileOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return (virtualPath: string, options: any, listener?: any): void => {
    resourceTracker.assertNotClosed();
    
    try {
      const realPath = pathMapper.toRealPath(virtualPath);
      
      // Handle both signatures: (path, listener) and (path, options, listener)
      if (typeof options === 'function') {
        fs.watchFile(realPath, options);
      } else {
        fs.watchFile(realPath, options, listener);
      }
    } catch (error) {
      throw filterError(error as Error, pathMapper);
    }
  };
}

/**
 * unwatchFile - Stop watching a file
 */
export function createUnwatchFileOperation(pathMapper: PathMapper, resourceTracker: ResourceTracker) {
  return (virtualPath: string, listener?: any): void => {
    resourceTracker.assertNotClosed();
    
    try {
      const realPath = pathMapper.toRealPath(virtualPath);
      
      if (listener) {
        fs.unwatchFile(realPath, listener);
      } else {
        fs.unwatchFile(realPath);
      }
    } catch (error) {
      throw filterError(error as Error, pathMapper);
    }
  };
}
