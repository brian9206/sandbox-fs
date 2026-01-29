const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('readdir with mounts', () => {
  it('readdir includes implicit parents and mount-only children (alphabetical)', async () => {
    const root = mkdtemp();
    fs.writeFileSync(path.join(root, 'file.txt'), 'ok');

    const mountTarget = mkdtemp('mount-');
    fs.mkdirSync(path.join(mountTarget, 'd'));

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/a', real: mountTarget }] });
    const fsMod = vfs.createNodeFSModule();

    const list = await fsMod.promises.readdir('/');
    assert.deepEqual(list, ['a', 'file.txt']);

    // sync variant
    const listSync = fsMod.readdirSync('/');
    assert.deepEqual(listSync, ['a', 'file.txt']);
  });

  it('readdir mount overrides underlying entry (withFileTypes)', async () => {
    const root = mkdtemp();
    // underlying 'x' is a file
    fs.writeFileSync(path.join(root, 'x'), 'under');

    const mountTarget = mkdtemp('mount-');

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/x', real: mountTarget }] });
    const fsMod = vfs.createNodeFSModule();

    const list = await fsMod.promises.readdir('/', { withFileTypes: true });
    const x = list.find((d: any) => d.name === 'x');
    assert(x, 'x entry exists');
    assert(x.isDirectory(), 'mount overrides and is a directory');

    // sync variant
    const listSync = fsMod.readdirSync('/', { withFileTypes: true }) as any[];
    const xs = listSync.find(d => d.name === 'x');
    assert(xs && xs.isDirectory());
  });

  it('readdir ignores symlinks', async () => {
    const root = mkdtemp();
    const t = mkdtemp('t-');
    fs.symlinkSync(t, path.join(root, 'slink'), 'dir');

    const vfs = new VirtualFileSystem({ root });
    const fsMod = vfs.createNodeFSModule();

    const list = await fsMod.promises.readdir('/');
    assert(!list.includes('slink'));
  });
});
