const assert = require('assert').strict;
const fs = require('fs');
const os = require('os');
const path = require('path');
const { filterError } = require('../dist/utils/ErrorFilter');
const { PathMapper } = require('../dist/PathMapper');

function mkdtemp(prefix = 'vfs-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('ErrorFilter dest mapping', () => {
  it('maps dest property to virtual path when inside root or mounts', () => {
    const root = mkdtemp();
    const pm = new PathMapper(root);

    const realDest = path.join(root, 'sub', 'file.txt');
    fs.mkdirSync(path.join(root, 'sub'));
    fs.writeFileSync(realDest, 'x');

    const err = new Error('copy failed');
    (err as any).dest = realDest;

    const filtered = filterError(err, pm);
    assert.equal((filtered as any).dest, '/sub/file.txt');
  });
});