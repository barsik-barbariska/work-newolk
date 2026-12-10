/* Учёт работы — приложение
   Версия: меняется здесь и в index.html (?v=...), иначе телефон возьмёт файл из кеша. */
(function(){
'use strict';
var VERSION='1.1.0';
var BUILD='10.12.2026';

/* ---------------- утилиты ---------------- */
var WEEK=['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
var WEEK_S=['вс','пн','вт','ср','чт','пт','сб'];
var MONTH=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];

function $(id){ return document.getElementById(id); }
function qsa(s,r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
function pad(n){ return n<10?'0'+n:''+n; }
function iso(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function parseIso(s){ var a=String(s).split('-'); return new Date(+a[0],+a[1]-1,+a[2]); }
function addDays(d,n){ var x=new Date(d.getFullYear(),d.getMonth(),d.getDate()); x.setDate(x.getDate()+n); return x; }
function todayISO(){ return iso(new Date()); }
function shortDate(s){ var a=String(s).split('-'); return a[2]+'.'+a[1]+'.'+a[0].slice(2); }
function fullDate(s){ var a=String(s).split('-'); return a[2]+'.'+a[1]+'.'+a[0]; }
function longDate(s){ var d=parseIso(s); return d.getDate()+' '+MONTH[d.getMonth()]+' '+d.getFullYear(); }
function dayLong(s){ var d=parseIso(s); return d.getDate()+' '+MONTH[d.getMonth()]+', '+WEEK[d.getDay()]; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function plural(n,a,b,c){ var n10=n%10,n100=n%100; if(n10===1&&n100!==11) return a; if(n10>=2&&n10<=4&&(n100<10||n100>=20)) return b; return c; }
function uid(p){ return p+Date.now().toString(36)+Math.random().toString(36).slice(2,5); }
function hexA(hex,a){
  hex=String(hex||'#888888').replace('#','');
  if(hex.length===3) hex=hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
  var r=parseInt(hex.slice(0,2),16),g=parseInt(hex.slice(2,4),16),b=parseInt(hex.slice(4,6),16);
  return 'rgba('+r+','+g+','+b+','+a+')';
}
function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }

/* ---------------- состояние ---------------- */
var S=null;
var DB=null, DBN='rabota-db', VER=1;
var UI={
  tab:'works',
  range:{from:'',to:''},
  statRange:{from:'',to:''},
  expRange:{from:'',to:''},
  sort:{key:'date',dir:-1},
  cat:'groups', catQ:'', openGroup:null,
  partId:null, partBack:'cat',
  expView:'timeline',
  sheet:null, pe:null
};

function monthStart(){ var n=new Date(); return iso(new Date(n.getFullYear(),n.getMonth(),1)); }
function defaultRange(){ return {from:monthStart(),to:todayISO()}; }

/* ---------------- база ---------------- */
function openDB(cb){
  if(!window.indexedDB){ cb(null); return; }
  var req;
  try{ req=indexedDB.open(DBN,VER); }catch(e){ cb(null); return; }
  req.onupgradeneeded=function(){
    var d=req.result;
    if(!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
    if(!d.objectStoreNames.contains('snap')) d.createObjectStore('snap');
  };
  req.onsuccess=function(){ DB=req.result; cb(DB); };
  req.onerror=function(){ cb(null); };
}
function dbGet(key,cb){
  if(!DB){ cb(null); return; }
  try{
    var r=DB.transaction('kv','readonly').objectStore('kv').get(key);
    r.onsuccess=function(){ cb(r.result||null); };
    r.onerror=function(){ cb(null); };
  }catch(e){ cb(null); }
}
function dbPut(obj){
  if(!DB) return;
  try{ DB.transaction('kv','readwrite').objectStore('kv').put(obj,'state'); }catch(e){}
}
function snapshot(){
  if(!DB) return;
  try{
    var day=todayISO();
    if(localStorage.getItem('rabota.snapDay')===day) return;
    DB.transaction('snap','readwrite').objectStore('snap').put(JSON.parse(JSON.stringify(S)),day);
    localStorage.setItem('rabota.snapDay',day);
    var tx=DB.transaction('snap','readwrite'), st=tx.objectStore('snap');
    var req=st.getAllKeys();
    req.onsuccess=function(){
      var keys=(req.result||[]).sort();
      while(keys.length>30){ st.delete(keys.shift()); }
    };
  }catch(e){}
}
var saveTimer=null;
function save(immediate){
  if(saveTimer){ clearTimeout(saveTimer); saveTimer=null; }
  function doSave(){
    S.updatedAt=Date.now();
    try{ localStorage.setItem('rabota.backup',JSON.stringify(S)); }catch(e){}
    dbPut(S); snapshot();
  }
  if(immediate) doSave(); else saveTimer=setTimeout(doSave,150);
}

/* ---------------- данные ---------------- */
function byId(a,id){ for(var i=0;i<a.length;i++){ if(a[i].id===id) return a[i]; } return null; }
function tagById(id){ return byId(S.tags,id); }
function partById(id){ return byId(S.parts,id); }
function stageById(id){ return byId(S.stages,id); }
function tagName(id){ var t=tagById(id); return t?t.name:'—'; }
function partName(id){ var p=partById(id); return p?p.name:'—'; }
function stageName(id){ var s=stageById(id); return s?s.name:'—'; }
function tagColor(id){ var t=tagById(id); return t?t.color:'#8E8E93'; }
function qtyOf(partId,tagId){
  var n=0;
  S.entries.forEach(function(e){ if(e.partId===partId && (!tagId||e.tagId===tagId)) n+=e.qty; });
  return n;
}
function entryCountFor(field,id){
  var n=0;
  S.entries.forEach(function(e){ if(e[field]===id) n++; });
  return n;
}
function entriesIn(r){
  return S.entries.filter(function(e){ return e.date>=r.from && e.date<=r.to; });
}
function sortEntries(list){
  var k=UI.sort.key,d=UI.sort.dir;
  return list.slice().sort(function(a,b){
    var va,vb;
    if(k==='qty'){ va=a.qty; vb=b.qty; }
    else if(k==='date'){ va=a.date; vb=b.date; }
    else if(k==='tag'){ va=tagName(a.tagId); vb=tagName(b.tagId); }
    else if(k==='part'){ va=partName(a.partId); vb=partName(b.partId); }
    else { va=stageName(a.stageId); vb=stageName(b.stageId); }
    if(va<vb) return -1*d;
    if(va>vb) return 1*d;
    return 0;
  });
}
function activeParts(){ return S.parts.filter(function(p){ return !p.archived; }); }
function usedTagIds(){
  var m={};
  S.parts.forEach(function(p){ (p.tags||[]).forEach(function(t){ m[t]=1; }); });
  S.entries.forEach(function(e){ m[e.tagId]=1; });
  return m;
}

/* ---------------- тема ---------------- */
var PAL={
  accent:['#0A7CFF','#34C759','#FF9500','#FF375F','#AF52DE','#30B0C7','#5E5CE6','#B25000','#8E8E93','#111318'],
  bg:['#FFFFFF','#F2F2F7','#EDEDF2','#F7F5EF','#EFF4EE','#EDF0F7','#151517','#0B0B0D','#000000'],
  card:['#FFFFFF','#F7F7FA','#ECECF1','#FFF9EC','#EDF6ED','#ECF0F8','#1C1C1E','#26262A','#2C2C2E'],
  text:['#0B0B0F','#1F1F24','#3A3A3C','#FFFFFF','#E8E8EA','#0E2A47','#12321F','#2B1B10']
};
var COLOR_LABEL={bg:'Фон приложения',card:'Фон блоков',accent:'Акцент',text:'Текст'};

function hex2rgb(h){
  h=String(h||'#888888').replace('#','');
  if(h.length===3) h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
  return [parseInt(h.slice(0,2),16)||0,parseInt(h.slice(2,4),16)||0,parseInt(h.slice(4,6),16)||0];
}
function rgb2hex(r,g,b){
  return '#'+[r,g,b].map(function(v){
    v=Math.max(0,Math.min(255,Math.round(v)));
    return (v<16?'0':'')+v.toString(16);
  }).join('');
}
function mix(a,b,t){
  var A=hex2rgb(a),B=hex2rgb(b);
  return rgb2hex(A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t);
}
function rgbaOf(hex,a){ var c=hex2rgb(hex); return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'; }
function lumOf(hex){ var c=hex2rgb(hex); return (0.299*c[0]+0.587*c[1]+0.114*c[2])/255; }

function isDark(){
  var t=(S&&S.settings.theme)||'system';
  if(t==='dark') return true;
  if(t==='light') return false;
  return !!(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);
}
function themeDefaults(){
  return isDark()
    ? {bg:'#000000',card:'#1C1C1E',text:'#FFFFFF',accent:'#0A84FF'}
    : {bg:'#F2F2F7',card:'#FFFFFF',text:'#0B0B0F',accent:'#0A7CFF'};
}
function customColors(){ return (S&&S.settings&&S.settings.colors)||{}; }
function effectiveColors(){
  var d=themeDefaults(),c=customColors();
  var bg=c.bg||d.bg;
  var text=c.text||(c.bg?(lumOf(bg)>0.55?'#0B0B0F':'#FFFFFF'):d.text);
  var card=c.card||(c.bg?(lumOf(bg)>0.55?mix(bg,'#FFFFFF',0.55):mix(bg,'#FFFFFF',0.07)):d.card);
  var accent=c.accent||d.accent;
  return {bg:bg,card:card,text:text,accent:accent};
}
function getColor(kind){ return effectiveColors()[kind]||'#888888'; }

function applyLook(){
  var e=effectiveColors(),dark=isDark();
  var bg=e.bg, card=e.card, text=e.text, accent=e.accent;
  var st=document.documentElement.style;
  st.setProperty('--bg',bg);
  st.setProperty('--card',card);
  st.setProperty('--text',text);
  st.setProperty('--text2',mix(text,bg,0.45));
  st.setProperty('--text3',mix(text,bg,0.72));
  st.setProperty('--fill',mix(card,text,0.07));
  st.setProperty('--sep',rgbaOf(text,dark?0.16:0.13));
  st.setProperty('--tabbg',rgbaOf(bg,0.94));
  st.setProperty('--page',mix(bg,text,0.07));
  st.setProperty('--accent',accent);
  st.setProperty('--accent-soft',rgbaOf(accent,dark?0.26:0.12));
  st.setProperty('--accent-ink',lumOf(accent)>0.62?'#0B0B0F':'#FFFFFF');
  var m=$('metaTheme'); if(m) m.setAttribute('content',bg);
}
function applyTheme(){
  document.documentElement.setAttribute('data-theme',isDark()?'dark':'light');
  applyLook();
  try{ localStorage.setItem('rabota.theme',(S&&S.settings.theme)||'system'); }catch(e){}
}
function applyAccent(){
  applyLook();
  try{ localStorage.setItem('rabota.accent',getColor('accent')); }catch(e){}
}

/* ---------------- демо-данные ---------------- */
function seed(){
  function D(n){ return iso(addDays(new Date(),-n)); }
  var st=[
    {id:'s1',name:'Токарная',desc:'Черновая и чистовая обточка, размеры по чертежу'},
    {id:'s2',name:'Фрезерная',desc:'Пазы, лыски, шпоночные канавки'},
    {id:'s3',name:'Шлифовальная',desc:'Шлифовка посадочных поверхностей, Ra 0,8'},
    {id:'s4',name:'Сверлильная',desc:'Отверстия по разметке или кондуктору'},
    {id:'s5',name:'Слесарная',desc:'Зачистка заусенцев, пригонка, опиловка'},
    {id:'s6',name:'Контроль',desc:'Замеры, ОТК, клеймение'},
    {id:'s7',name:'Пропитка',desc:'Пропитка лаком, сушка 4 часа'},
    {id:'s8',name:'Сборка',desc:'Сборка узла по спецификации'},
    {id:'s9',name:'Резка',desc:'Резка прутка или листа в размер'},
    {id:'s10',name:'Сушка',desc:'Сушка после пропитки в шкафу'}
  ];
  var tg=[
    {id:'t1',name:'Насос НЦ-32',color:'#0A7CFF'},
    {id:'t2',name:'Редуктор РМ-250',color:'#FF9500'},
    {id:'t3',name:'Электродвигатель АИР-80',color:'#34C759'},
    {id:'t4',name:'Клапан КР-15',color:'#AF52DE'}
  ];
  var pr=[
    {id:'p1',name:'Вал ротора',tags:['t1'],stages:['s1','s3','s6'],desc:'Сталь 40Х, диаметр 32, длина 260'},
    {id:'p2',name:'Корпус насоса',tags:['t1'],stages:['s2','s4','s6'],desc:'Алюминиевый сплав АК7, литьё'},
    {id:'p3',name:'Фланец',tags:['t1','t4'],stages:['s1','s4','s6'],desc:'Сталь 20, 6 отверстий диаметром 9'},
    {id:'p4',name:'Шестерня',tags:['t2'],stages:['s1','s3','s6'],desc:'Сталь 45, модуль 2,5, 24 зуба'},
    {id:'p5',name:'Крышка редуктора',tags:['t2'],stages:['s2','s5','s6'],desc:'Сплав АК12, герметичность по плоскости разъёма'},
    {id:'p6',name:'Щётка',tags:['t3'],stages:['s9','s4','s3','s7','s10','s8'],desc:'Электрографит, 20 на 40 на 10'}
  ];
  var en=[
    {id:'e1',date:D(0),tagId:'t3',partId:'p6',stageId:'s7',qty:10},
    {id:'e2',date:D(0),tagId:'t1',partId:'p1',stageId:'s1',qty:2},
    {id:'e3',date:D(0),tagId:'t1',partId:'p2',stageId:'s2',qty:1},
    {id:'e4',date:D(0),tagId:'t2',partId:'p4',stageId:'s3',qty:4},
    {id:'e5',date:D(1),tagId:'t3',partId:'p6',stageId:'s8',qty:7},
    {id:'e6',date:D(1),tagId:'t1',partId:'p1',stageId:'s6',qty:2},
    {id:'e7',date:D(2),tagId:'t1',partId:'p3',stageId:'s1',qty:5},
    {id:'e8',date:D(2),tagId:'t2',partId:'p5',stageId:'s2',qty:6},
    {id:'e9',date:D(3),tagId:'t4',partId:'p3',stageId:'s4',qty:5},
    {id:'e10',date:D(4),tagId:'t2',partId:'p4',stageId:'s1',qty:8},
    {id:'e11',date:D(6),tagId:'t1',partId:'p2',stageId:'s4',qty:3}
  ];
  return {v:1,tags:tg,stages:st,parts:pr,entries:en,settings:{theme:'system',accent:'#0A7CFF',colors:{}},demo:true,updatedAt:Date.now()};
}

/* ---------------- экраны ---------------- */
var SCREENS=['works','stats','cat','part','partedit','export','more'];
function go(name){
  if(SCREENS.indexOf(name)<0) return;
  qsa('.screen').forEach(function(s){ s.classList.toggle('on',s.id==='s-'+name); });
  var tabs=['works','stats','cat','more'];
  var tabFor={works:'works',stats:'stats',cat:'cat',more:'more',export:'more'};
  if(name==='part'||name==='partedit') tabFor[name]=UI.tab;
  var activeTab=tabFor[name]||UI.tab;
  qsa('.tab').forEach(function(b){ b.classList.toggle('on',b.getAttribute('data-tab')===activeTab); });
  var fab=$('fab');
  if(fab) fab.hidden=(name!=='works'&&name!=='cat');
  if(name==='works') renderWorks();
  if(name==='stats') renderStats();
  if(name==='cat') renderCat();
  if(name==='more') renderMore();
  if(name==='export') renderExport();
  if(tabs.indexOf(name)>=0) UI.tab=name;
  UI.screen=name;
}

/* ---------------- работы ---------------- */
var SORTS=[['date','Дата'],['tag','Тег'],['part','Деталь'],['stage','Этап'],['qty','Кол']];

function renderSorts(){
  var box=$('sortsWorks');
  box.innerHTML=SORTS.map(function(s){
    var on=UI.sort.key===s[0];
    return '<button class="sch'+(on?' on':'')+'" data-sort="'+s[0]+'">'+s[1]+(on?(UI.sort.dir<0?' ▾':' ▴'):'')+'</button>';
  }).join('');
}
function cardHTML(e,showDate){
  var t=tagById(e.tagId),p=partById(e.partId),s=stageById(e.stageId);
  var tn=t?t.name:'—', col=t?t.color:'#999999';
  return '<div class="ecard" data-entry="'+e.id+'">'
    +'<div class="ec-main"><div class="ec-name">'+esc(p?p.name:'—')+'</div>'
    +'<div class="ec-meta"><span class="sb">'+esc(s?s.name:'—')+'</span>'
    +'<span class="tag-chip" style="color:'+col+';background:'+hexA(col,0.15)+'">'+esc(tn)+'</span>'
    +(showDate?'<span class="ec-tag">'+shortDate(e.date)+'</span>':'')
    +'</div></div><div class="ec-qty">'+e.qty+'</div></div>';
}
function renderWorks(){
  $('wFromTxt').textContent=shortDate(UI.range.from);
  $('wToTxt').textContent=shortDate(UI.range.to);
  $('wFrom').value=UI.range.from;
  $('wTo').value=UI.range.to;
  renderSorts();
  var list=entriesIn(UI.range);
  var units=list.reduce(function(a,e){ return a+e.qty; },0);
  $('worksTotal').textContent=list.length+' '+plural(list.length,'запись','записи','записей')+' · '+units+' шт';
  if(!list.length){
    $('worksList').innerHTML='<div class="empty"><div class="empty-t">За этот период записей нет</div><div class="empty-s">Измените даты или добавьте запись кнопкой «+».</div></div>';
    return;
  }
  var items=sortEntries(list),html='';
  if(UI.sort.key==='date'){
    var byDay={},order=[];
    items.forEach(function(e){ if(!byDay[e.date]){byDay[e.date]=[];order.push(e.date);} byDay[e.date].push(e); });
    order.forEach(function(d){
      var arr=byDay[d],q=arr.reduce(function(a,x){return a+x.qty;},0);
      html+='<div class="dayhead"><b>'+dayLong(d)+'</b><span>'+arr.length+' зап. · '+q+' шт</span></div>';
      arr.forEach(function(e){ html+=cardHTML(e,false); });
    });
  } else {
    items.forEach(function(e){ html+=cardHTML(e,true); });
  }
  $('worksList').innerHTML=html;
}

/* ---------------- статистика ---------------- */
function renderStats(){
  $('sFromTxt').textContent=shortDate(UI.statRange.from);
  $('sToTxt').textContent=shortDate(UI.statRange.to);
  $('sFrom').value=UI.statRange.from;
  $('sTo').value=UI.statRange.to;
  var list=entriesIn(UI.statRange);
  if(!list.length){
    $('statsList').innerHTML='<div class="empty"><div class="empty-t">За этот период ничего нет</div><div class="empty-s">Измените даты вверху.</div></div>';
    return;
  }
  var byTag={},tagOrder=[];
  list.forEach(function(e){ if(!byTag[e.tagId]){byTag[e.tagId]=[];tagOrder.push(e.tagId);} byTag[e.tagId].push(e); });
  var html='';
  tagOrder.forEach(function(tid){
    var t=tagById(tid)||{name:'Без тега',color:'#999'};
    var byPart={},partOrder=[];
    byTag[tid].forEach(function(e){ if(!byPart[e.partId]){byPart[e.partId]=[];partOrder.push(e.partId);} byPart[e.partId].push(e); });
    var block='';
    partOrder.forEach(function(pid){
      var p=partById(pid)||{name:'—',stages:[]};
      var byStage={};
      byPart[pid].forEach(function(e){ byStage[e.stageId]=(byStage[e.stageId]||0)+e.qty; });
      var route=(p.stages||[]).slice();
      Object.keys(byStage).forEach(function(sid){ if(route.indexOf(sid)<0) route.push(sid); });
      var rows=[];
      route.forEach(function(sid){
        var q=byStage[sid]||0;
        if(!q) return;
        var nextQ=0;
        for(var i=route.indexOf(sid)+1;i<route.length;i++){ if(byStage[route[i]]){ nextQ=byStage[route[i]]; break; } }
        var rest=Math.max(0,q-nextQ);
        rows.push({sid:sid,q:rest,last:(sid===route[route.length-1])});
      });
      if(!rows.length) return;
      block+='<div class="statcard"><div class="spart">'+esc(p.name)+'</div>';
      rows.forEach(function(r){
        block+='<div class="sline"><span class="sn">'+esc(stageName(r.sid))+'</span><span class="sd"></span>'
          +'<span class="sv'+(r.q===0?' zero':'')+'">'+r.q+'</span>'+(r.last?'<span class="ok">✓</span>':'')+'</div>';
      });
      block+='</div>';
    });
    if(block) html+='<div class="sechead"><span class="dot" style="background:'+t.color+'"></span>'+esc(t.name)+'</div>'+block;
  });
  $('statsList').innerHTML=html||'<div class="empty"><div class="empty-t">Пусто</div></div>';
}

/* ---------------- каталог ---------------- */
function renderCat(){
  var q=UI.catQ.toLowerCase();
  qsa('#catSeg .seg-item').forEach(function(b){ b.classList.toggle('on',b.getAttribute('data-cat')===UI.cat); });
  var html='';
  if(UI.cat==='groups'){
    var any=false;
    S.tags.forEach(function(t){
      var parts=activeParts().filter(function(p){ return p.tags.indexOf(t.id)>=0; });
      if(q && t.name.toLowerCase().indexOf(q)<0) return;
      any=true;
      var open=UI.openGroup===t.id;
      html+='<div class="gcard"><div class="ghead" data-group="'+t.id+'">'
        +'<span class="dot" style="background:'+t.color+'"></span>'
        +'<div class="grow"><div class="gtitle" style="color:'+t.color+'">'+esc(t.name)+'</div>'
        +'<div class="gsub">'+parts.length+' '+plural(parts.length,'деталь','детали','деталей')+'</div></div>'
        +'<span class="chev" style="transform:rotate('+(open?90:0)+'deg);transition:.2s">›</span></div>';
      if(open){
        html+='<div class="gbody">';
        if(!parts.length) html+='<div class="grow2"><span style="color:var(--text2)">Деталей пока нет</span></div>';
        parts.forEach(function(p){
          html+='<div class="grow2" data-part="'+p.id+'"><span>'+esc(p.name)+'</span><span class="n">'+qtyOf(p.id,t.id)+' шт</span></div>';
        });
        html+='</div>';
      }
      html+='</div>';
    });
    if(!any) html='<div class="empty"><div class="empty-t">Групп не найдено</div></div>';
  } else if(UI.cat==='parts'){
    var ps=S.parts.filter(function(p){ return !q || p.name.toLowerCase().indexOf(q)>=0; });
    html+='<div class="card">';
    if(!ps.length) html+='<div class="row" style="color:var(--text2)">Ничего не найдено</div>';
    ps.forEach(function(p){
      var tags=p.tags.map(function(id){ var t=tagById(id); return t?'<span class="tagpill" style="color:'+t.color+';background:'+hexA(t.color,.14)+'">'+esc(t.name)+'</span>':''; }).join(' ');
      html+='<div class="row'+(p.archived?' arch':'')+'" data-part="'+p.id+'"><div class="grow"><div style="font-weight:700">'+esc(p.name)
        +(p.archived?' <span style="font-size:10px;color:var(--text2);font-weight:600">в архиве</span>':'')+'</div>'
        +'<div class="sub" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:5px">'+tags+'</div></div>'
        +'<span class="qty-n">'+qtyOf(p.id)+'</span><span class="chev">›</span></div>';
    });
    html+='</div>';
  } else if(UI.cat==='tags'){
    var tgs=S.tags.filter(function(t){ return !q || t.name.toLowerCase().indexOf(q)>=0; });
    html+='<div class="card">';
    if(!tgs.length) html+='<div class="row" style="color:var(--text2)">Тегов нет</div>';
    tgs.forEach(function(t){
      var n=S.parts.filter(function(p){ return p.tags.indexOf(t.id)>=0 && !p.archived; }).length;
      html+='<div class="row" data-tagedit="'+t.id+'"><span class="csw" style="background:'+t.color+'"></span>'
        +'<div class="grow"><div style="font-weight:700;color:'+t.color+'">'+esc(t.name)+'</div>'
        +'<div class="sub">'+n+' '+plural(n,'деталь','детали','деталей')+'</div></div>'
        +'<span class="chev">›</span></div>';
    });
    html+='</div>';
  } else {
    var ss=S.stages.filter(function(s){ return !q || s.name.toLowerCase().indexOf(q)>=0; });
    html+='<div class="card">';
    if(!ss.length) html+='<div class="row" style="color:var(--text2)">Ничего не найдено</div>';
    ss.forEach(function(s){
      html+='<div class="row" data-stage="'+s.id+'"><div class="grow"><div style="font-weight:700">'+esc(s.name)+'</div>'
        +'<div class="sub">'+esc(s.desc||'без описания')+'</div></div><span class="qty-n">'+entryCountFor('stageId',s.id)+'</span></div>';
    });
    html+='</div>';
  }
  $('catList').innerHTML=html;
}

/* ---------------- карточка детали ---------------- */
function openPart(id,back){
  UI.partId=id; UI.partBack=back||UI.tab||'cat';
  renderPart(); go('part');
}
function renderPart(){
  var p=partById(UI.partId);
  if(!p){ go('cat'); return; }
  $('partTitle').textContent=p.name;
  var tags=p.tags.map(function(id){ var t=tagById(id); return t?'<span class="tagpill" style="color:'+t.color+';background:'+hexA(t.color,.14)+'">'+esc(t.name)+'</span>':''; }).join('');
  var html='';
  if(p.archived) html+='<div class="hint" style="margin-top:0">Деталь в архиве: в выборе не участвует, записи сохранены.</div>';
  html+='<div class="pmeta">'+tags+'</div>';
  html+='<div class="pdesc"><div class="dl">Описание</div><div class="dt">'+esc(p.desc||'—')+'</div></div>';
  html+='<div class="sechead">Этапы<span class="act" data-add-stage="1">+ добавить</span></div><div class="card">';
  if(!p.stages.length) html+='<div class="row" style="color:var(--text2)">Этапы не заданы</div>';
  p.stages.forEach(function(sid,i){
    var s=stageById(sid); if(!s) return;
    html+='<div class="p-stage" data-open-stage="'+sid+'"><span class="pnum">'+(i+1)+'</span>'
      +'<div style="flex:1;min-width:0"><div class="pstage-n">'+esc(s.name)+'</div>'
      +'<div class="pstage-d">'+esc(s.desc||'без описания')+'</div></div>'
      +'<span class="chev">›</span></div>';
  });
  html+='</div>';
  var n=entryCountFor('partId',p.id);
  html+='<p class="foot">Записей по детали: '+n+'</p>';
  $('partBody').innerHTML=html;
}

/* ---------------- редактирование детали ---------------- */
function openPartEdit(id){
  var p=id?partById(id):null;
  UI.pe=p?{id:p.id,name:p.name,desc:p.desc,tags:p.tags.slice(),stages:p.stages.slice()}:{id:null,name:'',desc:'',tags:[],stages:[]};
  renderPartEdit(); go('partedit');
}
var PE_RENDERED=null;
function syncPe(){
  if(UI.screen!=='partedit'||!UI.pe) return;
  if(PE_RENDERED!==(UI.pe.id||'new')) return;
  var n=$('peName'), d=$('peDesc');
  if(n) UI.pe.name=n.value;
  if(d) UI.pe.desc=d.value;
}

function renderPartEdit(){
  syncPe();
  var pe=UI.pe;
  var isNew=!pe.id;
  $('peTitle').textContent=isNew?'Новая деталь':'Изменить';
  var tags=S.tags.map(function(t){
    var on=pe.tags.indexOf(t.id)>=0;
    return '<button class="tchip'+(on?' on':'')+'" data-ptag="'+t.id+'" style="--c:'+t.color+';color:'+t.color+(on?';background:'+hexA(t.color,0.18):'')+'">'+esc(t.name)+'</button>';
  }).join('')+'<button class="tchip add" data-ptag-new="1">+ тег</button>';
  var stages=pe.stages.map(function(sid,i){
    var s=stageById(sid); if(!s) return '';
    return '<div class="row" data-pe-stage="'+sid+'"><span class="pnum">'+(i+1)+'</span>'
      +'<div class="grow"><div style="font-weight:700">'+esc(s.name)+'</div><div class="sub">'+esc(s.desc||'')+'</div></div>'
      +'<button class="close" data-pe-stagedel="'+sid+'">✕</button></div>';
  }).join('');
  var html=''
    +'<div style="padding:6px 12px 0">'
    +'<div class="field"><div class="lbl">Название</div><input class="input" id="peName" value="'+esc(pe.name)+'" placeholder="Например, Вал ротора" autocomplete="off"></div>'
    +'<div class="field"><div class="lbl">Описание</div><textarea class="input" id="peDesc" placeholder="Материал, размеры, номер чертежа">'+esc(pe.desc)+'</textarea></div>'
    +'<div class="field"><div class="lbl">Теги</div><div class="chips" id="peTags">'+tags+'</div></div>'
    +'</div>'
    +'<div class="sechead">Этапы<span class="act" data-pe-addstage="1">+ добавить</span></div>'
    +'<div class="card">'+(stages||'<div class="row" style="color:var(--text2)">Этапы не заданы</div>')+'</div>'
    +'<div style="padding:4px 12px 0">'
    +'<button class="primary" id="peSave">Сохранить</button>'
    +'<button class="ghost" id="peCancel" style="width:100%;margin-top:8px">Отмена</button>'
    +(!isNew?'<button class="danger-soft" id="peDelete" style="margin-top:14px">Удалить деталь</button>':'')
    +'</div>';
  $('peBody').innerHTML=html;
  PE_RENDERED=UI.pe.id||'new';
}

/* ---------------- выгрузка ---------------- */
function renderExport(){
  $('eFromTxt').textContent=shortDate(UI.expRange.from);
  $('eToTxt').textContent=shortDate(UI.expRange.to);
  $('eFrom').value=UI.expRange.from;
  $('eTo').value=UI.expRange.to;
  qsa('#expSeg .seg-item').forEach(function(b){ b.classList.toggle('on',b.getAttribute('data-exp')===UI.expView); });
  var list=sortEntries(entriesIn(UI.expRange));
  var units=list.reduce(function(a,e){ return a+e.qty; },0);
  $('expTotal').textContent=list.length+' '+plural(list.length,'запись','записи','записей')+' · '+units+' шт';
  if(!list.length){
    $('expList').innerHTML='<div class="empty"><div class="empty-t">За этот период пусто</div></div>';
    return;
  }
  var html='<div class="exp-preview">';
  if(UI.expView==='timeline'){
    list.forEach(function(e){
      var t=tagById(e.tagId),p=partById(e.partId),s=stageById(e.stageId);
      html+='<div class="tl-row"><div class="tl-date">'+shortDate(e.date)+'</div>'
        +'<div class="tl-body"><div class="tl-nm">'+esc(p?p.name:'—')+'</div>'
        +'<div class="ec-meta"><span class="sb">'+esc(s?s.name:'—')+'</span><span class="ec-tag">'+esc(t?t.name:'—')+'</span></div></div>'
        +'<div class="tl-qty">'+e.qty+'</div></div>';
    });
  } else {
    var byPart={},order=[];
    list.forEach(function(e){ var k=e.partId+'|'+e.tagId; if(!byPart[k]){byPart[k]=[];order.push(k);} byPart[k].push(e); });
    order.forEach(function(k){
      var arr=byPart[k],p=partById(arr[0].partId),t=tagById(arr[0].tagId),tot=0;
      arr.forEach(function(e){ tot+=e.qty; });
      html+='<div class="tl-row" style="display:block;padding:10px 12px"><div style="display:flex;align-items:center;gap:6px">'
        +'<span class="dot" style="background:'+(t?t.color:'#999')+'"></span><b style="font-size:13px">'+esc(p?p.name:'—')+'</b>'
        +'<span class="ec-tag" style="margin-left:auto">'+esc(t?t.name:'')+'</span><b style="font-size:13px">'+tot+'</b></div>';
      var byStage={},so=[];
      arr.forEach(function(e){ if(!byStage[e.stageId]){byStage[e.stageId]=0;so.push(e.stageId);} byStage[e.stageId]+=e.qty; });
      html+='<div style="font-size:11.5px;color:var(--text2);margin-top:4px">'+so.map(function(sid){ return esc(stageName(sid))+' '+byStage[sid]; }).join(' · ')+'</div></div>';
    });
  }
  html+='</div>';
  $('expList').innerHTML=html;
}

/* ---------------- ещё / настройки ---------------- */
function renderMore(){
  var t=S.settings.theme||'system';
  var rows=['bg','card','accent','text'].map(function(k){
    var c=getColor(k);
    return '<div class="row" data-color="'+k+'"><span class="csw" style="background:'+c+'"></span>'
      +'<div class="grow"><div style="font-weight:600">'+COLOR_LABEL[k]+'</div>'
      +'<div class="sub" style="letter-spacing:.03em">'+String(c).toUpperCase()+'</div></div>'
      +'<span class="chev">›</span></div>';
  }).join('');
  var hasCustom=Object.keys(customColors()).length>0;
  var html=''
    +'<div class="hint" style="margin-top:0">Тема</div>'
    +'<div class="seg" style="margin:0 14px 14px">'
    +'<button class="seg-item'+(t==='system'?' on':'')+'" data-theme-set="system">Как в системе</button>'
    +'<button class="seg-item'+(t==='light'?' on':'')+'" data-theme-set="light">Светлая</button>'
    +'<button class="seg-item'+(t==='dark'?' on':'')+'" data-theme-set="dark">Тёмная</button>'
    +'</div>'
    +'<div class="hint">Цвета</div>'
    +'<div class="card">'+rows+'</div>'
    +(hasCustom?'<div class="card"><div class="row" data-colresetall="1"><span class="grow" style="color:var(--accent);font-weight:600">Вернуть цвета темы</span></div></div>':'')
    +'<div class="hint">Данные</div>'
    +'<div class="card">'
    +'<div class="row" data-open-export="1"><span class="grow">Выгрузка журнала<div class="sub">Excel за выбранный период</div></span><span class="chev">›</span></div>'
    +'<div class="row" id="backupRow"><span class="grow">Сохранить копию базы<div class="sub">Файл JSON на случай смены телефона</div></span><span class="chev">›</span></div>'
    +'<label class="row" for="importFile"><span class="grow">Восстановить из файла<div class="sub">Загрузить копию базы .json</div></span><span class="chev">›</span></label>'
    +'</div>'
    +'<input type="file" id="importFile" accept="application/json,.json" hidden>'
    +'<div class="card">'
    +'<div class="row" data-wipe="1"><span class="grow" style="color:var(--danger)">Очистить демо-данные<div class="sub">Удалить примеры, оставить только ваши записи</div></span></div>'
    +'</div>'
    +'<div class="card"><div class="row"><span class="grow" style="color:var(--text2)">Версия</span>'
    +'<span style="font-weight:700;font-size:13px;color:var(--text2)">'+VERSION+' · '+BUILD+'</span></div></div>'
    +'<p class="foot">Данные хранятся только на этом устройстве, копия — в файл по кнопке выше.</p>';
  $('moreBody').innerHTML=html;
}

/* ---------------- выбор цвета ---------------- */
function openColorPicker(kind){
  UI.colorKind=kind;
  renderColorSheet();
}
function renderColorSheet(){
  var kind=UI.colorKind, cur=getColor(kind), list=PAL[kind]||PAL.accent;
  var sw=list.map(function(c){
    return '<button class="sw'+(String(cur).toLowerCase()===c.toLowerCase()?' on':'')+'" data-col="'+c+'" style="background:'+c+'"></button>';
  }).join('');
  var body='<div class="swatches">'+sw
    +'<label class="swcustom"><input type="color" id="colPick" value="'+cur+'"><span style="font-size:15px;color:var(--text2)">+</span></label>'
    +'</div>'
    +'<p class="hint" style="margin:14px 0 0">Цвет применяется сразу.</p>'
    +'<button class="ghost" data-colreset="1" style="width:100%;margin-top:12px">По умолчанию</button>';
  $('shTitle').textContent=COLOR_LABEL[kind]||'Цвет';
  $('shBody').innerHTML=body;
  $('shFoot').innerHTML='';
  $('shFoot').hidden=true;
  $('sheet').classList.add('open');
}
function setColor(kind,hex){
  if(!kind) return;
  S.settings.colors=S.settings.colors||{};
  S.settings.colors[kind]=hex;
  applyLook(); save();
  renderColorSheet();
  if(UI.screen==='more') renderMore();
}

/* ---------------- шторка ---------------- */
function openSheetEl(){ $('sheet').classList.add('open'); }
function closeSheetEl(){ $('sheet').classList.remove('open'); UI.sheet=null; }
function setSheet(title,body,foot){
  $('shTitle').textContent=title;
  $('shBody').innerHTML=body;
  if(foot){ $('shFoot').innerHTML=foot; $('shFoot').hidden=false; }
  else { $('shFoot').innerHTML=''; $('shFoot').hidden=true; }
  openSheetEl();
}

/* ---------------- запись ---------------- */
function openEntry(mode,id){
  var st={mode:mode||'new',id:id||null,date:todayISO(),tagId:null,partId:null,stageId:null,qty:1,allStages:false,newStage:false,newTag:false,partQ:''};
  if(mode==='edit'){
    var e=byId(S.entries,id);
    if(!e) return;
    st.date=e.date; st.tagId=e.tagId; st.partId=e.partId; st.stageId=e.stageId; st.qty=e.qty;
  }
  UI.sheet=st;
  setSheet(mode==='edit'?'Изменить запись':'Новая запись',entryBody(),entryFoot());
  renderSheetTags(); renderSheetPart(); renderSheetStage();
}
function entryBody(){
  return '<div class="field"><div class="lbl">Дата</div><div class="daterow">'
    +'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4M16 3v4" stroke-linecap="round"/></svg>'
    +'<span id="fDateTxt">'+longDate(UI.sheet.date)+'</span><span class="chev">›</span>'
    +'<input type="date" id="fDate" value="'+UI.sheet.date+'"></div></div>'
    +'<div class="field"><div class="lbl">Тег</div><div class="chips" id="fTags"></div><div id="fNewTag"></div></div>'
    +'<div class="field"><div class="lbl">Деталь</div><div id="fPart"></div></div>'
    +'<div class="field"><div class="lbl">Этап</div><div id="fStage"></div></div>'
    +'<div class="rowin"><div class="lbl">Количество, шт</div><div class="stepper">'
    +'<button data-q="-1">−</button><span id="fQty">'+UI.sheet.qty+'</span><button data-q="1">+</button></div></div>';
}
function entryFoot(){
  var s=UI.sheet;
  var del=s.mode==='edit'?'<button class="ghost" id="fDelete" style="margin-top:8px;width:100%;color:var(--danger)">Удалить запись</button>':'';
  return '<button class="primary" id="fSave"'+(canSave()?'':' disabled')+'>'+(s.mode==='edit'?'Сохранить':'Добавить запись')+'</button>'+del;
}
function canSave(){ var s=UI.sheet; return !!(s&&s.tagId&&s.partId&&s.stageId&&s.qty>0); }
function updateSaveBtn(){
  var b=$('fSave'); if(!b) return;
  b.disabled=!canSave();
}
function renderSheetTags(){
  var box=$('fTags'); if(!box) return;
  var s=UI.sheet;
  box.innerHTML=S.tags.map(function(t){
    var on=s.tagId===t.id;
    return '<button class="tchip'+(on?' on':'')+'" data-tag="'+t.id+'" style="--c:'+t.color+';color:'+t.color+(on?';background:'+hexA(t.color,0.18):'')+'">'+esc(t.name)+'</button>';
  }).join('')+'<button class="tchip add" data-newtag="1">+ тег</button>';
  var nt=$('fNewTag'); if(nt) nt.innerHTML='';
}
function renderSheetPart(){
  var box=$('fPart'); if(!box) return;
  var s=UI.sheet;
  if(!s.tagId){
    box.innerHTML='<input class="input" disabled placeholder="Сначала выберите тег">';
    return;
  }
  if(s.partId){
    var p=partById(s.partId);
    box.innerHTML='<div class="picked"><span class="picked-name">'+esc(p?p.name:'—')+'</span><button class="picked-x" data-clearp="1">✕</button></div>';
    return;
  }
  var q=s.partQ.toLowerCase();
  var items=activeParts().filter(function(p){ return p.tags.indexOf(s.tagId)>=0 && (!q||p.name.toLowerCase().indexOf(q)>=0); });
  items.sort(function(a,b){ return qtyOf(b.id)-qtyOf(a.id); });
  var html='<input class="input" id="fPartQ" placeholder="Найти или создать деталь" autocomplete="off" value="'+esc(s.partQ)+'">';
  html+='<div class="picklist">';
  if(!items.length) html+='<div class="pick-empty">В этом теге деталей нет</div>';
  items.slice(0,8).forEach(function(p){
    html+='<div class="pick-row" data-pickp="'+p.id+'"><span class="pick-name">'+esc(p.name)+'</span><span class="qty-n">'+qtyOf(p.id,s.tagId)+'</span></div>';
  });
  html+='<div class="pick-row create" data-newpart="1">+ Создать деталь'+(s.partQ?' «'+esc(s.partQ)+'»':'')+'</div>';
  html+='</div>';
  box.innerHTML=html;
}
function renderSheetStage(){
  var box=$('fStage'); if(!box) return;
  var s=UI.sheet;
  if(!s.partId){
    box.innerHTML='<div class="hint" style="margin:0">Сначала выберите деталь</div>';
    return;
  }
  var p=partById(s.partId);
  var html='<div class="chips">';
  p.stages.forEach(function(sid){
    var st=stageById(sid); if(!st) return;
    html+='<button class="schip'+(s.stageId===sid?' on':'')+'" data-stagepick="'+sid+'">'+esc(st.name)+'</button>';
  });
  html+='<button class="schip add" data-allstages="1">все этапы</button>';
  html+='<button class="schip add" data-newstage="1">+ новый</button></div>';
  if(s.allStages){
    var rest=S.stages.filter(function(st){ return p.stages.indexOf(st.id)<0; });
    if(rest.length){
      html+='<div class="chips" style="margin-top:8px">'+rest.map(function(st){
        return '<button class="schip'+(s.stageId===st.id?' on':'')+'" data-stagepick="'+st.id+'">'+esc(st.name)+'</button>';
      }).join('')+'</div>';
    }
  }
  if(s.newStage){
    html+='<div class="createbox"><div class="create-title">Новый этап</div>'
      +'<input class="input" id="fStageNewName" placeholder="Название" autocomplete="off">'
      +'<input class="input" id="fStageNewDesc" placeholder="Описание (необязательно)" autocomplete="off">'
      +'<div class="actions"><button class="ghost" data-cancelnewstage="1">Отмена</button><button class="primary sm" data-savenewstage="1">Создать</button></div></div>';
  }
  box.innerHTML=html;
}

/* ---------------- подтверждение / тост ---------------- */
var confirmCb=null;
function askConfirm(title,text,ok,cb){
  $('mdTitle').textContent=title;
  $('mdText').textContent=text||'';
  $('mdYes').textContent=ok||'Удалить';
  confirmCb=cb;
  $('modal').hidden=false;
}
function closeModal(){ $('modal').hidden=true; confirmCb=null; }

var toastTimer=null;
function showToast(text,actionLabel,action){
  $('toastText').textContent=text;
  var b=$('toastAct');
  if(actionLabel){ b.hidden=false; b.textContent=actionLabel; b.onclick=function(){ action(); hideToast(); }; }
  else { b.hidden=true; b.onclick=null; }
  $('toast').classList.add('on');
  if(toastTimer) clearTimeout(toastTimer);
  toastTimer=setTimeout(hideToast,5000);
}
function hideToast(){ $('toast').classList.remove('on'); }

/* ---------------- сохранение состояния ---------------- */
function refreshAll(){
  if(UI.screen==='works') renderWorks();
  if(UI.screen==='stats') renderStats();
  if(UI.screen==='cat') renderCat();
  if(UI.screen==='part') renderPart();
  if(UI.screen==='export') renderExport();
  save();
}

/* ---------------- xlsx ---------------- */
var CRC_TABLE=(function(){
  var t=new Uint32Array(256);
  for(var n=0;n<256;n++){
    var c=n;
    for(var k=0;k<8;k++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);
    t[n]=c>>>0;
  }
  return t;
})();
function crc32(buf){
  var c=0xFFFFFFFF;
  for(var i=0;i<buf.length;i++) c=CRC_TABLE[(c^buf[i])&0xFF]^(c>>>8);
  return (c^0xFFFFFFFF)>>>0;
}
function utf8(str){
  if(window.TextEncoder) return new TextEncoder().encode(str);
  var s=unescape(encodeURIComponent(str)),a=new Uint8Array(s.length);
  for(var i=0;i<s.length;i++) a[i]=s.charCodeAt(i);
  return a;
}
function zipStore(files){
  var parts=[],central=[],offset=0;
  files.forEach(function(f){
    var name=utf8(f.name), data=f.data, crc=crc32(data);
    var loc=new Uint8Array(30+name.length), dv=new DataView(loc.buffer);
    dv.setUint32(0,0x04034b50,true);
    dv.setUint16(4,20,true); dv.setUint16(6,0x0800,true); dv.setUint16(8,0,true);
    dv.setUint16(10,0,true); dv.setUint16(12,0,true);
    dv.setUint32(14,crc,true); dv.setUint32(18,data.length,true); dv.setUint32(22,data.length,true);
    dv.setUint16(26,name.length,true); dv.setUint16(28,0,true);
    loc.set(name,30);
    parts.push(loc,data);
    var cen=new Uint8Array(46+name.length), cv=new DataView(cen.buffer);
    cv.setUint32(0,0x02014b50,true);
    cv.setUint16(4,20,true); cv.setUint16(6,20,true); cv.setUint16(8,0x0800,true);
    cv.setUint16(10,0,true); cv.setUint16(12,0,true); cv.setUint16(14,0,true);
    cv.setUint32(16,crc,true); cv.setUint32(20,data.length,true); cv.setUint32(24,data.length,true);
    cv.setUint16(28,name.length,true); cv.setUint16(30,0,true); cv.setUint16(32,0,true);
    cv.setUint16(34,0,true); cv.setUint16(36,0,true); cv.setUint32(38,0,true);
    cv.setUint32(42,offset,true);
    cen.set(name,46);
    central.push(cen);
    offset+=loc.length+data.length;
  });
  var cdSize=central.reduce(function(a,c){ return a+c.length; },0);
  var eocd=new Uint8Array(22), ev=new DataView(eocd.buffer);
  ev.setUint32(0,0x06054b50,true);
  ev.setUint16(4,0,true); ev.setUint16(6,0,true);
  ev.setUint16(8,files.length,true); ev.setUint16(10,files.length,true);
  ev.setUint32(12,cdSize,true); ev.setUint32(16,offset,true); ev.setUint16(20,0,true);
  return new Blob(parts.concat(central,[eocd]),{type:'application/zip'});
}
function xmlEsc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]; }); }
function excelSerial(isoStr){
  var a=isoStr.split('-');
  var t=Date.UTC(+a[0],+a[1]-1,+a[2]);
  return Math.round((t-Date.UTC(1899,11,30))/86400000);
}
function buildXlsx(rows){
  var head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  var s=[];
  s.push('<row r="1">');
  ['Дата','Тег','Деталь','Этап','Количество'].forEach(function(h,i){
    s.push('<c r="'+String.fromCharCode(65+i)+'1" s="1" t="inlineStr"><is><t>'+xmlEsc(h)+'</t></is></c>');
  });
  s.push('</row>');
  rows.forEach(function(r,ri){
    var n=ri+2;
    s.push('<row r="'+n+'">');
    s.push('<c r="A'+n+'" s="2"><v>'+r.date+'</v></c>');
    s.push('<c r="B'+n+'" t="inlineStr"><is><t>'+xmlEsc(r.tag)+'</t></is></c>');
    s.push('<c r="C'+n+'" t="inlineStr"><is><t>'+xmlEsc(r.part)+'</t></is></c>');
    s.push('<c r="D'+n+'" t="inlineStr"><is><t>'+xmlEsc(r.stage)+'</t></is></c>');
    s.push('<c r="E'+n+'"><v>'+r.qty+'</v></c>');
    s.push('</row>');
  });
  var lastRow=Math.max(1,rows.length+1);
  var sheet=head+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    +'<dimension ref="A1:E'+lastRow+'"/>'
    +'<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    +'<sheetFormatPr defaultRowHeight="15"/>'
    +'<cols><col min="1" max="1" width="13" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/>'
    +'<col min="3" max="3" width="24" customWidth="1"/><col min="4" max="4" width="20" customWidth="1"/>'
    +'<col min="5" max="5" width="12" customWidth="1"/></cols>'
    +'<sheetData>'+s.join('')+'</sheetData>'
    +'<autoFilter ref="A1:E'+lastRow+'"/>'
    +'</worksheet>';
  var styles=head+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    +'<numFmts count="1"><numFmt numFmtId="164" formatCode="DD.MM.YYYY"/></numFmts>'
    +'<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
    +'<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
    +'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    +'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    +'<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    +'<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    +'<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
    +'<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    +'</styleSheet>';
  var wb=head+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    +'<sheets><sheet name="Работы" sheetId="1" r:id="rId1"/></sheets></workbook>';
  var wbRels=head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    +'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
    +'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    +'</Relationships>';
  var rels=head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    +'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
    +'</Relationships>';
  var ct=head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    +'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    +'<Default Extension="xml" ContentType="application/xml"/>'
    +'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    +'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    +'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    +'</Types>';
  return zipStore([
    {name:'[Content_Types].xml',data:utf8(ct)},
    {name:'_rels/.rels',data:utf8(rels)},
    {name:'xl/workbook.xml',data:utf8(wb)},
    {name:'xl/_rels/workbook.xml.rels',data:utf8(wbRels)},
    {name:'xl/styles.xml',data:utf8(styles)},
    {name:'xl/worksheets/sheet1.xml',data:utf8(sheet)}
  ]);
}
function downloadBlob(blob,filename){
  var url=URL.createObjectURL(blob);
  var a=document.createElement('a');
  a.href=url; a.download=filename; a.style.display='none';
  document.body.appendChild(a);
  a.click();
  setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); },1500);
}

