/**
 * sandbox-fs - A read-only virtual file system for Node.js
 * 
 * Maps Unix-style virtual paths to a real directory root while preventing
 * write operations and filtering real paths from error messages.
 */

export { VirtualFileSystem, VirtualFileSystem as default } from './VirtualFileSystem';
export type { VFSOptions } from './VirtualFileSystem';
