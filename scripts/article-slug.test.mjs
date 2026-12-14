import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSlug } from './article-slug.mjs';
test('stable editorial slugs', () => {
  for (const slug of ['agent-payments','canton-q4','bip360','a'.repeat(48)]) assert.equal(checkSlug(slug),slug);
  for (const slug of [undefined,'','../article','新文章','AI-News','hello--world','x-','a'.repeat(49),'long title','x/y']) {
    assert.throws(() => checkSlug(slug));
  }
});
