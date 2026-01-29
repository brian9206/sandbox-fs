const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { PathMapper } = require('../dist/PathMapper');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('PathMapper mounts', () => {
  it('toRealPath chooses most-specific mount', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);

    const realA = mkdtemp('realA-');
    const realAB = mkdtemp('realAB-');

    pm.mountSync({ virtual: '/a', real: realA });
    pm.mountSync({ virtual: '/a/b', real: realAB });

    // /a/b/x should map under realAB
    const r = pm.toRealPath('/a/b/x');
    assert(r.startsWith(fs.realpathSync(realAB)));
  });

  it('toVirtualPath picks most-specific mount for reverse mapping', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);

    const realA = mkdtemp('realA-');
    const realAB = mkdtemp('realAB-');

    pm.mountSync({ virtual: '/a', real: realA });
    pm.mountSync({ virtual: '/a/b', real: realAB });

    const nestedReal = path.join(realAB, 'x', 'y');
    fs.mkdirSync(path.join(realAB, 'x'), { recursive: true });
    fs.writeFileSync(path.join(realAB, 'x', 'y'), 'ok');

    const v = pm.toVirtualPath(fs.realpathSync(nestedReal));
    assert(v.startsWith('/a/b'));
  });
  it('toVirtualPath picks most-specific mount for reverse mapping', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);

    const realA = mkdtemp('realA-');
    const realAB = mkdtemp('realAB-');

    pm.mountSync({ virtual: '/a', real: realA });
    pm.mountSync({ virtual: '/a/b', real: realAB });

    const nestedReal = path.join(realAB, 'x', 'y');
    fs.mkdirSync(path.join(realAB, 'x'), { recursive: true });
    fs.writeFileSync(path.join(realAB, 'x', 'y'), 'ok');

    const v = pm.toVirtualPath(nestedReal);
    assert(v.startsWith('/a/b'));
  });

  it('mount validation rejects non-directory and symlink targets', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);

    const filePath = path.join(root, 'afile');
    fs.writeFileSync(filePath, 'data');

    assert.throws(() => pm.mountSync({ virtual: '/f', real: filePath }));

    const targetDir = mkdtemp('target-');
    const linkPath = path.join(root, 'linkdir');
    fs.symlinkSync(targetDir, linkPath, 'dir');

    assert.throws(() => pm.mountSync({ virtual: '/slink', real: linkPath }));
  });

  it('path traversal inside mount is rejected', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);

    const realA = mkdtemp('realA-');
    pm.mountSync({ virtual: '/a', real: realA });

    assert.throws(() => pm.toRealPath('/a/b/../../etc'));
  });
});
