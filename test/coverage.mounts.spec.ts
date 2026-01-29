const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');
const { PathMapper } = require('../dist/PathMapper');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('Additional mount coverage', () => {
  it('mount at root maps all virtual paths', async () => {
    const realRoot = mkdtemp('realroot-');
    fs.writeFileSync(path.join(realRoot, 'a.txt'), 'a');

    const vfs = new VirtualFileSystem({ root: mkdtemp(), mounts: [{ virtual: '/', real: realRoot }] });
    const fsMod = vfs.createNodeFSModule();

    const list = fsMod.readdirSync('/', { withFileTypes: true });
    assert(list.find(d => d.name === 'a.txt'));

    const content = await fsMod.promises.readFile('/a.txt', 'utf8');
    assert.equal(content.toString(), 'a');
  });

  it('listMountChildren returns only immediate children', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);

    const r1 = mkdtemp('r1-');
    const r2 = mkdtemp('r2-');

    pm.mountSync({ virtual: '/a/b/c', real: r1 });
    pm.mountSync({ virtual: '/a/d', real: r2 });

    const childrenA = pm.listMountChildren('/a');
    assert.deepEqual(childrenA.sort(), ['b', 'd'].sort());

    const childrenAB = pm.listMountChildren('/a/b');
    assert.deepEqual(childrenAB, ['c']);
  });

  it('implicit parents appear in readdir and opendir', async () => {
    const root = mkdtemp();
    const mountTarget = mkdtemp('m-');
    fs.writeFileSync(path.join(mountTarget, 'd.txt'), 'ok');

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/a/b/c', real: mountTarget }] });
    const fsMod = vfs.createNodeFSModule();

    const listA = fsMod.readdirSync('/a');
    assert(listA.includes('b'));

    const dir = await fsMod.promises.opendir('/a/b');
    const names = [];
    for await (const e of dir) names.push(e.name);
    // c is mount child under /a/b
    assert(names.includes('c'));
  });

  it('VirtualDir readSync/iterator exhaustion', () => {
    const root = mkdtemp();
    fs.writeFileSync(path.join(root, 'f1'), 'x');
    fs.writeFileSync(path.join(root, 'f2'), 'y');

    const vfs = new VirtualFileSystem({ root });
    const fsMod = vfs.createNodeFSModule();

    const dir = fsMod.opendirSync('/');
    const got: string[] = [];
    let ent;
    while ((ent = dir.readSync()) !== null) {
      got.push(ent.name);
    }
    assert(got.includes('f1') && got.includes('f2'));
    const none = dir.readSync();
    assert.equal(none, null);
  });

  it('createReadStream path property reports virtual path', (done) => {
    const root = mkdtemp();
    fs.writeFileSync(path.join(root, 'r.txt'), 'hi');

    const vfs = new VirtualFileSystem({ root });
    const fsMod = vfs.createNodeFSModule();

    const stream = fsMod.createReadStream('/r.txt');
    assert.equal(stream.path, '/r.txt');
    stream.on('data', () => {});
    stream.on('end', () => done());
  });

  it('open denies write flags (sync and async)', async () => {
    const root = mkdtemp();
    fs.writeFileSync(path.join(root, 'f'), 'x');
    const vfs = new VirtualFileSystem({ root });
    const fsMod = vfs.createNodeFSModule();

    assert.throws(() => fsMod.openSync('/f', 'w'), (e) => (e as any).code === 'EACCES');

    try {
      await fsMod.promises.open('/f', 'w');
      assert.fail('expected open to reject for write');
    } catch (err: any) {
      assert.equal(err.code, 'EACCES');
    }
  });

  it('realpath resolves back to virtual inside mounts', async () => {
    const root = mkdtemp();
    const m = mkdtemp('m-');
    fs.writeFileSync(path.join(m, 'z.txt'), 'z');

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/m', real: m }] });
    const fsMod = vfs.createNodeFSModule();

    const rp = await fsMod.promises.realpath('/m/z.txt');
    assert.equal(rp, '/m/z.txt');
  });

  it('mounting non-existent real path throws', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);
    assert.throws(() => pm.mountSync({ virtual: '/x', real: path.join(root, 'nope') }));
  });

  it('mount at same virtual path replaces previous mount', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);
    const a = mkdtemp('a-');
    const b = mkdtemp('b-');

    pm.mountSync({ virtual: '/dup', real: a });
    pm.mountSync({ virtual: '/dup', real: b });
    const mounts = pm.listMounts();
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].realResolved.startsWith(fs.realpathSync(b)), true);
  });

  it('toVirtualPath errors for paths outside root and mounts', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);
    const outside = path.resolve('/');
    assert.throws(() => pm.toVirtualPath(outside));
  });

  it('listMountChildren with root returns immediate', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);
    const a = mkdtemp('a-');
    pm.mountSync({ virtual: '/a', real: a });
    const childrenRoot = pm.listMountChildren('/');
    assert(childrenRoot.includes('a'));
  });

});