/* ---------------- события ---------------- */
var lpTimer=null,lpFired=false,lpStart=null;

document.addEventListener('pointerdown',function(ev){
  var el=ev.target.closest?ev.target.closest('[data-entry]'):null;
  if(!el) return;
  lpFired=false; lpStart={x:ev.clientX,y:ev.clientY};
  var id=el.getAttribute('data-entry');
  lpTimer=setTimeout(function(){
    lpFired=true;
    var e=byId(S.entries,id);
    if(!e) return;
    askConfirm('Удалить запись?',shortDate(e.date)+' · '+partName(e.partId)+' · '+stageName(e.stageId)+' · '+e.qty+' шт','Удалить',function(){
      var idx=S.entries.indexOf(e);
      S.entries.splice(idx,1);
      closeModal(); refreshAll();
      showToast('Запись удалена','Отменить',function(){ S.entries.splice(idx,0,e); refreshAll(); });
    });
  },520);
});
document.addEventListener('pointermove',function(ev){
  if(!lpTimer||!lpStart) return;
  if(Math.abs(ev.clientX-lpStart.x)>8||Math.abs(ev.clientY-lpStart.y)>8){ clearTimeout(lpTimer); lpTimer=null; }
});
document.addEventListener('pointerup',function(){ clearTimeout(lpTimer); lpTimer=null; lpStart=null; });
document.addEventListener('pointercancel',function(){ clearTimeout(lpTimer); lpTimer=null; lpStart=null; });
document.addEventListener('contextmenu',function(ev){ if(ev.target.closest&&ev.target.closest('[data-entry]')) ev.preventDefault(); });

