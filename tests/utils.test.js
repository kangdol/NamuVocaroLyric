const test = require('node:test');
const assert = require('node:assert/strict');
const {
    escapeHtml,
    sanitizeCssColor,
    removeLastJongseong,
    compareVersions,
    parseMediaStartSeconds,
    parseMediaUrl
} = require('../src/modules/utils.js');

test('escapeHtml neutralizes HTML special characters', () => {
    assert.equal(
        escapeHtml('<img src="x" onerror=\'alert(1)\'>&'),
        '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt;&amp;'
    );
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
});

test('sanitizeCssColor allows valid colors and rejects injections', () => {
    assert.equal(sanitizeCssColor('#39c5bb'), '#39c5bb');
    assert.equal(sanitizeCssColor('rgb(57, 197, 187)'), 'rgb(57, 197, 187)');
    assert.equal(sanitizeCssColor('white'), 'white');
    assert.equal(sanitizeCssColor('red; background-image: url(evil)'), '#898983');
    assert.equal(sanitizeCssColor('javascript:alert(1)', '#000'), '#000');
});

test('removeLastJongseong strips trailing Korean batchim only', () => {
    assert.equal(removeLastJongseong('미쿠'), '미쿠');
    assert.equal(removeLastJongseong('린'), '리');
    assert.equal(removeLastJongseong('miku'), 'miku');
});

test('compareVersions compares 3-part and 4-part versions accurately', () => {
    assert.equal(compareVersions('1.6.1.1', '1.6.1'), 1);
    assert.equal(compareVersions('1.7.0', '1.6.1.1'), 1);
    assert.equal(compareVersions('1.7.0', '1.7.0.0'), 0);
    assert.equal(compareVersions('1.6.0', '1.6.1'), -1);
});

test('parseMediaStartSeconds handles numeric and h/m/s formats', () => {
    assert.equal(parseMediaStartSeconds('90'), 90);
    assert.equal(parseMediaStartSeconds('1m30s'), 90);
    assert.equal(parseMediaStartSeconds('1h2m3s'), 3723);
    assert.equal(parseMediaStartSeconds(''), 0);
});

test('parseMediaUrl detects YouTube and Niconico URLs and IDs', () => {
    assert.deepEqual(
        parseMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m5s'),
        { provider: 'youtube', id: 'dQw4w9WgXcQ', start: 65, label: 'YouTube (dQw4w9WgXcQ)' }
    );
    assert.deepEqual(
        parseMediaUrl('https://youtu.be/dQw4w9WgXcQ?t=12'),
        { provider: 'youtube', id: 'dQw4w9WgXcQ', start: 12, label: 'YouTube (dQw4w9WgXcQ)' }
    );
    assert.deepEqual(
        parseMediaUrl('sm9'),
        { provider: 'nicovideo', id: 'sm9', start: 0, label: '니코동 (sm9)' }
    );
    assert.deepEqual(
        parseMediaUrl('https://www.nicovideo.jp/watch/sm123456'),
        { provider: 'nicovideo', id: 'sm123456', start: 0, label: '니코동 (sm123456)' }
    );
    assert.equal(parseMediaUrl('https://example.com/not-supported'), null);
});
