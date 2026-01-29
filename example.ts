import { VirtualFileSystem, VFSOptions } from './dist/index';
import * as path from 'path';
import * as fs from 'fs';

// Create test directory
const testDir = path.join(__dirname, 'test-data');

// Create VFS with TypeScript
const options: VFSOptions = { root: testDir, mounts: [{ virtual: '/subdir', real: path.join(testDir, 'subdir') }] };
const vfs: VirtualFileSystem = new VirtualFileSystem(options);

// Get typed fs and path modules
const vfsFs = vfs.createNodeFSModule();
const vfsPath = vfs.createNodePathModule();

// Demonstrate mount: '/subdir' is mounted from test-data/subdir

// TypeScript knows the types!
const content: string = vfsFs.readFileSync('/example.txt', 'utf8');
const files: string[] = vfsFs.readdirSync('/') as string[];
const resolved: string = vfsPath.resolve('foo', 'bar');

console.log('TypeScript example works!');
console.log('Content:', content);
console.log('Files:', files);
console.log('Resolved:', resolved);

// Test promise API with async/await
(async () => {
  const asyncContent: string = await vfsFs.promises.readFile('/example.txt', 'utf8');
  console.log('Async content:', asyncContent);
})();

vfs.close();