document.addEventListener('input',function(ev){
  var t=ev.target;
  if(t.id==='catSearch'){ UI.catQ=t.value; renderCat(); return; }
  if(t.id==='fPartQ'){
    UI.sheet.partQ=t.value;
    var s=UI.sheet.partQ;
    renderSheetPart();
    var inp=$('fPartQ');
    if(inp){ inp.focus(); inp.setSelectionRange(s.length,s.length); }
    return;
  }
});

document.addEventListener('change',function(ev){
  var t=ev.target;
  if(t.id==='fDate'&&t.value){
    UI.sheet.date=t.value;
    var tx=$('fDateTxt'); if(tx) tx.textContent=longDate(t.value);
    return;
  }
  if(t.id==='tgColor'&&t.value){ setTagColor(t.value); return; }
  if(t.id==='colPick'&&t.value){ setColor(UI.colorKind,t.value); return; }
  if(t.id==='importFile'&&t.files&&t.files[0]){ importJson(t.files[0]); t.value=''; return; }
  var map={wFrom:'works',wTo:'works',sFrom:'stats',sTo:'stats',eFrom:'export',eTo:'export'};
  if(map[t.id]&&t.value){
    var k=(t.id==='wFrom'||t.id==='sFrom'||t.id==='eFrom')?'from':'to';
    var r=(map[t.id]==='works')?UI.range:(map[t.id]==='stats')?UI.statRange:UI.expRange;
    r[k]=t.value;
    if(map[t.id]==='works') renderWorks();
    else if(map[t.id]==='stats') renderStats();
    else renderExport();
  }
});

