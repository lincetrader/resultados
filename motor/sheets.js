/* COPIA LITERAL de trading-platform-v2/js/core/sheets.js (tools/sincronizar-motor.mjs). No editar aquí. */
/* sheets.js · Portado LITERAL del bloque SHEETS de Plataforma.html (C0): descarga vía proxy /fetch, parseCSV, normalizePositions (incluye parseStopHistory) y normalizeSPY. */
import {U} from "./utils.js";
import {CFG} from "./config.js";

export const SHEETS = (function(){
  function parseCSV(text){
    const rows=[];let row=[],field="",i=0,inQ=false;
    text=text.replace(/\r\n/g,"\n").replace(/\r/g,"\n");
    for(i=0;i<text.length;i++){const ch=text[i];
      if(inQ){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else inQ=false;}else field+=ch;}
      else{if(ch==='"')inQ=true;else if(ch===","){row.push(field);field="";}else if(ch==="\n"){row.push(field);rows.push(row);row=[];field="";}else field+=ch;}
    }
    if(field!==""||row.length){row.push(field);rows.push(row);}
    return rows;
  }
  function letterToIndex(l){let idx=0;for(let k=0;k<l.length;k++)idx=idx*26+(l.charCodeAt(k)-64);return idx-1;}
  function findHeaderRow(rows,req){const norm=s=>String(s||"").trim().toLowerCase();
    for(let r=0;r<Math.min(rows.length,10);r++){const cells=rows[r].map(norm);
      const hits=req.filter(al=>cells.some(c=>al.some(a=>c===a.toLowerCase()))).length;
      if(hits>=req.length)return r;}return 0;}
  function resolveColumns(hdr,spec){const norm=s=>String(s||"").trim().toLowerCase();const header=hdr.map(norm);const res={};
    for(const f in spec){const sp=spec[f];let idx=-1;for(const a of sp.aliases){idx=header.indexOf(a.toLowerCase());if(idx!==-1)break;}if(idx===-1&&sp.letter)idx=letterToIndex(sp.letter);res[f]=idx;}return res;}
  function normalizePositions(rows){
    const hdr=findHeaderRow(rows,[CFG.columns.state.aliases,CFG.columns.cash.aliases,CFG.columns.dateClose.aliases]);
    const col=resolveColumns(rows[hdr],CFG.columns);const get=(r,f)=>col[f]>=0?r[col[f]]:undefined;
    const pd=CFG.sources.POSITIONS.dateFormat==="MDY"?U.parseMDY:U.parseDMY;const out=[];
    for(let r=hdr+1;r<rows.length;r++){const row=rows[r];if(!row||row.every(c=>String(c).trim()===""))continue;
      const st=String(get(row,"state")||"").trim().toUpperCase();const su=String(get(row,"subject")||"").trim().toUpperCase();const ac=String(get(row,"account")||"").trim().toUpperCase();
      if(!st&&!ac&&!su)continue;const dC=pd(get(row,"dateClose"));
      const dO=pd(get(row,"dateOpen"));
      const asigRaw=String(get(row,"assigned")||"").trim().toUpperCase();
      const sh=U.parseStopHistory(get(row,"stop"));
      out.push({state:st,subject:su,account:ac,subaccount:String(get(row,"subaccount")||"").trim().toUpperCase(),ticker:String(get(row,"ticker")||"").trim().toUpperCase(),
        strategy:String(get(row,"strategy")||"").trim(),assigned:asigRaw==="TRUE"||asigRaw==="VERDADERO",cash:U.parseNumber(get(row,"cash")),roi:U.parsePercent(get(row,"roi")),days:U.parseNumber(get(row,"days")),
        efi:U.parsePercent(get(row,"efi")),dateClose:dC,dateCloseIso:U.isoDate(dC),year:dC?dC.getFullYear():null,
        ref:String(get(row,"ref")||"").trim(),dateOpen:dO,dateOpenIso:U.isoDate(dO),
        entryAvg:U.parseNumber(get(row,"entryAvg")),exitAvg:U.parseNumber(get(row,"exitAvg")),
        mae:U.parseNumber(get(row,"mae")),mfe:U.parseNumber(get(row,"mfe")),
        maxExposure:U.parseNumber(get(row,"maxExposure")),netliq:U.parseNumber(get(row,"netliq")),tcb:U.parseNumber(get(row,"tcb")),costBasis:U.parseNumber(get(row,"costBasis")),
        alpha:U.parseNumber(get(row,"alpha")),notes:String(get(row,"notes")||"").trim(),
        sector:String(get(row,"sector")||"").trim(),industry:String(get(row,"industry")||"").trim(),
        month:String(get(row,"month")||"").trim(),etiquetas:String(get(row,"etiquetas")||"").trim(),
        stopRaw:String(get(row,"stop")||"").trim(),stopInfo:sh,stopInitial:sh.initial,stopMoves:sh.moves,stop:sh.current});}
    return out;
  }
  function normalizeSPY(rows){
    const pd=CFG.sources.SPY.dateFormat==="MDY"?U.parseMDY:U.parseDMY;const out=[];
    /* Robusto: escanea todas las filas; toma cualquiera con fecha valida (MDY o DMY) en col0 y numero en col1 */
    for(let r=0;r<rows.length;r++){const row=rows[r];if(!row||row.length<2)continue;
      let d=pd(row[0]);if(!d)d=U.parseDMY(row[0]);if(!d)d=U.parseMDY(row[0]);
      const c=U.parseNumber(row[1]);if(!d||c===null)continue;out.push({date:d,iso:U.isoDate(d),close:c});}
    out.sort((a,b)=>a.date-b.date);return out;
  }
  async function fetchOnce(target){
    const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),15000);
    try{const r=await fetch(target,{cache:"no-store",signal:ctrl.signal,redirect:"follow"});if(!r.ok)throw new Error("HTTP "+r.status);const t=await r.text();if(!t||t.trim()==="")throw new Error("respuesta vacia");return t;}
    finally{clearTimeout(timer);}
  }
  async function fetchCSV(url,label){
    const fromFile=location.protocol==="file:";
    const proxy=CFG.localProxy+encodeURIComponent(url);
    const attempts=fromFile?[url]:[proxy,url];
    let last;
    for(const t of attempts){try{return await fetchOnce(t);}catch(e){last=e;}}
    throw new Error(label+": no se pudieron descargar los datos ("+(last&&last.message)+")"+(fromFile?". Estás abriendo el archivo directamente; si es bloqueo CORS, ábrelo con el servidor (Iniciar plataforma.bat → localhost:8090/Plataforma.html).":"."));
  }
  async function loadAll(onStage){
    const stage=m=>{try{onStage&&onStage(m);}catch(e){}};
    stage("Descargando POSITIONS…");const pt=await fetchCSV(CFG.sources.POSITIONS.url,"POSITIONS");
    stage("Descargando SPY…");let st="";try{st=await fetchCSV(CFG.sources.SPY.url,"SPY");}catch(e){st="";}
    stage("Procesando…");
    const rowsP=parseCSV(pt);const positions=normalizePositions(rowsP);
    attachHistory(positions,rowsP); /* C4: columna History (no forma parte del núcleo portado; ver attachHistory) */
    const spy=st?normalizeSPY(parseCSV(st)):[];
    const ys=new Set();positions.forEach(p=>{if(p.state===CFG.states.close&&p.year)ys.add(p.year);});
    const years=[...ys].sort((a,b)=>b-a);
    return {positions,spy,years};
  }
  /* C4 (17/10/2026) · Añadido de la v2 (y BROKER en C6), FUERA de normalizePositions (que sigue literal para la paridad): copia la columna
     History («AAAA-MM-DD: ±acciones, $precio» por línea) a p.historyRaw cruzando por REF. Sirve para saber las acciones
     vivas y si ya se cobraron los parciales del Reglamento (Mercado › Diario). */
  function attachHistory(positions,rows){
    const hdr=findHeaderRow(rows,[CFG.columns.state.aliases,CFG.columns.cash.aliases,CFG.columns.dateClose.aliases]);
    const head=rows[hdr].map(h=>String(h||"").trim().toLowerCase());
    const iRef=head.indexOf("ref"),iH=head.indexOf("history"),iB=head.indexOf("broker");const map=new Map(),brk=new Map();
    if(iRef>=0&&iH>=0)for(let r=hdr+1;r<rows.length;r++){const row=rows[r];if(row&&row[iRef])map.set(String(row[iRef]).trim(),String(row[iH]||"").trim());}
    /* C6 (23/10/2026): columna BROKER (TT = tastytrade, IB = Interactive Brokers) para la conciliación con los extractos de tastytrade */
    if(iRef>=0&&iB>=0)for(let r=hdr+1;r<rows.length;r++){const row=rows[r];if(row&&row[iRef])brk.set(String(row[iRef]).trim(),String(row[iB]||"").trim().toUpperCase());}
    positions.forEach(p=>{p.historyRaw=map.get(p.ref)||"";p.broker=brk.get(p.ref)||"";});
    return positions;
  }
  return {loadAll,parseCSV,normalizePositions,normalizeSPY,attachHistory};
})();
