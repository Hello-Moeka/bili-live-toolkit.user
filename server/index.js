const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { initDB, getCache, setCache, getAllCache, getOldestRoomIds } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3456;
const tokenPath = path.join(__dirname, 'token.txt');
let TOKEN;

if (fs.existsSync(tokenPath)) {
    TOKEN = fs.readFileSync(tokenPath, 'utf8').trim();
} else {
    TOKEN = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(tokenPath, TOKEN);
    console.log('已生成新密钥 token.txt');
}
console.log('Token:', TOKEN);

function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || authHeader !== `Bearer ${TOKEN}`) {
        return res.status(401).json({ code: 401, message: '未授权' });
    }
    next();
}

app.get('/api/anchor', authMiddleware, (req, res) => {
    const rid = parseInt(req.query.rid);
    if (!rid) return res.status(400).json({ code: 400, message: '缺少房间ID' });
    try {
        const cached = getCache(rid);
        if (cached) {
            res.json({ code: 0, data: { signed: cached.signed, star: cached.star, nickname: cached.nickname }, cached: true, updated: cached.updated });
        } else {
            res.status(404).json({ code: 404, message: '未缓存' });
        }
    } catch (e) {
        console.error('GET /api/anchor error:', e);
        res.status(500).json({ code: 500, message: '读取缓存失败' });
    }
});

app.post('/api/anchor', authMiddleware, (req, res) => {
    const { room_id, signed, star, nickname } = req.body;
    const rid = parseInt(room_id);
    if(!Number.isInteger(rid) || rid<=0) return res.status(400).json({ code: 400, message: '房间ID无效' });
    if(typeof nickname==='string' && nickname.length>50) return res.status(400).json({ code: 400, message: '昵称过长' });
    try {
        setCache({ room_id: rid, signed: signed === true || signed === 1, star: star === true || star === 1, nickname });
        res.json({ code: 0, message: '已缓存' });
    } catch (e) {
        console.error('POST /api/anchor error:', e);
        res.status(500).json({ code: 500, message: '写入缓存失败' });
    }
});

app.get('/api/cache/all', authMiddleware, (req, res) => {
    try {
        const rows = getAllCache();
        res.json({ code: 0, data: rows, total: rows.length });
    } catch (e) {
        console.error('GET /api/cache/all error:', e);
        res.status(500).json({ code: 500, message: '查询失败' });
    }
});

app.get('/admin', (req, res) => {
    res.send(`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>B站直播缓存管理</title><style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f5f5f5;color:#1a1c1e}
.header{background:#00668B;color:#fff;padding:16px 24px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.header h1{font-size:18px;font-weight:600;white-space:nowrap}
.header input{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.12);color:#fff;padding:6px 12px;border-radius:6px;font-size:13px;width:240px;outline:none}
.header input::placeholder{color:rgba(255,255,255,.5)}
.header button{background:#fff;color:#00668B;border:none;padding:6px 16px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer}
.header button:hover{opacity:.85}
.stats{display:flex;gap:20px;padding:12px 24px;background:#fff;border-bottom:1px solid #e0e0e0;flex-wrap:wrap}
.stats span{font-size:13px;color:#44474E}
.stats b{color:#00668B}
.filter{padding:8px 24px;background:#fff}
.filter input{width:100%;padding:6px 12px;border:1px solid #C6C7C7;border-radius:6px;font-size:13px;outline:none}
.filter input:focus{border-color:#00668B}
.table-wrap{overflow-x:auto;margin:0 24px 24px;background:#fff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.1)}
table{width:100%;border-collapse:collapse;font-size:13px}
th{background:#fafafa;padding:10px 14px;text-align:left;font-weight:600;color:#44474E;border-bottom:2px solid #e0e0e0;white-space:nowrap}
td{padding:8px 14px;border-bottom:1px solid #f0f0f0;color:#1a1c1e}
tr:hover td{background:#f0f7ff}
.tag{padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600;display:inline-block}
.tag-signed{background:#e8f5e9;color:#2e7d32}
.tag-unsigned{background:#fbe9e7;color:#c62828}
.tag-star{background:#fff8e1;color:#f9a825}
.tag-normal{background:#f5f5f5;color:#757575}
.placeholder{text-align:center;padding:60px 20px;color:#999;font-size:14px}
</style></head><body>
<div class="header"><h1>B站直播缓存管理</h1>
<input id="tokenInput" type="password" placeholder="输入密钥（Bearer Token）">
<button onclick="login()">登录</button>
</div>
<div id="stats" class="stats" style="display:none"></div>
<div id="filter" class="filter" style="display:none"><input id="search" type="text" placeholder="搜索 RoomID 或主播名..." oninput="render()"></div>
<div class="table-wrap"><div id="content" class="placeholder">请先输入密钥登录</div></div>
<script>
let data=[];
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function login(){
    const t=document.getElementById('tokenInput').value.trim();
    if(!t)return;
    sessionStorage.setItem('token',t);
    load();
}
function token(){return sessionStorage.getItem('token')||''}
function load(){
    if(!token())return;
    document.getElementById('content').innerHTML='<div class="placeholder">加载中...</div>';
    fetch('/api/cache/all',{headers:{Authorization:'Bearer '+token()}}).then(r=>{
        if(r.status===401){document.getElementById('content').innerHTML='<div class="placeholder">密钥无效</div>';return null}
        return r.json();
    }).then(r=>{
        if(!r||r.code!==0)return;
        data=r.data;
        document.getElementById('stats').style.display='';
        document.getElementById('filter').style.display='';
        const s=data.filter(d=>d.signed).length,st=data.filter(d=>d.star).length;
        document.getElementById('stats').innerHTML='<span>共 <b>'+data.length+'</b> 条</span><span>已签约 <b>'+s+'</b></span><span>繁星 <b>'+st+'</b></span>';
        render();
    });
}
function render(){
    if(!data.length)return;
    const q=document.getElementById('search').value.toLowerCase();
    const filtered=data.filter(d=>(d.room_id+'').includes(q)||(d.nickname||'').toLowerCase().includes(q));
    const rows=filtered.map(d=>{
        const up=new Date(d.updated*1000);
        const t=up.getFullYear()+'/'+String(up.getMonth()+1).padStart(2,'0')+'/'+String(up.getDate()).padStart(2,'0');
        return'<tr><td>'+esc(d.room_id)+'</td><td>'+esc(d.nickname||'-')+'</td><td><span class="tag '+(d.signed?'tag-signed':'tag-unsigned')+'">'+(d.signed?'已签约':'未签约')+'</span></td><td><span class="tag '+(d.star?'tag-star':'tag-normal')+'">'+(d.star?'繁星':'普通')+'</span></td><td>'+esc(t)+'</td></tr>';
    }).join('');
    document.getElementById('content').innerHTML='<table><thead><tr><th>RoomID</th><th>主播名</th><th>签约状态</th><th>繁星状态</th><th>更新时间</th></tr></thead><tbody>'+(rows||'<tr><td colspan="5" style="text-align:center;color:#999;padding:20px">无匹配结果</td></tr>')+'</tbody></table>';
}
if(token())load();
document.getElementById('tokenInput').addEventListener('keydown',e=>{if(e.key==='Enter')login()});
</script></body></html>`);
});