document.addEventListener('click',function(ev){
  var t=ev.target,n;

  n=t.closest('[data-tab]'); if(n){ go(n.getAttribute('data-tab')); return; }
  n=t.closest('[data-close]'); if(n){ if(n.getAttribute('data-close')==='modal') closeModal(); else closeSheetEl(); return; }
  n=t.closest('[id="mdNo"]'); if(n){ closeModal(); return; }
  n=t.closest('[id="mdYes"]'); if(n){ var cb=confirmCb; if(cb) cb(); return; }
  n=t.closest('[id="modal"]'); if(n&&n===t){ closeModal(); return; }

  if(t.closest('#fab')){ openEntry('new'); return; }

  /* поле даты: открываем системный календарь */
  n=t.closest('.df,.daterow');
  if(n){
    var di=n.querySelector('input[type="date"]');
    if(di){
      try{ if(di.showPicker){ di.showPicker(); return; } }catch(e){}
      try{ di.focus(); }catch(e2){}
    }
    return;
  }

  /* работы */
  n=t.closest('[data-sort]');
  if(n){
    var k=n.getAttribute('data-sort');
    if(UI.sort.key===k) UI.sort.dir=-UI.sort.dir; else { UI.sort.key=k; UI.sort.dir=-1; }
    renderWorks(); return;
  }
  n=t.closest('[data-entry]');
  if(n){ if(lpFired){ lpFired=false; return; } openEntry('edit',n.getAttribute('data-entry')); return; }

  /* диапазоны */
  if(t.closest('#wToday')){ UI.range.to=todayISO(); renderWorks(); return; }
  if(t.closest('#sToday')){ UI.statRange.to=todayISO(); renderStats(); return; }
  if(t.closest('#eToday')){ UI.expRange.to=todayISO(); renderExport(); return; }

  /* каталог */
  n=t.closest('[data-cat]');
  if(n){ UI.cat=n.getAttribute('data-cat'); renderCat(); return; }
  n=t.closest('[data-group]');
  if(n){ var g=n.getAttribute('data-group'); UI.openGroup=(UI.openGroup===g?null:g); renderCat(); return; }
  n=t.closest('[data-part]');
  if(n){ openPart(n.getAttribute('data-part'),'cat'); return; }
  n=t.closest('[data-stage]');
  if(n){ openStageForm(n.getAttribute('data-stage'),null); return; }
  if(t.closest('#catAdd')){
    if(UI.cat==='parts'){ openPartEdit(null); }
    else if(UI.cat==='stages'){ openStageForm(null,null); }
    else { openTagForm(null); }
    return;
  }

  /* карточка детали */
  if(t.closest('#partBack')){ go(UI.partBack||'cat'); return; }
  if(t.closest('#partEdit')){ openPartEdit(UI.partId); return; }
  if(t.closest('#partMore')){ openPartMenu(UI.partId); return; }
  if(t.closest('[data-activate]')){ activateStage(t.closest('[data-activate]').getAttribute('data-activate')); return; }
  n=t.closest('[data-open-stage]');
  if(n){ openStageForm(n.getAttribute('data-open-stage'),UI.partId); return; }
  n=t.closest('[data-add-stage]');
  if(n){ openStagePicker(UI.partId); return; }

  /* редактирование детали */
  if(t.closest('#peSave')){ savePartEdit(); return; }
  if(t.closest('#peCancel')){ go(UI.pe&&UI.pe.id?'part':'cat'); return; }
  if(t.closest('#peDelete')){ deletePart(UI.pe.id); return; }
  n=t.closest('[data-ptag]');
  if(n){
    var tid=n.getAttribute('data-ptag'), i=UI.pe.tags.indexOf(tid);
    if(i>=0) UI.pe.tags.splice(i,1); else UI.pe.tags.push(tid);
    renderPartEdit(); return;
  }
  if(t.closest('[data-ptag-new]')){ openTagForm(null,'part'); return; }
  n=t.closest('[data-pe-stagedel]');
  if(n){
    var sid=n.getAttribute('data-pe-stagedel'), j=UI.pe.stages.indexOf(sid);
    if(j>=0) UI.pe.stages.splice(j,1);
    renderPartEdit(); return;
  }
  n=t.closest('[data-pe-addstage]');
  if(n){ openStagePickerPe(); return; }
  n=t.closest('[data-pe-stage]');
  if(n){ openStageForm(n.getAttribute('data-pe-stage'),'pe'); return; }

  /* шторка записи */
  n=t.closest('[data-tag]');
  if(n){
    var s=UI.sheet; s.tagId=n.getAttribute('data-tag');
    var p=s.partId?partById(s.partId):null;
    if(p&&p.tags.indexOf(s.tagId)<0){ s.partId=null; s.stageId=null; }
    renderSheetTags(); renderSheetPart(); renderSheetStage(); updateSaveBtn(); return;
  }
  if(t.closest('[data-newtag]')){
    $('fNewTag').innerHTML='<div class="createbox"><input class="input" id="fTagName" placeholder="Название тега" autocomplete="off"><div class="actions"><button class="ghost" data-canceltag="1">Отмена</button><button class="primary sm" data-savetag="1">Создать</button></div></div>';
    var qi=$('fTagName'); if(qi) qi.focus();
    return;
  }
  if(t.closest('[data-canceltag]')){ $('fNewTag').innerHTML=''; return; }
  if(t.closest('[data-savetag]')){
    var nm=($('fTagName').value||'').trim();
    if(!nm) return;
    var palette=['#0A7CFF','#34C759','#FF9500','#AF52DE','#FF2D55','#30B0C7','#5E5CE6'];
    var nt={id:uid('t'),name:nm,color:palette[S.tags.length%palette.length]};
    S.tags.push(nt);
    UI.sheet.tagId=nt.id; UI.sheet.partId=null; UI.sheet.stageId=null;
    $('fNewTag').innerHTML='';
    renderSheetTags(); renderSheetPart(); renderSheetStage(); updateSaveBtn(); save(); return;
  }
  n=t.closest('[data-pickp]');
  if(n){ UI.sheet.partId=n.getAttribute('data-pickp'); UI.sheet.stageId=null; UI.sheet.allStages=false; renderSheetPart(); renderSheetStage(); updateSaveBtn(); return; }
  if(t.closest('[data-clearp]')){ UI.sheet.partId=null; UI.sheet.stageId=null; renderSheetPart(); renderSheetStage(); updateSaveBtn(); return; }
  if(t.closest('[data-newpart]')){
    var name=(UI.sheet.partQ||'').trim();
    if(!name){ var inp=$('fPartQ'); if(inp) inp.focus(); return; }
    var np={id:uid('p'),name:name,desc:'',tags:[UI.sheet.tagId],stages:[]};
    S.parts.push(np); UI.sheet.partId=np.id; UI.sheet.stageId=null; UI.sheet.partQ='';
    renderSheetPart(); renderSheetStage(); updateSaveBtn(); save(); return;
  }
  n=t.closest('[data-stagepick]');
  if(n){ UI.sheet.stageId=n.getAttribute('data-stagepick'); UI.sheet.newStage=false; renderSheetStage(); updateSaveBtn(); return; }
  if(t.closest('[data-allstages]')){ UI.sheet.allStages=!UI.sheet.allStages; renderSheetStage(); return; }
  if(t.closest('[data-newstage]')){ UI.sheet.newStage=!UI.sheet.newStage; renderSheetStage(); return; }
  if(t.closest('[data-cancelnewstage]')){ UI.sheet.newStage=false; renderSheetStage(); return; }
  if(t.closest('[data-savenewstage]')){
    var sn=($('fStageNewName').value||'').trim();
    if(!sn) return;
    var sg={id:uid('s'),name:sn,desc:($('fStageNewDesc').value||'').trim()};
    S.stages.push(sg);
    var pp=partById(UI.sheet.partId); if(pp) pp.stages.push(sg.id);
    UI.sheet.stageId=sg.id; UI.sheet.newStage=false;
    renderSheetStage(); updateSaveBtn(); save(); return;
  }
  n=t.closest('[data-q]');
  if(n){ UI.sheet.qty=clamp(UI.sheet.qty+parseInt(n.getAttribute('data-q'),10),1,9999); $('fQty').textContent=UI.sheet.qty; updateSaveBtn(); return; }

  if(t.closest('#fSave')){ saveEntry(); return; }
  if(t.closest('#fDelete')){
    var e=byId(S.entries,UI.sheet.id);
    if(!e) return;
    askConfirm('Удалить запись?',shortDate(e.date)+' · '+partName(e.partId)+' · '+stageName(e.stageId),'Удалить',function(){
      var idx=S.entries.indexOf(e); S.entries.splice(idx,1);
      closeModal(); closeSheetEl(); refreshAll();
      showToast('Запись удалена','Отменить',function(){ S.entries.splice(idx,0,e); refreshAll(); });
    });
    return;
  }

  /* меню детали */
  n=t.closest('[data-partact]');
  if(n){ doPartAction(n.getAttribute('data-partact')); return; }

  /* этапы: пикер и формы */
  n=t.closest('[data-attachstage]');
  if(n){ attachStage(n.getAttribute('data-attachstage')); return; }
  if(t.closest('[data-cancelstage]')){ closeSheetEl(); return; }
  if(t.closest('[data-savenewstage2]')){ createStageFromPicker(); return; }
  if(t.closest('#stSave')){ saveStageForm(); return; }
  if(t.closest('#stDetach')){ detachStage(); return; }
  if(t.closest('#stDelete')){ deleteStage(); return; }

  /* теги */
  n=t.closest('[data-tagcolor]');
  if(n){ setTagColor(n.getAttribute('data-tagcolor')); return; }
  if(t.closest('#tgSave')){ saveTagForm(); return; }
  if(t.closest('#tgDelete')){ deleteTag(); return; }

  /* ещё */
  n=t.closest('[data-theme-set]');
  if(n){ S.settings.theme=n.getAttribute('data-theme-set'); applyTheme(); applyAccent(); renderMore(); save(true); return; }
  n=t.closest('[data-color]');
  if(n){ openColorPicker(n.getAttribute('data-color')); return; }
  n=t.closest('[data-col]');
  if(n){ setColor(UI.colorKind,n.getAttribute('data-col')); return; }
  if(t.closest('[data-colreset]')){
    var ck=UI.colorKind;
    if(ck&&S.settings.colors){ delete S.settings.colors[ck]; }
    applyLook(); save(true); renderColorSheet();
    if(UI.screen==='more') renderMore();
    return;
  }
  if(t.closest('[data-colresetall]')){
    S.settings.colors={};
    applyLook(); save(true); renderMore();
    showToast('Цвета темы возвращены');
    return;
  }
  n=t.closest('[data-tagedit]');
  if(n){ openTagForm(n.getAttribute('data-tagedit')); return; }
  if(t.closest('[data-open-export]')){ go('export'); return; }
  if(t.closest('#expBack')){ go('more'); return; }
  n=t.closest('[data-exp]');
  if(n){ UI.expView=n.getAttribute('data-exp'); renderExport(); return; }
  if(t.closest('#expXlsx')){ exportXlsx(); return; }
  if(t.closest('#expJson')){ exportJson(); return; }
  if(t.closest('#backupRow')){ exportJson(); return; }
  if(t.closest('[data-wipe]')){
    askConfirm('Очистить демо-данные?','Все примеры (детали, теги, записи) будут удалены. Ваши записи, если они есть, останутся.','Очистить',function(){
      S.tags=[];S.stages=[];S.parts=[];S.entries=[];S.demo=false;
      closeModal(); save(true); go('works');
      showToast('Демо-данные удалены');
    });
    return;
  }
});

