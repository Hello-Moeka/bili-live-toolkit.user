const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { initDB, getCache, setCache } = require('./db');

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
    if (!room_id) return res.status(400).json({ code: 400, message: '缺少房间ID' });
    try {
        setCache({ room_id: parseInt(room_id), signed: signed === true || signed === 1, star: star === true || star === 1, nickname });
        res.json({ code: 0, message: '已缓存' });
    } catch (e) {
        console.error('POST /api/anchor error:', e);
        res.status(500).json({ code: 500, message: '写入缓存失败' });
    }
});

initDB().then(() => {
    app.listen(PORT, () => {
        console.log(`缓存服务已启动 http://localhost:${PORT}`);
    });
});