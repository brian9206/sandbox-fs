import * as path from 'path';

/**
 * Creates a path module that operates in virtual path space
 * All paths use Unix-style forward slashes
 * Fixed virtual CWD of '/'
 */
export function createPathModule() {
  const virtualCwd = '/';

  const pathModule = {
    /**
     * Normalize a path, reducing '..' and '.' parts
     */
    normalize(p: string): string {
      const normalized = path.posix.normalize(p);
      // Ensure it starts with / if it's absolute-like
      return normalized.startsWith('/') ? normalized : normalized;
    },

    /**
     * Join all path segments together and normalize the result
     */
    join(...paths: string[]): string {
      return path.posix.join(...paths);
    },

    /**
     * Resolve a sequence of paths to an absolute path
     */
    resolve(...paths: string[]): string {
      if (paths.length === 0) {
        return virtualCwd;
      }

      let resolved = virtualCwd;
      
      for (const p of paths) {
        if (path.posix.isAbsolute(p)) {
          resolved = p;
        } else {
          resolved = path.posix.join(resolved, p);
        }
      }

      return path.posix.normalize(resolved);
    },

    /**
     * Return the relative path from 'from' to 'to'
     */
    relative(from: string, to: string): string {
      return path.posix.relative(from, to);
    },

    /**
     * Return the directory name of a path
     */
    dirname(p: string): string {
      return path.posix.dirname(p);
    },

    /**
     * Return the last portion of a path
     */
    basename(p: string, ext?: string): string {
      return path.posix.basename(p, ext);
    },

    /**
     * Return the extension of the path
     */
    extname(p: string): string {
      return path.posix.extname(p);
    },

    /**
     * Parse a path into an object
     */
    parse(p: string): path.ParsedPath {
      const parsed = path.posix.parse(p);
      // Ensure root is always '/' for virtual paths
      if (parsed.root) {
        parsed.root = '/';
      }
      return parsed;
    },

    /**
     * Format a path object into a string
     */
    format(pathObject: path.FormatInputPathObject): string {
      // Ensure root is '/' for virtual paths
      const virtualPathObject = { ...pathObject };
      if (virtualPathObject.root) {
        virtualPathObject.root = '/';
      }
      return path.posix.format(virtualPathObject);
    },

    /**
     * Check if a path is absolute
     */
    isAbsolute(p: string): boolean {
      return p.startsWith('/');
    },

    /**
     * Convert path to namespaced path (Windows-only, no-op in virtual space)
     */
    toNamespacedPath(p: string): string {
      // In virtual space, just return the path as-is
      return p;
    },

    /**
     * Path segment separator (always / in virtual space)
     */
    sep: '/',

    /**
     * Path delimiter (always : in virtual space)
     */
    delimiter: ':',

    /**
     * POSIX-specific methods (same as main module in virtual space)
     */
    posix: null as any,

    /**
     * Windows-specific methods (same as main module in virtual space)
     */
    win32: null as any,
  };

  // Both posix and win32 reference the same virtual implementation
  pathModule.posix = pathModule;
  pathModule.win32 = pathModule;

  return pathModule;
}
