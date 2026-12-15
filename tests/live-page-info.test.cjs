const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../bili-live-toolkit.user.js'), 'utf8');
const helpers = source.slice(source.indexOf('    function unescapeJsonStr'),
    source.indexOf('    function waitRightModule'));
const cardMountHelper = source.slice(source.indexOf('    function findCardMount'),
    source.indexOf('    async function handleCard'));
const rightInsertHelper = source.slice(source.indexOf('    function getRightInsertBefore'),
    source.indexOf('    function getHeaderModule'));
const headerModuleHelper = source.slice(source.indexOf('    function getHeaderModule'),
    source.indexOf('    function waitForModule'));
const guildHelper = source.slice(source.indexOf('    function normalizeGuildData'),
    source.indexOf('    function fetchGuild'));
const roomInfoHelper = source.slice(source.indexOf('    function normalizeRoomInitData'),
    source.indexOf('    function fetchAnchorUid'));

function readInfo(values, roomId) {
    const context = {
        document: { querySelectorAll: () => values.map(value => ({
            textContent: JSON.stringify(value),
        })) },
    };
    vm.createContext(context);
    vm.runInContext(helpers, context);
    const result = roomId === undefined
        ? vm.runInContext('getLivePageInfo()', context)
        : vm.runInContext(`getLivePageInfo(${JSON.stringify(roomId)})`, context);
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

test('prefers the current room when SPA navigation leaves stale scripts', () => {
    const stale = { room_id: 1001, title: '旧房间', area_name: '旧分区', parent_area_name: '旧父分区', guard_info: { count: 1 } };
    const current = { room_id: 1002, title: '当前房间', area_name: '当前分区', parent_area_name: '当前父分区', guard_info: { count: 2 } };
    assert.equal(readInfo([stale, current], 1002).title, '当前房间');
    assert.equal(readInfo([current, stale], 1002).title, '当前房间');
});

function loadDomHelpers() {
    const context = {};
    vm.createContext(context);
    vm.runInContext(`${cardMountHelper}\n${rightInsertHelper}\n${headerModuleHelper}`, context);
    return context;
}

test('finds the text container in the redesigned home card', () => {
    const context = loadDomHelpers();
    context.card = {
        tagName: 'A',
        children: [
            { querySelector: () => null },
            { querySelector: selector => selector.includes('text-14px') ? {} : null },
        ],
        querySelector: () => null,
    };
    assert.equal(vm.runInContext('findCardMount(card)', context), context.card.children[1]);
});

test('keeps the old card name-row fallback', () => {
    const context = loadDomHelpers();
    const target = { appendChild() {} };
    const nameRow = { parentElement: target, querySelector: () => null };
    context.card = {
        tagName: 'DIV',
        children: [],
        querySelector: () => nameRow,
    };
    assert.equal(vm.runInContext('findCardMount(card)', context), target);
});

test('inserts before chat in the redesigned aside panel', () => {
    const context = loadDomHelpers();
    const box = { firstElementChild: { id: 'rank-list-vm' } };
    const chat = { parentElement: box };
    box.querySelector = selector => selector === '.chat-history-panel' ? chat : null;
    context.box = box;
    assert.equal(vm.runInContext('getRightInsertBefore(box)', context), chat);
});

test('keeps old right-module top insertion', () => {
    const context = loadDomHelpers();
    const first = { id: 'old-first' };
    const box = { firstElementChild: first };
    const nestedChat = { parentElement: { id: 'nested' } };
    box.querySelector = () => nestedChat;
    context.box = box;
    assert.equal(vm.runInContext('getRightInsertBefore(box)', context), first);
});

test('targets the empty center area of the room header', () => {
    const context = loadDomHelpers();
    const center = { id: 'header-center' };
    context.document = {
        querySelector: selector => selector === '#head-info-vm .header-center' ? center : null,
    };
    assert.equal(vm.runInContext('getHeaderModule()', context), center);
});

test('uses the requested two-line header order without an outer frame', () => {
    const outerStyle = source.slice(source.indexOf('        .header-room-info{'),
        source.indexOf('        .header-room-info__line{'));
    assert.doesNotMatch(outerStyle, /background:|border(?:-|:)|border-radius|box-shadow/);

    const titleIndex = source.indexOf('addItem(line1,"标题"');
    const guardIndex = source.indexOf('addItem(line1,"舰长数"');
    const enterIndex = source.indexOf('addItem(line1,"进房量"');
    const areaIndex = source.indexOf('addItem(line2,"分区"');
    const metaIndex = source.indexOf('const line2Meta');
    const guildIndex = source.indexOf('addItem(line2,"公会"');
    const badgesIndex = source.indexOf('line2Meta.appendChild(badges)');
    const metaToLineIndex = source.indexOf('line2.appendChild(line2Meta)');
    const cacheIndex = source.indexOf('anchor.cachedDays!==undefined');
    assert.ok(titleIndex < guardIndex && guardIndex < enterIndex);
    assert.ok(areaIndex < metaIndex && metaIndex < guildIndex && guildIndex < badgesIndex);
    assert.ok(badgesIndex < metaToLineIndex);
    assert.ok(cacheIndex > areaIndex && cacheIndex < badgesIndex);
    assert.match(source, /header-room-info__cache/);
    assert.match(source, /header-room-info__meta/);
    const metaStyle = source.slice(source.indexOf('        .header-room-info__meta{'),
        source.indexOf('        .header-room-info__item-guild{'));
    assert.match(metaStyle, /margin-left:auto/);
});

test('normalizes guild lookup responses', () => {
    const context = {};
    vm.createContext(context);
    vm.runInContext(guildHelper, context);
    context.payload = [
        '"所属公会 {guild}"',
        '"content":"桃桃摩卡呼呼大睡zzZ的哔哩哔哩直播数据统计 · 桃屿源 9 人 · 所属公会 海上世界"',
    ].join('\n');
    const normalized = vm.runInContext('normalizeGuildData(payload)', context);
    assert.equal(normalized.ok, true);
    assert.equal(normalized.name, '海上世界');
    assert.equal(normalized.updatedAt, null);
});

test('takes the anchor UID from room info instead of the viewer mid', () => {
    const context = {};
    vm.createContext(context);
    vm.runInContext(roomInfoHelper, context);
    context.official = { data: { room_id: 1738565629, uid: 3546772842481742 } };
    assert.equal(vm.runInContext('normalizeRoomInitData(official)', context), '3546772842481742');
    context.payload = { data: { room_info: { uid: 70360565 } } };
    assert.equal(vm.runInContext('normalizeRoomInfoData(payload)', context), '70360565');
});

test('uses the official room-init endpoint before the room-info fallback', () => {
    const fetchUid = source.slice(source.indexOf('    function fetchAnchorUid'),
        source.indexOf('    const inflightGuilds'));
    assert.match(fetchUid, /API\.roomInit/);
    assert.match(fetchUid, /API\.roomInfo/);
    assert.ok(fetchUid.indexOf('API.roomInit') < fetchUid.indexOf('API.roomInfo'));
    assert.doesNotMatch(source, /master_url.*mid|mid.*master_url/i);
});

test('declares updateURL and downloadURL in the userscript metadata header', () => {
    const headerMatch = source.match(/^\/\/ ==UserScript==\r?\n([\s\S]*?)\r?\n\/\/ ==\/UserScript==/m);
    assert.ok(headerMatch, 'missing UserScript metadata block');
    const header = headerMatch[1];
    assert.match(
        header,
        /^\/\/ @updateURL    https:\/\/update\.srelm\.cn\/v1\/scripts\/bili-live-toolkit\/bili-live-toolkit\.meta\.js$/m,
    );
    assert.match(
        header,
        /^\/\/ @downloadURL  https:\/\/update\.srelm\.cn\/v1\/scripts\/bili-live-toolkit\/bili-live-toolkit\.user\.js$/m,
    );
    assert.match(header, /^\/\/ @version\s+\d+\.\d+\.\d+/m);
});
