/**
 * Convert a promise-based function to a callback-based function
 */
export function callbackify<T extends any[], R>(
  fn: (...args: T) => Promise<R>
): (...args: [...T, (err: Error | null, result?: R) => void]) => void {
  return function (this: any, ...args: any[]) {
    // Extract callback from arguments
    const callback = args[args.length - 1];
    
    if (typeof callback !== 'function') {
      throw new TypeError('The last argument must be a callback function');
    }

    // Get the actual arguments (without callback)
    const actualArgs = args.slice(0, -1) as T;

    // Call the promise function
    fn.apply(this, actualArgs)
      .then((result) => {
        // Call callback with no error
        callback(null, result);
      })
      .catch((err) => {
        // Call callback with error
        callback(err);
      });
  };
}

/**
 * Callbackify for void-returning promises
 */
export function callbackifyVoid<T extends any[]>(
  fn: (...args: T) => Promise<void>
): (...args: [...T, (err: Error | null) => void]) => void {
  return function (this: any, ...args: any[]) {
    const callback = args[args.length - 1];
    
    if (typeof callback !== 'function') {
      throw new TypeError('The last argument must be a callback function');
    }

    const actualArgs = args.slice(0, -1) as T;

    fn.apply(this, actualArgs)
      .then(() => {
        callback(null);
      })
      .catch((err) => {
        callback(err);
      });
  };
}
