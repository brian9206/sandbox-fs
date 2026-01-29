const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('symlink behavior', () => {
  it('stat and lstat return EACCES for symlinks', async () => {
    const root = mkdtemp();
    const target = mkdtemp('t-');
    fs.symlinkSync(target, path.join(root, 'slink'), 'dir');

    const vfs = new VirtualFileSystem({ root });
    const fsMod = vfs.createNodeFSModule();

    try {
      await fsMod.promises.stat('/slink');
      assert.fail('expected stat to throw EACCES for symlink');
    } catch (err: any) {
      assert.equal(err.code, 'EACCES');
    }

    try {
      await fsMod.promises.lstat('/slink');
      assert.fail('expected lstat to throw EACCES for symlink');
    } catch (err: any) {
      assert.equal(err.code, 'EACCES');
    }

    // Sync variants
    assert.throws(() => fsMod.statSync('/slink'), e => (e as any).code === 'EACCES');
    assert.throws(() => fsMod.lstatSync('/slink'), e => (e as any).code === 'EACCES');
  });
});