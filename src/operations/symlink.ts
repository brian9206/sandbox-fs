/**
 * All symlink operations return EACCES (access denied)
 * This module provides all symlink-related fs operations
 */

function createEACCESError(syscall: string, path: string): NodeJS.ErrnoException {
  const error = new Error(`${syscall}: operation not permitted, ${syscall} '${path}'`) as NodeJS.ErrnoException;
  error.code = 'EACCES';
  error.errno = -13;
  error.syscall = syscall;
  error.path = path;
  return error;
}

export function createSymlinkOperation() {
  return async (target: string, path: string, type?: string): Promise<void> => {
    throw createEACCESError('symlink', path);
  };
}

export function createLinkOperation() {
  return async (existingPath: string, newPath: string): Promise<void> => {
    throw createEACCESError('link', newPath);
  };
}

export function createReadlinkOperation() {
  return async (path: string, options?: any): Promise<string | Buffer> => {
    throw createEACCESError('readlink', path);
  };
}
