const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// Note: This test requires Node.js 22+ with fs.promises.glob support; skip if not available
const hasGlob = typeof (fs.promises as any).glob === 'function';

describe('glob with mounts', () => {
  it('glob includes files inside mounts', async function() {
    if (!hasGlob) this.skip();

    const root = mkdtemp();
    const mountTarget = mkdtemp('mount-');
    fs.writeFileSync(path.join(mountTarget, 'foo.txt'), 'ok');

    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/m', real: mountTarget }] });
    const fsMod = vfs.createNodeFSModule();

    const results: string[] = [];
    for await (const f of (fsMod.promises as any).glob('**/*.txt')) {
      results.push(f);
    }

    assert(results.includes('/m/foo.txt'));
  });
});