function saveEntry(){
  var s=UI.sheet;
  if(!canSave()) return;
  if(s.mode==='edit'){
    var e=byId(S.entries,s.id);
    e.date=s.date; e.tagId=s.tagId; e.partId=s.partId; e.stageId=s.stageId; e.qty=s.qty; e.updatedAt=Date.now();
  } else {
    S.entries.push({id:uid('e'),date:s.date,tagId:s.tagId,partId:s.partId,stageId:s.stageId,qty:s.qty,createdAt:Date.now()});
  }
  closeSheetEl();
  refreshAll();
  showToast(s.mode==='edit'?'Запись изменена':'Запись добавлена');
}

/* ---------------- деталь: действия ---------------- */
function savePartEdit(){
  var pe=UI.pe;
  var name=($('peName').value||'').trim();
  var desc=($('peDesc').value||'').trim();
  if(!name){ $('peName').focus(); return; }
  if(!pe.tags.length){ showToast('Выберите хотя бы один тег'); return; }
  if(pe.id){
    var p=partById(pe.id);
    p.name=name; p.desc=desc; p.tags=pe.tags.slice(); p.stages=pe.stages.slice();
  } else {
    var np={id:uid('p'),name:name,desc:desc,tags:pe.tags.slice(),stages:pe.stages.slice()};
    S.parts.push(np); pe.id=np.id; UI.partId=np.id;
  }
  save(true); UI.partBack=UI.partBack||'cat'; renderPart(); go('part');
  showToast('Сохранено');
}
function deletePart(id){
  var p=partById(id);
  if(!p) return;
  var n=entryCountFor('partId',id);
  if(n>0){
    askConfirm('Удалить нельзя','По детали есть '+n+' '+plural(n,'запись','записи','записей')+'. Их нужно сохранить — перенесите деталь в архив.','Понятно',function(){ closeModal(); });
    return;
  }
  askConfirm('Удалить деталь?','«'+p.name+'» будет удалена из справочника.','Удалить',function(){
    S.parts=S.parts.filter(function(x){ return x.id!==id; });
    closeModal(); save(true); go('cat');
    showToast('Деталь удалена');
  });
}
function openPartMenu(id){
  var p=partById(id);
  var n=entryCountFor('partId',id);
  var body='<div class="menu">'
    +'<button data-partact="edit">Изменить деталь</button>'
    +'<button data-partact="'+(p.archived?'unarchive':'archive')+'">'+(p.archived?'Вернуть из архива':'В архив')+'</button>'
    +(n===0?'<button data-partact="delete" class="dang">Удалить деталь</button>':'')
    +'</div>';
  UI.partMenu=id;
  setSheet(p.name,body);
}
function activateStage(){}

