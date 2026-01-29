const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('exists with mounts', () => {
  it('implicit parent exists if mount children exist', () => {
    const root = mkdtemp();
    const mountTarget = mkdtemp('mount-');
    fs.mkdirSync(path.join(mountTarget, 'd'));

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/a/b', real: mountTarget }] });
    const fsMod = vfs.createNodeFSModule();

    assert(fsMod.existsSync('/a'));
    assert(fsMod.existsSync('/a/b'));
  });

  it('exists returns false for non-existent path', () => {
    const root = mkdtemp();
    const vfs = new VirtualFileSystem({ root });
    const fsMod = vfs.createNodeFSModule();

    assert(!fsMod.existsSync('/nope'));
  });
});
