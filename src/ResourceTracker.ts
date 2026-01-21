import * as fs from 'fs';
import { Readable, Writable } from 'stream';

/**
 * Information about a tracked file descriptor
 */
export interface FDInfo {
  fd: number;
  virtualPath: string;
  realPath: string;
  flags: string | number;
  mode?: number;
  isStream: boolean;
}

/**
 * Manages lifecycle of file descriptors and streams to prevent resource leaks
 * and ensure proper cleanup when VFS is closed
 */
export class ResourceTracker {
  private fdMap: Map<number, FDInfo> = new Map();
  private streams: Set<Readable | Writable> = new Set();
  private abortControllers: Set<AbortController> = new Set();
  private _closed: boolean = false;

  /**
   * Check if the VFS has been closed
   */
  get closed(): boolean {
    return this._closed;
  }

  /**
   * Assert that the VFS is not closed, throwing EBADF if it is
   */
  assertNotClosed(): void {
    if (this._closed) {
      const error = new Error('bad file descriptor') as NodeJS.ErrnoException;
      error.code = 'EBADF';
      error.errno = -9;
      error.syscall = 'read';
      throw error;
    }
  }

  /**
   * Track a file descriptor
   */
  trackFD(fd: number, info: Omit<FDInfo, 'fd'>): void {
    this.fdMap.set(fd, { fd, ...info });
  }

  /**
   * Get information about a tracked file descriptor
   */
  getFD(fd: number): FDInfo | undefined {
    return this.fdMap.get(fd);
  }

  /**
   * Check if a file descriptor is tracked
   */
  isTracked(fd: number): boolean {
    return this.fdMap.has(fd);
  }

  /**
   * Untrack a file descriptor (when closed)
   */
  untrackFD(fd: number): FDInfo | undefined {
    const info = this.fdMap.get(fd);
    this.fdMap.delete(fd);
    return info;
  }

  /**
   * Track a stream
   */
  trackStream(stream: Readable | Writable): void {
    this.streams.add(stream);
  }

  /**
   * Untrack a stream (when closed)
   */
  untrackStream(stream: Readable | Writable): void {
    this.streams.delete(stream);
  }

  /**
   * Register an AbortSignal listener for cleanup
   */
  registerAbortListener(signal: AbortSignal | undefined, cleanup: () => void): void {
    if (!signal) return;

    const controller = new AbortController();
    this.abortControllers.add(controller);

    signal.addEventListener('abort', () => {
      cleanup();
      this.abortControllers.delete(controller);
    }, { once: true });
  }

  /**
   * Dispose all tracked resources and mark as closed
   */
  dispose(): void {
    if (this._closed) return;

    // Close all tracked file descriptors
    for (const [fd, info] of this.fdMap) {
      try {
        if (!info.isStream) {
          fs.closeSync(fd);
        }
      } catch (err) {
        // Ignore errors during cleanup
      }
    }
    this.fdMap.clear();

    // Destroy all tracked streams
    for (const stream of this.streams) {
      try {
        stream.destroy();
      } catch (err) {
        // Ignore errors during cleanup
      }
    }
    this.streams.clear();

    // Abort all pending operations
    for (const controller of this.abortControllers) {
      try {
        controller.abort();
      } catch (err) {
        // Ignore errors during cleanup
      }
    }
    this.abortControllers.clear();

    this._closed = true;
  }

  /**
   * Get all tracked file descriptors (for debugging)
   */
  getAllFDs(): FDInfo[] {
    return Array.from(this.fdMap.values());
  }

  /**
   * Get count of tracked resources
   */
  getResourceCount(): { fds: number; streams: number } {
    return {
      fds: this.fdMap.size,
      streams: this.streams.size,
    };
  }
}
