import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isKlipyMediaUrl, toGifItem } from './gifs.js';

test('only KLIPY CDN links over https are accepted', () => {
  assert.ok(isKlipyMediaUrl('https://static.klipy.com/ii/abc/14/af/eUbp2uNc.gif'));
  assert.ok(isKlipyMediaUrl('https://static2.klipy.com/ii/abc/x.webp'));
  assert.ok(!isKlipyMediaUrl('http://static.klipy.com/ii/abc/x.gif'));
  assert.ok(!isKlipyMediaUrl('https://static.klipy.com.evil.example/x.gif'));
  assert.ok(!isKlipyMediaUrl('https://evil.example/static.klipy.com/x.gif'));
  assert.ok(!isKlipyMediaUrl('javascript:alert(1)'));
});

const file = (name: string, w: number) => ({ url: `https://static.klipy.com/ii/a/${name}`, width: w, height: w });

test('a KLIPY result becomes a small, stable item', () => {
  const item = toGifItem({
    id: 7,
    slug: 'happy-dance',
    title: 'Happy dance',
    file: { md: { gif: file('md.gif', 300), webp: file('md.webp', 300) }, sm: { gif: file('sm.gif', 150) } },
  });
  assert.deepEqual(item, {
    id: 'happy-dance',
    title: 'Happy dance',
    url: 'https://static.klipy.com/ii/a/md.gif',
    previewUrl: 'https://static.klipy.com/ii/a/sm.gif',
    width: 300,
    height: 300,
  });
});

test('stickers prefer webp, which keeps transparency', () => {
  const item = toGifItem(
    { id: 1, file: { md: { gif: file('md.gif', 300), webp: file('md.webp', 300) }, sm: { webp: file('sm.webp', 150) } } },
    'stickers'
  );
  assert.equal(item?.url, 'https://static.klipy.com/ii/a/md.webp');
});

test('ads and items with foreign links are dropped', () => {
  assert.equal(toGifItem({ type: 'ad', file: { md: { gif: file('x.gif', 1) } } }), null);
  assert.equal(toGifItem({ id: 2, file: { md: { gif: { url: 'https://evil.example/x.gif' } } } }), null);
});
