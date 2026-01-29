const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('integration mounts', () => {
  it('root + nested mounts: reads, listings, reverse mapping', async () => {
    const root = mkdtemp();
    fs.writeFileSync(path.join(root, 'file.txt'), 'root');

    const mountRoot = mkdtemp('mroot-');
    fs.mkdirSync(path.join(mountRoot, 'app'));
    fs.writeFileSync(path.join(mountRoot, 'app', 'x.txt'), 'appx');

    const nestedMount = mkdtemp('nested-');
    fs.writeFileSync(path.join(nestedMount, 'nested.txt'), 'nested');

    const vfs = new VirtualFileSystem({ root, mounts: [
      { virtual: '/app', real: path.join(mountRoot, 'app') },
      { virtual: '/app/n', real: nestedMount }
    ]});

    const fsMod = vfs.createNodeFSModule();

    // readdir root contains 'app' and 'file.txt'
    const list = fsMod.readdirSync('/');
    assert.deepEqual(list, ['app', 'file.txt']);

    // read file from nested mount
    const content = await fsMod.promises.readFile('/app/n/nested.txt', 'utf8');
    assert.equal(content.toString(), 'nested');

    // reverse mapping real -> virtual chooses most-specific mount
    const pmapped = vfs.toVirtualPath(fs.realpathSync(path.join(nestedMount, 'nested.txt')));
    assert.equal(pmapped, '/app/n/nested.txt');
  });

  it('overlapping mounts deterministic resolution', () => {
    const root = mkdtemp();
    const m1 = mkdtemp('m1-');
    const m2 = mkdtemp('m2-');

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/a', real: m1 }, { virtual: '/a/b', real: m2 }] });

    // /a/b/x should map under m2
    const rp = vfs.toRealPath('/a/b/x');
    assert(rp.startsWith(fs.realpathSync(m2)));
  });


});