/* ---------------- этапы ---------------- */
function openStagePicker(partId){
  UI.stagePickFor=partId;
  var p=partById(partId)||{stages:[]};
  var avail=S.stages.filter(function(s){ return p.stages.indexOf(s.id)<0; });
  var body='<div class="createbox" style="margin-top:0"><div class="create-title">Новый этап</div>'
    +'<input class="input" id="nsName" placeholder="Название" autocomplete="off">'
    +'<input class="input" id="nsDesc" placeholder="Описание" autocomplete="off">'
    +'<div class="actions"><button class="ghost" data-cancelstage="1">Отмена</button><button class="primary sm" data-savenewstage2="1">Создать</button></div></div>';
  if(avail.length){
    body+='<div class="lbl" style="margin-top:14px">Или выберите из справочника</div><div class="chips">'
      +avail.map(function(s){ return '<button class="schip" data-attachstage="'+s.id+'">'+esc(s.name)+'</button>'; }).join('')+'</div>';
  }
  setSheet('Добавить этап',body);
}
function openStagePickerPe(){
  UI.stagePickFor='pe';
  var avail=S.stages.filter(function(s){ return UI.pe.stages.indexOf(s.id)<0; });
  var body='<div class="createbox" style="margin-top:0"><div class="create-title">Новый этап</div>'
    +'<input class="input" id="nsName" placeholder="Название" autocomplete="off">'
    +'<input class="input" id="nsDesc" placeholder="Описание" autocomplete="off">'
    +'<div class="actions"><button class="ghost" data-cancelstage="1">Отмена</button><button class="primary sm" data-savenewstage2="1">Создать</button></div></div>';
  if(avail.length){
    body+='<div class="lbl" style="margin-top:14px">Или выберите из справочника</div><div class="chips">'
      +avail.map(function(s){ return '<button class="schip" data-attachstage="'+s.id+'">'+esc(s.name)+'</button>'; }).join('')+'</div>';
  }
  setSheet('Добавить этап',body);
}
function openStageForm(stageId,ctxPartId){
  var st=stageId?stageById(stageId):null;
  var body='<div class="field"><div class="lbl">Название</div><input class="input" id="stName" value="'+esc(st?st.name:'')+'" autocomplete="off" placeholder="Например, Шлифовальная"></div>'
    +'<div class="field"><div class="lbl">Описание</div><textarea class="input" id="stDesc" placeholder="Что делается на этапе">'+esc(st?st.desc:'')+'</textarea></div>';
  var foot='<button class="primary" id="stSave">'+(st?'Сохранить':'Создать этап')+'</button>';
  if(st&&ctxPartId){
    foot+='<button class="ghost" id="stDetach" style="width:100%;margin-top:8px">Убрать из детали</button>';
  }
  if(st&&entryCountFor('stageId',st.id)===0){
    foot+='<button class="ghost" id="stDelete" style="width:100%;margin-top:8px;color:var(--danger)">Удалить из справочника</button>';
  }
  UI.stageCtx={id:stageId,part:ctxPartId};
  setSheet(st?'Этап':'Новый этап',body,foot);
}
function saveStageForm(){
  var c=UI.stageCtx||{};
  var name=($('stName').value||'').trim();
  var desc=($('stDesc').value||'').trim();
  if(!name){ $('stName').focus(); return; }
  if(c.id){
    var st=stageById(c.id); st.name=name; st.desc=desc;
  } else {
    var ns={id:uid('s'),name:name,desc:desc};
    S.stages.push(ns); c.id=ns.id;
    if(c.part==='pe'){ UI.pe.stages.push(ns.id); }
    else if(c.part){ var p=partById(c.part); if(p) p.stages.push(ns.id); }
  }
  save(true); closeSheetEl();
  if(UI.screen==='part') renderPart();
  if(UI.screen==='partedit') renderPartEdit();
  renderCat();
  showToast('Сохранено');
}

