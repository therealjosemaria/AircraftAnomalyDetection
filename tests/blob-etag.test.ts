import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditionalWriteEtag } from '../server/blob-etag';
test('private compressed reads use a strong tag only after version corroboration', async () => {
  assert.equal(
    await conditionalWriteEtag('W/"version-a"', async () => ({ etag: '"version-a"' })),
    '"version-a"',
  );
  assert.equal(
    await conditionalWriteEtag('W/"version-a"', async () => ({ etag: '"version-b"' })),
    undefined,
  );
});
test('create/strong writes need no metadata lookup and missing versions fail closed', async () => {
  const unused = async () => {
    throw new Error('Unexpected metadata request');
  };
  assert.equal(await conditionalWriteEtag(null, unused), null);
  assert.equal(await conditionalWriteEtag('"version-a"', unused), '"version-a"');
  assert.equal(await conditionalWriteEtag('', unused), undefined);
});
