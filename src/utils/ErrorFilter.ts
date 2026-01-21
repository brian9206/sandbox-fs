import type { PathMapper } from "../PathMapper";

/**
 * Filter error messages to replace real paths with virtual paths
 */
export function filterError(error: Error, pathMapper: PathMapper): Error {
  const realRoot = pathMapper.getRoot();

  // Create a regex to match the real root path
  // Escape special regex characters and handle both forward and back slashes
  const escapedRoot = realRoot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rootPattern = new RegExp(escapedRoot.replace(/\\/g, "\\\\"), "g");

  // Filter the error message
  if (error.message) {
    error.message = error.message.replace(rootPattern, "");
  }

  // Filter the stack trace
  if (error.stack) {
    error.stack = error.stack.replace(rootPattern, "");
  }

  // Filter the path property if it exists
  const errWithPath = error as NodeJS.ErrnoException;
  if (errWithPath.path && typeof errWithPath.path === "string") {
    try {
      // Try to convert real path to virtual path
      if (pathMapper.isWithinRoot(errWithPath.path)) {
        errWithPath.path = pathMapper.toVirtualPath(errWithPath.path);
      } else {
        // If outside root, just strip the root prefix
        errWithPath.path = errWithPath.path.replace(rootPattern, "");
      }
    } catch {
      // If conversion fails, just strip the root prefix
      errWithPath.path = errWithPath.path.replace(rootPattern, "");
    }
  }

  // Filter the dest property if it exists (for copy operations)
  if ("dest" in errWithPath && typeof errWithPath.dest === "string") {
    try {
      const destStr = errWithPath.dest as string;
      if (pathMapper.isWithinRoot(destStr)) {
        (errWithPath as any).dest = pathMapper.toVirtualPath(destStr);
      } else {
        (errWithPath as any).dest = destStr.replace(rootPattern, "");
      }
    } catch {
      const destStr = errWithPath.dest as string;
      (errWithPath as any).dest = destStr.replace(rootPattern, "");
    }
  }

  return error;
}
