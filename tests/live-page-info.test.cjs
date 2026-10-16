const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../bili-live-toolkit.user.js'), 'utf8');
const helpers = source.slice(source.indexOf('    function unescapeJsonStr'),
    source.indexOf('    function waitRightModule'));

function readInfo(values) {
    const context = {
        document: { querySelectorAll: () => values.map(value => ({
            textContent: JSON.stringify(value),
        })) },
    };
    vm.createContext(context);
    vm.runInContext(helpers, context);
    const result = vm.runInContext('getLivePageInfo()', context);
    return result === null ? null : JSON.parse(JSON.stringify(result));
}

test('collects fields across scripts in either order and preserves zero', () => {
    const chunks = [
        { title: '标题/"测试"', area_name: '中文/分区', parent_area_name: '娱乐' },
        { guard_info: { count: 0 } },
        { watched_show: { num: 123 } },
    ];
    const expected = { title: '标题/"测试"', area: '中文/分区',
        pArea: '娱乐', guard: '0', enter: '123' };
    assert.deepEqual(readInfo(chunks), expected);
    assert.deepEqual(readInfo([...chunks].reverse()), expected);
});

test('handles fields in one script and ignores later duplicates', () => {
    assert.deepEqual(readInfo([
        { title: '标题', area_name: '分区', parent_area_name: '父分区',
            guard_info: { count: 5 }, watched_show: { num: 0 } },
        { title: 'other', guard_info: { count: 99 }, watched_show: { num: 99 } },
    ]), { title: '标题', area: '分区', pArea: '父分区', guard: '5', enter: '0' });
});

test('returns null without essential fields', () => {
    assert.equal(readInfo([{ watched_show: { num: 10 } }]), null);
});