//=====================定时刷新最早缓存=====================
const BILI_API = 'https://api.live.bilibili.com/xlive/mcn-interface/v1/mcn_mng/SearchAnchor';
const cookiePath = path.join(__dirname, 'bili_cookie.txt');
const REFRESH_LIMIT = 500;
const REFRESH_INTERVAL = 500;  // 每条间隔 ms
const REFRESH_TIMEOUT = 3000;   // 单条超时 ms

function fetchBiliAnchor(roomId, cookie) {
    return new Promise((resolve) => {
        const url = `${BILI_API}?search_type=3&search=${roomId}`;
        const req = https.get(url, { headers: { Cookie: cookie }, timeout: REFRESH_TIMEOUT }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const d = JSON.parse(data);
                    if (d.code === 0 && d.data && d.data.items && d.data.items.length > 0) {
                        const item = d.data.items[0];
                        resolve({ signed: !!item.is_signed, star: item.is_star_anchor === 1, nickname: item.uname || null });
                    } else {
                        resolve(null);
                    }
                } catch (e) {
                    resolve(null);
                }
            });
        });
        req.on('timeout', () => { req.destroy(); resolve(null); });
        req.on('error', () => resolve(null));
    });
}

async function refreshOldestCache() {
    if (!fs.existsSync(cookiePath)) {
        console.warn('[刷新] bili_cookie.txt 不存在，跳过本次刷新');
        return;
    }
    const cookie = fs.readFileSync(cookiePath, 'utf8').trim();
    if (!cookie) {
        console.warn('[刷新] bili_cookie.txt 为空，跳过本次刷新');
        return;
    }
    const ids = getOldestRoomIds(REFRESH_LIMIT);
    if (ids.length === 0) {
        console.log('[刷新] 无缓存数据，跳过');
        return;
    }
    console.log(`[刷新] 开始刷新 ${ids.length} 条缓存（最早更新）`);
    let ok = 0, fail = 0;
    for (let i = 0; i < ids.length; i++) {
        const rid = ids[i];
        const info = await fetchBiliAnchor(rid, cookie);
        if (info) {
            setCache({ room_id: rid, signed: info.signed, star: info.star, nickname: info.nickname });
            ok++;
        } else {
            fail++;
        }
        if ((i + 1) % 50 === 0) console.log(`[刷新] 进度 ${i + 1}/${ids.length}（成功 ${ok} 失败 ${fail}）`);
        await new Promise(r => setTimeout(r, REFRESH_INTERVAL));
    }
    console.log(`[刷新] 完成：共 ${ids.length} 条，成功 ${ok}，失败 ${fail}`);
}

function scheduleRefresh() {
    const now = new Date();
    // UTC+8 当前时间
    const utc8 = new Date(now.getTime() + 8 * 3600 * 1000);
    // 目标 23:40 UTC+8
    const target = new Date(utc8);
    target.setHours(23, 40, 0, 0);
    if (utc8 >= target) target.setDate(target.getDate() + 1);  // 已过则明天
    const delay = target.getTime() - utc8.getTime();
    console.log(`[刷新] 已调度，下次触发：${target.toISOString().replace('T', ' ').slice(0, 19)} UTC+8`);
    setTimeout(() => {
        refreshOldestCache();
        setInterval(refreshOldestCache, 24 * 3600 * 1000);
    }, delay);
}

initDB().then(() => {
    app.listen(PORT, () => {
        console.log(`缓存服务已启动 http://localhost:${PORT}`);
        scheduleRefresh();
    });
});