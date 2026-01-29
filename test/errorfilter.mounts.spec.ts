const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('Error mapping with mounts', () => {
  it('errors from mounted real paths map back to virtual paths', async () => {
    const root = mkdtemp();
    const mountTarget = mkdtemp('mount-');

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/a', real: mountTarget }] });
    const fsMod = vfs.createNodeFSModule();

    try {
      await fsMod.promises.readFile('/a/nope');
      assert.fail('expected error');
    } catch (err: any) {
      assert.equal(err.path, '/a/nope');
      assert.equal(err.code, 'ENOENT');
    }
  });
});
