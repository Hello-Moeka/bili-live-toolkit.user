const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'cache.db');
const TTL = 2592000;
let db;
let saveTimer = null;

function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try { fs.writeFileSync(dbPath, Buffer.from(db.export())); } catch (e) { console.error('写盘失败:', e.message); }
    }, 3000);
}

function flushSave() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try { fs.writeFileSync(dbPath, Buffer.from(db.export())); } catch (e) { console.error('写盘失败:', e.message); }
}

async function initDB() {
    const SQL = await initSqlJs();
    if (fs.existsSync(dbPath)) {
        const buf = fs.readFileSync(dbPath);
        db = new SQL.Database(buf);
    } else {
        db = new SQL.Database();
    }
    db.run(`CREATE TABLE IF NOT EXISTS anchor_cache (
        room_id   INTEGER PRIMARY KEY,
        signed    INTEGER NOT NULL,
        star      INTEGER NOT NULL,
        nickname  TEXT,
        updated   REAL NOT NULL
    )`);
    process.on('SIGINT', () => { flushSave(); process.exit(); });
    process.on('SIGTERM', () => { flushSave(); process.exit(); });
}

function getCache(roomId) {
    const stmt = db.prepare('SELECT * FROM anchor_cache WHERE room_id = ?');
    stmt.bind([roomId]);
    if (!stmt.step()) { stmt.free(); return null; }
    const row = stmt.getAsObject(); stmt.free();
    if ((Date.now() / 1000 - row.updated) >= TTL) {
        const del = db.prepare('DELETE FROM anchor_cache WHERE room_id = ?');
        del.bind([roomId]); del.step(); del.free();
        scheduleSave();
        return null;
    }
    return { signed: !!row.signed, star: !!row.star, nickname: row.nickname || undefined, updated: row.updated };
}

function setCache(data) {
    const stmt = db.prepare('INSERT OR REPLACE INTO anchor_cache (room_id, signed, star, nickname, updated) VALUES (?, ?, ?, ?, ?)');
    stmt.run([data.room_id, data.signed ? 1 : 0, data.star ? 1 : 0, data.nickname || null, Date.now() / 1000]);
    stmt.free();
    scheduleSave();
}

function getAllCache(page = 1, pageSize = 100, q = '') {
    const offset = (page - 1) * pageSize;
    const rows = [];
    const mapRow = r => ({
        room_id: r.room_id,
        nickname: r.nickname,
        signed: !!r.signed,
        star: !!r.star,
        updated: r.updated
    });
    const num = parseInt(q, 10);
    const numMatch = q !== '' && String(num) === String(q).trim();
    const like = `%${q}%`;
    let total;
    if (q) {
        const listSql = numMatch
            ? 'SELECT * FROM anchor_cache WHERE room_id = ? OR nickname LIKE ? ORDER BY updated DESC LIMIT ? OFFSET ?'
            : 'SELECT * FROM anchor_cache WHERE nickname LIKE ? ORDER BY updated DESC LIMIT ? OFFSET ?';
        const cntSql = numMatch
            ? 'SELECT COUNT(*) as count FROM anchor_cache WHERE room_id = ? OR nickname LIKE ?'
            : 'SELECT COUNT(*) as count FROM anchor_cache WHERE nickname LIKE ?';
        const stmt = db.prepare(listSql);
        if (numMatch) stmt.bind([num, like, pageSize, offset]);
        else stmt.bind([like, pageSize, offset]);
        while (stmt.step()) rows.push(mapRow(stmt.getAsObject()));
        stmt.free();
        const cnt = db.prepare(cntSql);
        if (numMatch) cnt.bind([num, like]);
        else cnt.bind([like]);
        if (cnt.step()) total = cnt.getAsObject().count;
        cnt.free();
    } else {
        const stmt = db.prepare('SELECT * FROM anchor_cache ORDER BY updated DESC LIMIT ? OFFSET ?');
        stmt.bind([pageSize, offset]);
        while (stmt.step()) rows.push(mapRow(stmt.getAsObject()));
        stmt.free();
        const cnt = db.prepare('SELECT COUNT(*) as count FROM anchor_cache');
        if (cnt.step()) total = cnt.getAsObject().count;
        cnt.free();
    }
    return { rows, total };
}

function getOldestRoomIds(limit) {
    // 排除 3 天内的记录（3*86400=259200 秒）
    const cutoff = Date.now() / 1000 - 259200;
    const stmt = db.prepare('SELECT room_id FROM anchor_cache WHERE updated < ? ORDER BY updated ASC LIMIT ?');
    stmt.bind([cutoff, limit]);
    const ids = [];
    while (stmt.step()) ids.push(stmt.getAsObject().room_id);
    stmt.free();
    return ids;
}

module.exports = { initDB, getCache, setCache, getAllCache, getOldestRoomIds };