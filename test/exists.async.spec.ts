const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('async exists with mounts', () => {
  it('promises.exists returns true for mount-only implicit parent', async () => {
    const root = mkdtemp();
    const m = mkdtemp('m-');
    fs.mkdirSync(path.join(m, 'd'));

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/a/b', real: m }] });
    const fsMod = vfs.createNodeFSModule();

    const res = await fsMod.promises.exists('/a');
    assert.equal(res, true);

    const res2 = await fsMod.promises.exists('/nope');
    assert.equal(res2, false);
  });
});