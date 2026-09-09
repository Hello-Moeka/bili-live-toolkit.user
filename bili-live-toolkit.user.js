// ==UserScript==
// @name         主播信息查询合集
// @version      1.2.1
// @description  在B站直播页面显示主播签约/繁星状态，右侧信息栏，星光下单工具
// @author       An&Moeka
// @match        https://live.bilibili.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @run-at       document-end
// @license      Proprietary
// ==/UserScript==

(function() {
    'use strict';
    //=====================常量=====================
    const CARD_SELECTOR = `a.Item_card-item_vf59q,[class*="index_item"] a[href*="live.bilibili.com"],a[href*="live.bilibili.com/"]`;
    const API = {
        searchAnchor: 'https://api.live.bilibili.com/xlive/mcn-interface/v1/mcn_mng/SearchAnchor',
        createOrder: 'https://api.live.bilibili.com/xlive/mcn-interface/v1/union/createUnionOrder'
    };
    function pad(n){ return String(n).padStart(2,'0') }

    //=====================开关菜单=====================
    const SK='bs_';
    const SKEYS=['title','area','guard','enter','signStatus','orderPanel','autoScan'];
    const SLABELS=['标题','分区','舰长数','进房量','签约状态','下单面板','卡片查询'];
    let menuIds=[];
    function loadSet(){
        return Object.fromEntries(SKEYS.map(k=>[k,localStorage.getItem(SK+k)!=='0']));
    }
    function saveSet(k,v){localStorage.setItem(SK+k,v?'1':'0')}
    function buildMenu(){
        menuIds.forEach(i=>{try{GM_unregisterMenuCommand(i)}catch(e){}});
        menuIds=[];
        const s=loadSet();
        SKEYS.forEach((k,i)=>{
            menuIds.push(GM_registerMenuCommand(`${s[k]?'✅':'❌'} ${SLABELS[i]}`,()=>{
                const c=loadSet();c[k]=!c[k];saveSet(k,c[k]);buildMenu();
            }));
        });
        const cacheUrl=localStorage.getItem('bs_cacheServer')??'https://bilimcncache.srelm.cn/';
        menuIds.push(GM_registerMenuCommand(`${cacheUrl?'📡':'📴'} 缓存服务器`,()=>{
            const cur=localStorage.getItem('bs_cacheServer')??'https://bilimcncache.srelm.cn/';
            const url=prompt('缓存服务器地址（留空关闭）:',cur);
            if(url===null)return;
            localStorage.setItem('bs_cacheServer',url.trim());
            buildMenu();
        }));
        const cacheToken=localStorage.getItem('bs_cacheToken')??'3add93fdec4fbe55d8a5df0b90de8993';
        menuIds.push(GM_registerMenuCommand(`${cacheToken?'🔑':'🔒'} 缓存密钥`,()=>{
            const cur=localStorage.getItem('bs_cacheToken')??'3add93fdec4fbe55d8a5df0b90de8993';
            const token=prompt('缓存服务器密钥（留空不使用鉴权）:',cur);
            if(token===null)return;
            localStorage.setItem('bs_cacheToken',token.trim());
            buildMenu();
        }));
    }

    //=====================【签约繁星】=====================
    const style = document.createElement('style');
    style.textContent = `
        .anchor-status-container {
            display: block;
            margin-top:3px;
            line-height:1;
        }
        .anchor-status {
            display:inline-block;
            margin-right:5px;
            padding:2px 6px;
            border-radius:3px;
            font-size:12px;
            font-weight:bold;
            color:#fff;
        }
        .status-signed{background:#4CAF50}
        .status-unsigned{background:#FF5722}
        .status-star{background:#FFD700;color:#333}
        .status-normal{background:#757575}
        .anchor-cache-info{background:#E0E0E0;color:#666;font-weight:normal;font-size:11px}
    `;
    document.head.appendChild(style);

    // 通用工具
    function getRoomIdFromUrl(url){
        const m = url.match(/live\.bilibili\.com\/(\d+)/);
        return m ? m[1] : null;
    }
    function getPageRoomId(){
        const m = location.pathname.match(/\/(\d+)\/?$/);
        return m ? m[1] : null;
    }
    function isMainLivePage(){
        return /^\/\d+\/?$/.test(location.pathname);
    }

    // 获取主播签约繁星（缓存优先）
    function formatCacheDays(ts){
        if(!ts)return"今天";
        const d=Math.floor((Date.now()/1000-ts)/86400);
        return d<=0?"今天":`${d}天前`;
    }
    function authHeaders(){
        const tk=localStorage.getItem("bs_cacheToken")??"3add93fdec4fbe55d8a5df0b90de8993";
        return tk?{"Authorization":"Bearer "+tk}:{};
    }
    // 内存级 Promise 去重：同一 room_id 的并发 fetchAnchor 共享同一个 Promise，只发一次请求
    const inflightFetches = new Map(); // room_id -> Promise
    async function fetchAnchor(rid){
        if(inflightFetches.has(rid)){
            return inflightFetches.get(rid);
        }
        const p = _doFetchAnchor(rid).finally(()=>{
            inflightFetches.delete(rid);
        });
        inflightFetches.set(rid, p);
        return p;
    }
    async function _doFetchAnchor(rid){
        const cs=(localStorage.getItem("bs_cacheServer")??"https://bilimcncache.srelm.cn/").replace(/\/+$/,'');
        if(cs){
            try{
                let cr=await gmReq(`${cs}/api/anchor?rid=${rid}`);
                if(cr&&cr.code===0&&cr.data){
                    // 校验缓存数据完整性，异常则落回 B站API
                    if(typeof cr.data.signed==='boolean'||typeof cr.data.signed==='number'){
                        return{...cr.data,cachedDays:formatCacheDays(cr.updated)};
                    }
                }
            }catch(e){}
        }
        let info=await new Promise(res=>{
            GM_xmlhttpRequest({
                url:`${API.searchAnchor}?search_type=3&search=${rid}`,
                method:"GET",timeout:3000,
                onload(r){
                    try{
                        let d=JSON.parse(r.responseText);
                        if(d.code===0&&d.data?.items?.length>0){
                            let item=d.data.items[0];
                            res({signed:!!item.is_signed,star:item.is_star_anchor===1})
                        }else res({signed:null,star:null})
                    }catch{res({signed:null,star:null})}
                },
                onerror(){res({signed:null,star:null})}
            })
        });
        if(info.signed!==null&&cs){
            GM_xmlhttpRequest({url:`${cs}/api/anchor`,method:"POST",headers:Object.assign({"Content-Type":"application/json"},authHeaders()),data:JSON.stringify({room_id:Number(rid),signed:info.signed?1:0,star:info.star?1:0}),timeout:3000,onload(){},onerror(){}});
        }
        return info;
    }
    function gmReq(url){
        return new Promise((resolve,reject)=>{
            GM_xmlhttpRequest({url,method:"GET",timeout:3000,responseType:"json",headers:authHeaders(),onload(r){resolve(r.response)},onerror(){reject()}});
        })
    }

    //==================列表卡片标签==================
    const processed = new Set();
    const retryMap = new Map();    // rid -> {count,lastAt}  B站API失败
    const domPending = new Map();  // rid -> {count,lastAt}  DOM未就绪

    // 指数退避冷却：count 越大间隔越长，封顶 cap
    function cooldownOf(map, rid, base, cap){
        const r=map.get(rid);
        if(!r)return 0;
        return Math.min(base * 2 ** r.count, cap);
    }
    function bumpCooldown(map, rid){
        const r=map.get(rid)||{count:0,lastAt:0};
        r.count++; r.lastAt=Date.now();
        map.set(rid,r);
    }
    // 通用：检查是否过了冷却期，过了就清理 processed 允许重试并 bump 计数
    function maybeRetry(map, rid, base, cap){
        const cd=cooldownOf(map,rid,base,cap);
        if(Date.now() - (map.get(rid)?.lastAt||0) > cd){
            processed.delete(rid);
            bumpCooldown(map,rid);
        }
    }

    function addProcessed(rid){
        if(processed.size >= 500){processed.clear();retryMap.clear();domPending.clear()}
        processed.add(rid);
    }
    async function handleCard(card){
        let a = card.querySelector('a[href*="live.bilibili.com/"]')||(card.tagName==='A'?card:null);
        if(!a||!a.href)return;
        let rid=getRoomIdFromUrl(a.href);
        if(!rid||processed.has(rid))return;
        if(card.querySelector(".anchor-status-container")){addProcessed(rid);return}
        processed.add(rid);
        let info=await fetchAnchor(rid);
        if(info.signed===null){
            // 指数退避：1s→2s→4s...封顶 30s，持续重试无上限
            maybeRetry(retryMap,rid,1000,30000);
            return;
        }
        retryMap.delete(rid);

        let nameDom=card.querySelector('[class*="nickName"],.Item_nickName_KO2QE,.user-name,.name');
        if(!nameDom){
            // DOM 未就绪：500ms→1s→2s...封顶 15s，持续重试
            maybeRetry(domPending,rid,500,15000);
            return;
        }
        let wrap=document.createElement("div");
        wrap.className="anchor-status-container";

        let tag1=document.createElement("span");
        tag1.className=`anchor-status ${info.signed?'status-signed':'status-unsigned'}`;
        tag1.textContent=info.signed?"已签约":"未签约";

        let tag2=document.createElement("span");
        tag2.className=`anchor-status ${info.star?'status-star':'status-normal'}`;
        tag2.textContent=info.star?"繁星":"普通";

        if(info.cachedDays!==undefined){
            let tag3=document.createElement("span");
            tag3.className="anchor-status anchor-cache-info";
            tag3.textContent="缓存 "+info.cachedDays;
            wrap.append(tag3);
        }
        wrap.append(tag1,tag2);
        let insertTarget = nameDom.parentElement;
        if (insertTarget && insertTarget.parentElement) {
            insertTarget = insertTarget.parentElement;
        }
        if(!insertTarget){
            // 结构异常：同 DOM 未就绪策略
            maybeRetry(domPending,rid,500,15000);
            return;
        }
        insertTarget.appendChild(wrap);
    }

    async function scanAllCard(){
        if(!loadSet().autoScan)return;
        if(scanning)return;  // 防并发：正在跑就跳过
        scanning=true;
        try{
            const cards = document.querySelectorAll(CARD_SELECTOR);
            for (const card of cards) {
                await handleCard(card);
                await new Promise(r => setTimeout(r, 1 + Math.random() * 2));
            }
        }finally{
            scanning=false;
        }
    }
    let scanning=false;

    // 监听DOM刷新（防抖500ms）
    let scanTimer;
    const obs=new MutationObserver(()=>{
        clearTimeout(scanTimer);
        scanTimer=setTimeout(scanAllCard,500);
    });
    obs.observe(document.body,{childList:true,subtree:true});

    //==================直播间右侧信息==================
    function getLivePageInfo(){
        let scripts=document.querySelectorAll("script");
        let area=null,pArea=null,title=null,guard=null,enter=null;
        const matchFirstNumber=(source,regexList)=>{
            for(const re of regexList){
                const m=source.match(re);
                if(m)return m[1];
            }
            return null;
        }
        for(let s of scripts){
            let t=s.textContent;
            if(title===null){
                title=t.match(/"title":"([^"]+)"/)?.[1] ?? title;
            }
            if(area===null){
                area=t.match(/"area_name":"([^"]+)"/)?.[1] ?? area;
            }
            if(pArea===null){
                pArea=t.match(/"parent_area_name":"([^"]+)"/)?.[1] ?? pArea;
            }
            if(guard===null){
                guard=t.match(/"guard_info"[\s\S]*?"count":(\d+)/)?.[1] ?? guard;
            }
            if(enter===null){
                enter=matchFirstNumber(t,[
                    /"enter_room_count"\s*:\s*"?(\d+)"?/,
                    /"enter_room_cnt"\s*:\s*"?(\d+)"?/,
                    /"enter_room_num"\s*:\s*"?(\d+)"?/,
                    /"enterRoomCount"\s*:\s*"?(\d+)"?/,
                    /"enterRoomCnt"\s*:\s*"?(\d+)"?/,
                    /"enterRoomNum"\s*:\s*"?(\d+)"?/,
                    /"enter_room"[\s\S]{0,120}?"count"\s*:\s*"?(\d+)"?/
                ]) ?? enter;
            }

            // 尽量让字段在同一轮扫描中被补齐
            if(area&&pArea&&title&&(guard!==null||enter!==null))break;
        }
        if(area&&pArea&&title)return({area,pArea,title,guard,enter})
        return null;
    }

    function waitRightModule(){
        return new Promise((res,rej)=>{
            let t=setInterval(()=>{
                let box=document.querySelector(".right-dynamic-modules");
                if(box&&box.firstElementChild){clearInterval(t);res(box)}
            },400);
            setTimeout(()=>{clearInterval(t);rej()},8000);
        })
    }

    async function initRoomRight(){
        let rid=getPageRoomId();
        let pageInfo=getLivePageInfo();
        if(!rid||!pageInfo)return;
        let [anchor,rightBox]=await Promise.all([
            fetchAnchor(rid),
            waitRightModule().catch(()=>null)
        ]);
        if(!rightBox||rightBox.querySelector(".right-info-row"))return;

        let div=document.createElement("div");
        div.className="right-info-row";
        div.style.cssText=`display:flex;flex-direction:column;gap:4px;padding:6px 12px;font-size:12px;color:#808080;`;

        const set=loadSet();
        let sTxt="",stTxt="";
        if(anchor.signed!==null&&set.signStatus){
            sTxt=`<span style="color:#808080;font-weight:bold">${anchor.signed?'已签约':'未签约'}</span>`;
        }
        if(anchor.star!==null&&set.signStatus){
            stTxt=`<span style="color:#808080;font-weight:bold">${anchor.star?'繁星':'普通'}</span>`;
        }

        let line1=[],line2=[];
        if(set.title&&pageInfo.title)line1.push(`<span style="color:#808080;font-weight:bold">标题</span>${pageInfo.title}`);
        if(set.guard)line1.push(`<span style="color:#808080;font-weight:bold">舰长</span>${pageInfo.guard||0}`);
        if(set.enter)line1.push(`<span style="color:#808080;font-weight:bold">进房量</span>${pageInfo.enter||0}`);
        if(set.area)line2.push(`<span style="color:#808080;font-weight:bold">分区</span>${pageInfo.pArea}-${pageInfo.area}`);
        if(sTxt)line2.push(sTxt);
        if(stTxt)line2.push(stTxt);
        if(anchor.cachedDays!==undefined)line2.push(`<span style="color:#999;font-weight:normal">缓存${anchor.cachedDays}</span>`);

        div.innerHTML=`
            ${line1.length?`<div style="display:flex;align-items:center;gap:6px;white-space:nowrap;">${line1.join("<span style='color:#808080'>|</span>")}</div>`:''}
            ${line2.length?`<div style="display:flex;align-items:center;gap:6px;white-space:nowrap;">${line2.join("<span style='color:#808080'>|</span>")}</div>`:''}
        `;
        if(!div.innerHTML.trim())return;
        rightBox.insertBefore(div,rightBox.firstChild);
    }

    //=====================【星光下单】=====================

    function getCsrf() {
        return document.cookie.match(/bili_jct=([^;]+)/)?.[1];
    }

    function formatDate(date, sep){
        return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`.replace('T',sep);
    }
    function formatBiliTime(date){ return formatDate(date,' ').replace(/-/g,'/') }
    function formatLocalTime(date){ return formatDate(date,'T') }
    function getDefaultTime(){
        const d=new Date();
        d.setMinutes(d.getMinutes()+5);
        return formatLocalTime(d);
    }

    function createPanel() {
        if (document.getElementById("starToolWrap")) return;
        const wrap = document.createElement('div');
        wrap.id = "starToolWrap";
        wrap.style.cssText = `position:fixed;bottom:20px;right:20px;width:160px;background:#fff;border-radius:12px;z-index:999999;font-size:12px;box-shadow:0 1px 3px rgba(0,0,0,0.08),0 6px 16px rgba(0,0,0,0.12);`;
        wrap.innerHTML = `
            <div id="toolHeader" style="padding:6px 8px;cursor:move;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E6E0E2;color:#1A1C1E;">
                <span style="font-weight:600;font-size:12px;">✨ 下单</span>
                <span id="foldText" style="cursor:pointer;font-size:11px;color:#44474E;">收起</span>
            </div>
            <div id="toolContent" style="padding:6px;">
                <div style="margin-bottom:6px;font-size:11px;color:#44474E;">房间ID <span style="color:#00668B;font-weight:600;">${getPageRoomId()||'获取失败'}</span></div>
                <div style="margin-bottom:6px;">
                    <label style="display:block;font-size:10px;color:#44474E;margin-bottom:2px;">星光数量</label>
                    <input type="number" id="star-coin" placeholder="20" value="20" min="10" style="width:100%;padding:4px 6px;border:1px solid #C6C7C7;border-radius:4px;font-size:11px;box-sizing:border-box;outline:none;">
                </div>
                <div style="margin-bottom:8px;">
                    <label style="display:block;font-size:10px;color:#44474E;margin-bottom:2px;">开始时间</label>
                    <input type="datetime-local" id="star-time" style="width:100%;padding:4px 6px;border:1px solid #C6C7C7;border-radius:4px;font-size:11px;box-sizing:border-box;outline:none;">
                </div>
                <button id="create-order" style="width:100%;height:28px;background:#00668B;color:#fff;border:none;border-radius:10px;cursor:pointer;font-size:12px;font-weight:500;">下单</button>
                <div id="result" style="margin-top:6px;max-height:80px;overflow-y:auto;white-space:pre-wrap;font-size:10px;background:#C6E7FF;border-radius:8px;padding:4px 6px;color:#001E31;line-height:1.4;"></div>
            </div>
        `;
        document.body.appendChild(wrap);
        document.getElementById('star-time').value = getDefaultTime();

        const sc=document.getElementById('star-coin'), st=document.getElementById('star-time');
        const focusIn=()=>{sc.style.border='2px solid #00668B';sc.style.padding='3px 5px'};
        const focusOut=()=>{sc.style.border='1px solid #C6C7C7';sc.style.padding='4px 6px'};
        sc.addEventListener('focus',focusIn);sc.addEventListener('blur',focusOut);
        const tFocusIn=()=>{st.style.border='2px solid #00668B';st.style.padding='3px 5px'};
        const tFocusOut=()=>{st.style.border='1px solid #C6C7C7';st.style.padding='4px 6px'};
        st.addEventListener('focus',tFocusIn);st.addEventListener('blur',tFocusOut);

        const orderBtn=document.getElementById('create-order');
        orderBtn.addEventListener('mouseover',()=>orderBtn.style.opacity='0.85');
        orderBtn.addEventListener('mouseout',()=>orderBtn.style.opacity='1');

        const header = document.getElementById('toolHeader');
        let dragStartX, dragStartY, startLeft, startTop, isDrag = false, hasMove = false;
        header.onmousedown = (e) => {
            e.preventDefault();
            isDrag = true; hasMove = false;
            dragStartX = e.clientX; dragStartY = e.clientY;
            const rect = wrap.getBoundingClientRect();
            wrap.style.right = 'auto'; wrap.style.bottom = 'auto';
            startLeft = rect.left; startTop = rect.top;
            wrap.style.left = startLeft + 'px'; wrap.style.top = startTop + 'px';
            const onMove = (ev) => {
                if (!isDrag) return; hasMove = true;
                wrap.style.left = (startLeft + ev.clientX - dragStartX) + 'px';
                wrap.style.top = (startTop + ev.clientY - dragStartY) + 'px';
            };
            const onUp = () => {
                isDrag = false;
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };

        const content = document.getElementById('toolContent');
        const foldTxt = document.getElementById('foldText');
        let fold = false;
        header.onclick = () => {
            if (hasMove) return;
            fold = !fold;
            content.style.display = fold ? 'none' : 'block';
            foldTxt.textContent = fold ? '展开' : '收起';
            wrap.style.width = fold ? '60px' : '160px';
        };
    }

    function log(text) {
        const el = document.getElementById('result');
        if (el) el.textContent = text + '\n' + el.textContent;
    }

    function createOrder() {
        const btn = document.getElementById('create-order');
        if (btn.dataset.processing) return;
        const rid = getPageRoomId();
        const coin = document.getElementById('star-coin').value.trim();
        const timeVal = document.getElementById('star-time').value;
        if (!rid) return log('❌ 获取房间号失败');
        if (!coin || isNaN(coin) || Number(coin) < 10) return log('❌ 星光数量无效，最少10');
        if (!timeVal) return log('❌ 请选择开始时间');
        const csrf = getCsrf();
        if (!csrf) return log('❌ 未登录，请先登录B站');
        const startTime = formatBiliTime(new Date(timeVal));
        btn.dataset.processing = '1';
        btn.textContent = '下单中...';
        btn.disabled = true;
        btn.style.opacity = '0.6';
        GM_xmlhttpRequest({
            url: API.createOrder,
            method: 'POST',
            headers: {
                Referer: 'https://live.bilibili.com/',
                Origin: 'https://live.bilibili.com',
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            data: `room_id=${rid}&coin=${coin}&start_time=${startTime}&csrf_token=${csrf}&csrf=${csrf}`,
            withCredentials: true,
            onload: (res) => {
                btn.dataset.processing = '';
                btn.textContent = '创建订单';
                btn.disabled = false;
                btn.style.opacity = '1';
                try {
                    const json = JSON.parse(res.responseText.trim());
                    if (json.code === 0) {
                        log('✅ 下单成功');
                    } else if (String(json.message).includes('已有订单') || String(json.message).includes('重复') || String(json.message).includes('无法下单')) {
                        log('⚠️ 该房间已有进行中的订单');
                    } else {
                        log(`❌ ${json.message || '下单失败'}`);
                    }
                } catch {
                    log('❌ 服务器返回异常');
                }
            },
            onerror: () => {
                btn.dataset.processing = '';
                btn.textContent = '创建订单';
                btn.disabled = false;
                btn.style.opacity = '1';
                log('❌ 网络异常，请重试');
            }
        });
    }

    function bindBtn() {
        document.getElementById('create-order').onclick = createOrder;
    }

    //=====================统一初始化启动=====================
    function initPage(){
        scanAllCard();
        if(isMainLivePage()&&loadSet().orderPanel){
            const old=document.getElementById('starToolWrap');
            if(old)old.remove();
            createPanel();
            bindBtn();
        }
        if(getPageRoomId()) initRoomRight();
    }
    let lastPath=location.pathname;
    buildMenu();
    setTimeout(initPage,500);
    setInterval(()=>{
        scanAllCard();
        if(location.pathname!==lastPath){
            lastPath=location.pathname;
            initPage();
        }
    },3000);
})();