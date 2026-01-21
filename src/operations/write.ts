/**
 * All write operations return EACCES (access denied)
 * This module provides all write-related fs operations
 */

function createEACCESError(syscall: string, path: string): NodeJS.ErrnoException {
  const error = new Error(`${syscall}: operation not permitted, ${syscall} '${path}'`) as NodeJS.ErrnoException;
  error.code = 'EACCES';
  error.errno = -13;
  error.syscall = syscall;
  error.path = path;
  return error;
}

export function createWriteFileOperation() {
  return async (path: string, data: any, options?: any): Promise<void> => {
    throw createEACCESError('open', path);
  };
}

export function createAppendFileOperation() {
  return async (path: string, data: any, options?: any): Promise<void> => {
    throw createEACCESError('open', path);
  };
}

export function createMkdirOperation() {
  return async (path: string, options?: any): Promise<void | string> => {
    throw createEACCESError('mkdir', path);
  };
}

export function createRmdirOperation() {
  return async (path: string, options?: any): Promise<void> => {
    throw createEACCESError('rmdir', path);
  };
}

export function createRmOperation() {
  return async (path: string, options?: any): Promise<void> => {
    throw createEACCESError('rm', path);
  };
}

export function createUnlinkOperation() {
  return async (path: string): Promise<void> => {
    throw createEACCESError('unlink', path);
  };
}

export function createRenameOperation() {
  return async (oldPath: string, newPath: string): Promise<void> => {
    throw createEACCESError('rename', oldPath);
  };
}

export function createCopyFileOperation() {
  return async (src: string, dest: string, mode?: number): Promise<void> => {
    throw createEACCESError('copyfile', dest);
  };
}

export function createTruncateOperation() {
  return async (path: string, len?: number): Promise<void> => {
    throw createEACCESError('open', path);
  };
}

export function createFtruncateOperation() {
  return async (fd: number, len?: number): Promise<void> => {
    const error = new Error('ftruncate: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'ftruncate';
    throw error;
  };
}

export function createChmodOperation() {
  return async (path: string, mode: string | number): Promise<void> => {
    throw createEACCESError('chmod', path);
  };
}

export function createFchmodOperation() {
  return async (fd: number, mode: string | number): Promise<void> => {
    const error = new Error('fchmod: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'fchmod';
    throw error;
  };
}

export function createLchmodOperation() {
  return async (path: string, mode: string | number): Promise<void> => {
    throw createEACCESError('lchmod', path);
  };
}

export function createChownOperation() {
  return async (path: string, uid: number, gid: number): Promise<void> => {
    throw createEACCESError('chown', path);
  };
}

export function createFchownOperation() {
  return async (fd: number, uid: number, gid: number): Promise<void> => {
    const error = new Error('fchown: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'fchown';
    throw error;
  };
}

export function createLchownOperation() {
  return async (path: string, uid: number, gid: number): Promise<void> => {
    throw createEACCESError('lchown', path);
  };
}

export function createUtimesOperation() {
  return async (path: string, atime: string | number | Date, mtime: string | number | Date): Promise<void> => {
    throw createEACCESError('utime', path);
  };
}

export function createFutimesOperation() {
  return async (fd: number, atime: string | number | Date, mtime: string | number | Date): Promise<void> => {
    const error = new Error('futime: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'futime';
    throw error;
  };
}

export function createLutimesOperation() {
  return async (path: string, atime: string | number | Date, mtime: string | number | Date): Promise<void> => {
    throw createEACCESError('lutime', path);
  };
}

export function createWriteOperation() {
  return async (fd: number, buffer: any, offset?: any, length?: any, position?: any): Promise<any> => {
    const error = new Error('write: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'write';
    throw error;
  };
}

export function createWritevOperation() {
  return async (fd: number, buffers: NodeJS.ArrayBufferView[], position?: number): Promise<any> => {
    const error = new Error('writev: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'writev';
    throw error;
  };
}

export function createCreateWriteStreamOperation() {
  return (path: string, options?: any): never => {
    throw createEACCESError('open', path);
  };
}

export function createFsyncOperation() {
  return async (fd: number): Promise<void> => {
    const error = new Error('fsync: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'fsync';
    throw error;
  };
}

export function createFdatasyncOperation() {
  return async (fd: number): Promise<void> => {
    const error = new Error('fdatasync: operation not permitted') as NodeJS.ErrnoException;
    error.code = 'EACCES';
    error.errno = -13;
    error.syscall = 'fdatasync';
    throw error;
  };
}
