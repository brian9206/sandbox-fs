const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert').strict;
const { VirtualFileSystem } = require('../dist/VirtualFileSystem');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

const hasGlob = typeof (fs.promises).glob === 'function';

describe('glob dedupe with mounts', function() {
  it('dedupes files that appear in both root and mounts', async function() {
    if (!hasGlob) this.skip();

    const root = mkdtemp();
    // create common/foo.txt in root
    fs.mkdirSync(path.join(root, 'common'));
    fs.writeFileSync(path.join(root, 'common', 'foo.txt'), 'r');

    const mountTarget = mkdtemp('mount-');
    fs.writeFileSync(path.join(mountTarget, 'foo.txt'), 'm');

    // mount at /common so both yield /common/foo.txt
    const vfs = new VirtualFileSystem({ root, mounts: [{ virtual: '/common', real: mountTarget }] });    const fsMod = vfs.createNodeFSModule();

    const results = [];
    for await (const f of (fsMod.promises).glob('**/*.txt')) {
      results.push(f);
    }

    // only one /common/foo.txt should be present
    const matches = results.filter(r => r === '/common/foo.txt');
    assert.equal(matches.length, 1);
  });
});