/* ---------------- теги ---------------- */
var TAGPALETTE=['#0A7CFF','#34C759','#FF9500','#FF375F','#AF52DE','#30B0C7','#5E5CE6','#FF2D55','#8E8E93','#B25000'];
function openTagForm(tagId,after){
  var t=tagId?tagById(tagId):null;
  UI.tagCtx={id:tagId,after:after||null};
  var color=t?t.color:'#0A7CFF';
  var body='<div class="field"><div class="lbl">Название</div><input class="input" id="tgName" value="'+esc(t?t.name:'')+'" placeholder="Например, Насос НЦ-32" autocomplete="off"></div>'
    +'<div class="field"><div class="lbl">Цвет</div><div class="swatches">'
    +TAGPALETTE.map(function(c){ return '<button class="sw'+(color.toLowerCase()===c.toLowerCase()?' on':'')+'" data-tagcolor="'+c+'" style="background:'+c+'"></button>'; }).join('')
    +'<label class="swcustom"><input type="color" id="tgColor" value="'+color+'"><span style="font-size:15px;color:var(--text2)">+</span></label>'
    +'</div></div>';
  var foot='<button class="primary" id="tgSave">'+(t?'Сохранить':'Создать тег')+'</button>';
  var used=t?usedTagIds()[t.id]:false;
  if(t&&!used) foot+='<button class="ghost" id="tgDelete" style="width:100%;margin-top:8px;color:var(--danger)">Удалить тег</button>';
  setSheet(t?'Тег':'Новый тег',body,foot);
}

