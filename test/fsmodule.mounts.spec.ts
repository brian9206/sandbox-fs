const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('VirtualFileSystem mount APIs', () => {
  it('mount/unmount/listMounts and replacement behavior', async () => {
    const root = mkdtemp();
    const vfs = new VirtualFileSystem({ root });

    const m1 = mkdtemp('m1-');
    vfs.mountSync(m1, '/a');
    let mounts = vfs.listMounts();
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].virtual, '/a');

    // Replace with a second mount at same virtual
    const m2 = mkdtemp('m2-');
    await vfs.mount(m2, '/a');
    mounts = vfs.listMounts();
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].realResolved.startsWith(fs.realpathSync(m2)), true);

    // Unmount removes
    vfs.unmount('/a');
    mounts = vfs.listMounts();
    assert.equal(mounts.length, 0);
  });

  it('createNodeFSModule does not expose mount management', () => {
    const root = mkdtemp();
    const vfs = new VirtualFileSystem({ root });
    const fsMod = vfs.createNodeFSModule();
    assert.equal(typeof fsMod.mount, 'undefined');
    assert.equal(typeof fsMod.unmount, 'undefined');
    assert.equal(typeof fsMod.listMounts, 'undefined');
  });
});