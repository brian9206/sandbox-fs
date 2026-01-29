const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('opendir with mounts', () => {
  it('opendir on implicit parent yields mount child', async () => {
    const root = mkdtemp();

    // mount at /a/b -> mountTarget containing 'd'
    const mountTarget = mkdtemp('mount-');
    fs.mkdirSync(path.join(mountTarget, 'd'));

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/a/b/c', real: mountTarget }] });
    const fsMod = vfs.createNodeFSModule();

    const dir = await fsMod.promises.opendir('/a/b/c');
    const entries: string[] = [];
    for await (const d of dir) {
      entries.push(d.name);
    }
    assert.deepEqual(entries, ['d']);

    // sync variant
    const dir2 = fsMod.opendirSync('/a/b/c');
    const entries2: string[] = [];
    let d2;
    while ((d2 = dir2.readSync()) !== null) {
      entries2.push(d2.name);
    }
    assert.deepEqual(entries2, ['d']);
  });
});