/* ---------------- выгрузка ---------------- */
function exportXlsx(){
  var list=sortEntries(entriesIn(UI.expRange));
  if(!list.length){ showToast('За выбранный период записей нет'); return; }
  var rows=list.map(function(e){
    return {date:excelSerial(e.date),tag:tagName(e.tagId),part:partName(e.partId),stage:stageName(e.stageId),qty:e.qty};
  });
  var blob=buildXlsx(rows);
  downloadBlob(blob,'raboty-'+UI.expRange.from+'_'+UI.expRange.to+'.xlsx');
  showToast('Файл Excel сформирован');
}
function exportJson(){
  var blob=new Blob([JSON.stringify(S)],{type:'application/json'});
  downloadBlob(blob,'rabota-backup-'+todayISO()+'.json');
  showToast('Копия базы сохранена');
}

/* ---------------- действия с деталью ---------------- */
function doPartAction(a){
  var id=UI.partMenu, p=partById(id);
  if(!p) return;
  if(a==='edit'){ closeSheetEl(); openPartEdit(id); return; }
  if(a==='archive'||a==='unarchive'){
    p.archived=(a==='archive');
    closeSheetEl(); save(true); renderPart(); renderCat();
    showToast(p.archived?'Деталь в архиве':'Деталь возвращена');
    return;
  }
  if(a==='delete'){ closeSheetEl(); deletePart(id); return; }
}
function attachStage(sid){
  var whom=UI.stagePickFor;
  if(whom==='pe'){
    if(UI.pe.stages.indexOf(sid)<0) UI.pe.stages.push(sid);
    closeSheetEl(); renderPartEdit(); return;
  }
  var p=partById(whom);
  if(p&&p.stages.indexOf(sid)<0){ p.stages.push(sid); save(true); }
  closeSheetEl(); renderPart();
}
function createStageFromPicker(){
  var nameEl=$('nsName'), descEl=$('nsDesc');
  var name=nameEl?(nameEl.value||'').trim():'';
  if(!name){ if(nameEl) nameEl.focus(); return; }
  var st={id:uid('s'),name:name,desc:descEl?(descEl.value||'').trim():''};
  S.stages.push(st); save(true);
  attachStage(st.id);
  showToast('Этап создан');
}
function detachStage(){
  var c=UI.stageCtx||{};
  if(!c.id) return;
  if(c.part==='pe'){
    var i=UI.pe.stages.indexOf(c.id); if(i>=0) UI.pe.stages.splice(i,1);
  } else if(c.part){
    var p=partById(c.part);
    if(p){ var j=p.stages.indexOf(c.id); if(j>=0) p.stages.splice(j,1); save(true); }
  }
  closeSheetEl();
  if(UI.screen==='partedit') renderPartEdit();
  if(UI.screen==='part') renderPart();
  showToast('Этап убран из детали');
}
function deleteStage(){
  var c=UI.stageCtx||{};
  if(!c.id) return;
  if(entryCountFor('stageId',c.id)>0){ showToast('По этапу уже есть записи'); return; }
  askConfirm('Удалить этап?','Этап исчезнет из справочника и из всех деталей.','Удалить',function(){
    S.stages=S.stages.filter(function(s){ return s.id!==c.id; });
    S.parts.forEach(function(p){ var i=p.stages.indexOf(c.id); if(i>=0) p.stages.splice(i,1); });
    closeModal(); closeSheetEl(); save(true);
    if(UI.screen==='part') renderPart();
    renderCat();
    showToast('Этап удалён');
  });
}

/* ---------------- действия с тегами ---------------- */
function setTagColor(c){
  var inp=$('tgColor'); if(inp) inp.value=c;
  qsa('#sheet .sw[data-tagcolor]').forEach(function(b){
    b.classList.toggle('on',String(b.getAttribute('data-tagcolor')).toLowerCase()===String(c).toLowerCase());
  });
}
function saveTagForm(){
  var nameEl=$('tgName'), colEl=$('tgColor');
  var name=nameEl?(nameEl.value||'').trim():'';
  var color=colEl&&colEl.value?colEl.value:'#0A7CFF';
  if(!name){ if(nameEl) nameEl.focus(); return; }
  var c=UI.tagCtx||{};
  var created=null;
  if(c.id){
    var t=tagById(c.id); if(t){ t.name=name; t.color=color; }
  } else {
    created={id:uid('t'),name:name,color:color};
    S.tags.push(created);
    if(c.after==='part'&&UI.pe){ UI.pe.tags.push(created.id); }
  }
  save(true);
  closeSheetEl();
  if(UI.screen==='partedit') renderPartEdit();
  if(UI.screen==='part') renderPart();
  if(UI.screen==='cat') renderCat();
  showToast(c.id?'Тег сохранён':'Тег создан');
}
function deleteTag(){
  var c=UI.tagCtx||{};
  if(!c.id) return;
  if(usedTagIds()[c.id]){ showToast('Тег используется — удалить нельзя'); return; }
  askConfirm('Удалить тег?','Тег исчезнет из справочника.','Удалить',function(){
    S.tags=S.tags.filter(function(t){ return t.id!==c.id; });
    S.parts.forEach(function(p){ var i=p.tags.indexOf(c.id); if(i>=0) p.tags.splice(i,1); });
    closeModal(); closeSheetEl(); save(true); renderCat();
    showToast('Тег удалён');
  });
}

/* ---------------- запуск ---------------- */
function normalize(){
  if(!S.settings) S.settings={theme:'system',accent:'#0A7CFF'};
  if(!S.settings.colors){
    S.settings.colors={};
    if(S.settings.accent) S.settings.colors.accent=S.settings.accent;
  }
  S.entries=S.entries||[]; S.parts=S.parts||[]; S.tags=S.tags||[]; S.stages=S.stages||[];
  var r=defaultRange();
  UI.range={from:r.from,to:r.to};
  UI.statRange={from:r.from,to:r.to};
  UI.expRange={from:r.from,to:r.to};
}

function boot(){
  applyTheme();
  var local=null;
  try{ var b=localStorage.getItem('rabota.backup'); if(b) local=JSON.parse(b); }catch(e){}
  S=local||seed();
  normalize();
  applyTheme(); applyAccent();
  go('works');
  openDB(function(){
    dbGet('state',function(obj){
      if(obj&&typeof obj==='object'){
        if(!local || (obj.updatedAt||0)>=(local.updatedAt||0)){
          S=obj; normalize(); applyTheme(); applyAccent(); refreshAll();
          return;
        }
      }
      save(true);
    });
  });
  if(window.matchMedia){
    var mq=window.matchMedia('(prefers-color-scheme: dark)');
    if(mq.addEventListener) mq.addEventListener('change',function(){ if((S.settings.theme||'system')==='system'){ applyTheme(); applyAccent(); } });
  }
}

function importJson(file){
  var rd=new FileReader();
  rd.onload=function(){
    var obj=null;
    try{ obj=JSON.parse(String(rd.result)); }catch(e){ obj=null; }
    if(!obj||!obj.parts||!obj.entries||!obj.tags){
      showToast('Это не файл копии базы');
      return;
    }
    askConfirm('Заменить данные?','Текущие записи будут заменены содержимым файла. Отменить это будет нельзя.','Заменить',function(){
      S=obj; normalize(); applyTheme(); save(true); closeModal();
      go('works');
      showToast('Данные восстановлены');
    });
  };
  rd.readAsText(file);
}

window.__rabota={buildXlsx:buildXlsx,state:function(){return S;},version:VERSION,build:BUILD};

if('serviceWorker' in navigator && location.protocol!=='file:'){
  window.addEventListener('load',function(){
    navigator.serviceWorker.register('sw.js').then(function(reg){
      if(reg.update) reg.update().catch(function(){});
    }).catch(function(){});
  });
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot);
else boot();

})();
