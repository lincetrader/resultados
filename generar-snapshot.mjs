/* generar-snapshot.mjs · Calcula snapshot.json para la tarjeta pública (solo % y ratios, nunca importes).
   Uso:  CONFIG_PRIVADA='{"positions":"…","spy":"…","capital":{"ACTIVE":…,"RETIREMENT":…},"excluir":["REF",…]}' \
         node generar-snapshot.mjs [salida.json]
   Pruebas sin red: POSITIONS_FILE=ruta.csv SPY_FILE=ruta.csv (en vez de descargar las URL).
   Fórmulas: motor/ = copia literal del núcleo de la plataforma v2 (METRICS validado contra la hoja Métricas).
   REGLA: este script NUNCA imprime importes, capital ni URL. Los registros de GitHub Actions son públicos. */
import fs from "node:fs";
import path from "node:path";
import {CFG} from "./motor/config.js";
import {SHEETS} from "./motor/sheets.js";
import {METRICS} from "./motor/metrics.js";
import {EXCLUDE} from "./motor/exclusions.js";

const OUT=process.argv[2]||"_site/snapshot.json";
const SECT_CACHE=process.env.SECTORES_CACHE||"cache/sectores.json";
const SUBJECT="ART";
/* Pestañas de la web. Cada una es un filtro sobre la Bitácora (cuenta + subcuentas) con su capital base, que llega
   en CONFIG_PRIVADA.capital[clave]. Retirement = todo RETIREMENT salvo AUTOTRADING (el bot) y HOLD (largo plazo).
   AutoNexus = subcuenta AUTOTRADING (el bot Nexus Equities de Tradeknowlogy); el criterio es la subcuenta, no la
   etiqueta #Fuente: Auto-Nexus, porque hay operaciones del bot sin etiquetar. */
/* 17/12/2026: el bot vuelve a Retirement (sin pestaña propia). Sus filas llevan b:1 (icono 🤖 en la web) y Retirement
   trae «partes» (sin bot / bot) para la casilla «Ver AutoNexus por separado». Métricas: siempre conjuntas. */
const PRIMER_ANIO=2026;  /* primer año del desplegable; se calculan todos hasta el actual en cada ejecución */
const BOT={sub:"AUTOTRADING",clave:"AUTONEXUS",nombre:"AutoNexus",objetivo:10,
  claim:"bot automático (Nexus Equities de Tradeknowlogy) que opera dentro de esta cuenta"};
const esBot=p=>p.subaccount===BOT.sub;
const CUENTAS={
  ACTIVE:{label:"ACTIVE",cuenta:"ACTIVE",sinSubcuentas:[],
    claim:"Metodología: Growth Investing + Momentum aplicados a swing trading"},
  RETIREMENT:{label:"RETIREMENT",cuenta:"RETIREMENT",sinSubcuentas:["HOLD"],conBot:true,
    claim:"Metodología: núcleo de ETFs por tendencia + swing trading en ETFs sectoriales y Mega Caps + venta de primas + bot automático"}
};
const enPestana=(p,c)=>p.account===c.cuenta&&!c.sinSubcuentas.includes(p.subaccount);
const LISTA={estrategia:"EQUITIES",sinTickers:["SGOV"],sinSubcuentas:["INCOME","HOLD"],visibles:10};
/* Cerradas: todas las del año, de la más reciente a la más antigua; la web enseña las 10 primeras y un botón «Ver todas». */
/* Sectores de ETF (hoja SECTORES de la Bitácora; mismo mapa que Compartir.html). Yahoo no da sector a los ETF. */
const ETF={"XLB":"Basic Materials","SPY":"Large Cap","XLI":"Industrials","XLU":"Utilities","TLT":"Bond","XLY":"Consumer Cyclical",
  "XLK":"Technology","XLV":"Healthcare","XLP":"Consumer Defensive","XLC":"Communication Services","IWM":"Small Cap","XLF":"Financial",
  "XRT":"Real Estate","XLE":"Energy","QQQ":"Technology","XOP":"Energy","GLD":"Basic Materials","IAU":"Basic Materials","SMH":"Technology",
  "SPLG":"Large Cap","FXI":"Large Cap","XME":"Metals & Mining","GDX":"Basic Materials","EWY":"Large Cap","EEM":"Large Cap","BITO":"Divisa",
  "VTI":"Large Cap","TMF":"Bond","BIL":"Bond","IGV":"Technology","IWB":"Small Cap","CIBR":"Technology","SCHD":"Large Cap","SCHG":"Large Cap",
  "SLV":"Basic Materials","URA":"Basic Materials","SGOV":"Bond","TQQQ":"Technology 3X","SOXL":"Technology 3X","LIT":"Basic Materials",
  "XBI":"Healthcare","IBIT":"Divisa","IWN":"Small Cap","IWS":"Mid Cap","IPO":"Technology","DIA":"Large Cap","HYG":"Bond","LQD":"Bond",
  "VWO":"Large Cap","EFA":"Large Cap","ARKK":"Technology","ARKG":"Healthcare","SOXX":"Technology","IBB":"Healthcare","KRE":"Financial",
  "VNQ":"Real Estate","KWEB":"Technology","XLRE":"Real Estate","HNDL":"Technology","IVE":"Large Cap","DGRO":"Large Cap","IVW":"Large Cap",
  "VIG":"Large Cap","VYM":"Large Cap","IEF":"Bond","MAGS":"Large Cap","RSP":"Large Cap"};

const r3=x=>(x==null||!isFinite(x))?null:Math.round(x*1000)/1000;
const iso=d=>{const p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());};

/* ---------- descarga (sin imprimir la URL) ---------- */
async function texto(urlOrFile,file,label){
  if(file)return fs.readFileSync(file,"utf8");
  if(!urlOrFile)return "";
  for(let i=1;i<=3;i++){
    try{const r=await fetch(urlOrFile,{redirect:"follow",signal:AbortSignal.timeout(30000)});
      if(!r.ok)throw new Error("HTTP "+r.status);const t=await r.text();if(!t.trim())throw new Error("vacío");return t;}
    catch(e){console.log(label+": intento "+i+" fallido ("+e.message+")");if(i<3)await new Promise(s=>setTimeout(s,5000*i));}
  }
  throw new Error(label+": no se pudo descargar");
}

/* ---------- sectores: caché + Yahoo (cookie + crumb) + mapa de ETF ---------- */
async function yahooSectores(tickers){
  if(!tickers.length)return {};
  const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";
  try{
    const r0=await fetch("https://fc.yahoo.com",{headers:{"User-Agent":UA},redirect:"manual",signal:AbortSignal.timeout(15000)}).catch(()=>null);
    const ck=r0?(r0.headers.getSetCookie?r0.headers.getSetCookie():[]).map(c=>c.split(";")[0]).join("; "):"";
    const rc=await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb",{headers:{"User-Agent":UA,Cookie:ck},signal:AbortSignal.timeout(15000)});
    const crumb=(await rc.text()).trim();
    if(!rc.ok||!crumb||crumb.length>40)throw new Error("sin crumb");
    const out={};
    for(const t of tickers){
      try{const u="https://query2.finance.yahoo.com/v10/finance/quoteSummary/"+encodeURIComponent(t)+"?modules=assetProfile&crumb="+encodeURIComponent(crumb);
        const r=await fetch(u,{headers:{"User-Agent":UA,Cookie:ck,Accept:"application/json"},signal:AbortSignal.timeout(15000)});
        const j=await r.json();const s=(((j.quoteSummary||{}).result||[])[0]||{}).assetProfile||{};
        if(s.sector)out[t]=s.sector;}
      catch(e){}
    }
    console.log("Sectores Yahoo: "+Object.keys(out).length+" de "+tickers.length);
    return out;
  }catch(e){console.log("Sectores Yahoo no disponibles ("+e.message+"); se usa la caché y el mapa de ETF");return {};}
}
async function sectores(tickers){
  let cache={};try{cache=JSON.parse(fs.readFileSync(SECT_CACHE,"utf8"));}catch(e){}
  const falta=tickers.filter(t=>!cache[t]&&!ETF[t]);
  Object.assign(cache,await yahooSectores(falta));
  try{fs.mkdirSync(path.dirname(SECT_CACHE),{recursive:true});fs.writeFileSync(SECT_CACHE,JSON.stringify(cache,null,1));}catch(e){}
  return t=>{const v=cache[t];if(v&&!/^[\d.,\s$%-]+$/.test(String(v))&&v!=="Unknown")return v;return ETF[t]||"";};
}

/* ---------- listas de posiciones (misma regla que Compartir.html) ---------- */
function filtroBase(p,acc){
  return p.subject===SUBJECT&&p.account===acc&&!EXCLUDE.isExcluded(p.ref)&&
    !LISTA.sinTickers.includes(p.ticker)&&!LISTA.sinSubcuentas.includes(p.subaccount);
}
function abiertas(pos,acc,cap,sec,hoy){
  const l=pos.filter(p=>p.state===CFG.states.open&&filtroBase(p,acc)&&String(p.strategy).toUpperCase()===LISTA.estrategia);
  const rows=l.map(p=>({t:p.ticker,s:sec(p.ticker),d:p.dateOpen?Math.round((hoy-p.dateOpen)/864e5):(p.days??null),
    roi:r3(p.roi),a:r3(p.alpha),c:r3(Math.abs(p.netliq||0)/cap*100),...(esBot(p)?{b:1}:{})}))
    .sort((a,b)=>(b.roi??-1e9)-(a.roi??-1e9));
  return {rows,invertido:r3(l.reduce((s,p)=>s+Math.abs(p.netliq||0),0)/cap*100)};
}
function cerradas(pos,acc,cap,sec,year,hasta){
  /* c = % de la cuenta: en las cerradas NETLIQ está vacío; se usa Max Exposure (lo máximo que llegó a pesar) */
  return pos.filter(p=>p.state===CFG.states.close&&filtroBase(p,acc)&&p.dateCloseIso&&p.dateCloseIso.startsWith(year+"-")&&p.dateCloseIso<=hasta)
    .map(p=>({t:p.ticker,s:sec(p.ticker),d:p.days,roi:r3(p.roi),a:r3(p.alpha),e:r3(p.efi),c:p.maxExposure?r3(Math.abs(p.maxExposure)/cap*100):null,f:p.dateCloseIso,...(esBot(p)?{b:1}:{})}))
    .sort((a,b)=>a.f<b.f?1:a.f>b.f?-1:(b.roi??-1e9)-(a.roi??-1e9));
}
/* rentabilidad y curva de una parte de la cuenta, sobre el capital de la clave indicada */
function parte(vista,clave,year){
  const cap=CFG.capitalBase[clave];if(!(cap>0))return null;
  const m=METRICS.compute(vista.map(p=>({...p,account:clave})),{account:clave,year,subject:SUBJECT});
  const cum=m.daily.cum;
  return {rentPct:r3(m.kpis.cagr),peakPct:r3(Math.max(0,...cum)/cap*100),operaciones:m.kpis.operaciones,
    curva:{d:m.daily.isoDates,v:cum.map(c=>r3(c/cap*100))}};
}

/* ---------- principal ---------- */
const hoy=new Date();const year=hoy.getFullYear();
CFG.excluir.forEach(ref=>EXCLUDE.add({ref}));
/* Google a veces responde 200 con una página que no es el CSV (visto el 15/12/2026: SPY con 0 cierres). Se valida
   lo descargado y se reintenta; si sigue mal, el job falla y la web conserva los últimos datos buenos. */
async function cargar(url,file,label,parse,min){
  for(let i=1;i<=3;i++){
    const rows=parse(await texto(url,file,label));
    if(rows.length>=min)return rows;
    console.log(label+": descarga sin datos válidos ("+rows.length+" filas), intento "+i);
    if(file)break;await new Promise(s=>setTimeout(s,8000*i));
  }
  throw new Error(label+": sin datos válidos tras varios intentos; no se publica");
}
const positions=await cargar(CFG.sources.POSITIONS.url,process.env.POSITIONS_FILE,"POSITIONS",t=>SHEETS.normalizePositions(SHEETS.parseCSV(t)),20);
const spyRows=await cargar(CFG.sources.SPY.url,process.env.SPY_FILE,"SPY",t=>SHEETS.normalizeSPY(SHEETS.parseCSV(t)),20);

const yearAct=hoy.getFullYear();
const tks=[...new Set(positions.filter(p=>p.subject===SUBJECT&&p.ticker&&(p.state===CFG.states.open||(p.dateCloseIso&&p.dateCloseIso>=PRIMER_ANIO+"-01-01"))).map(p=>p.ticker))];
const sec=await sectores(tks);

const out={generado:hoy.toISOString(),year:yearAct,titulo:"Arturo - (2035) Especulación",anios:{},visibles:LISTA.visibles,
  bot:{nombre:BOT.nombre,objetivo:BOT.objetivo,claim:BOT.claim},
  dd:{aviso:CFG.riskThresholds.ddWarnPct,peligro:CFG.riskThresholds.ddDangerPct,limite:CFG.riskThresholds.ddMaxPct}};

for(let y=PRIMER_ANIO;y<=yearAct;y++){
  const actual=y===yearAct;
  const corte=actual?hoy:new Date(Date.UTC(y,11,31,22,0));const hasta=actual?iso(hoy):y+"-12-31";
  const spyR=spyRows.filter(p=>p.iso>=y+"-01-01"&&p.iso<=hasta);
  const base=spyR.length>1?spyR[0].close:null;
  const A={corte:corte.toISOString(),actual,cuentas:{},
    spy:base?{pct:r3((spyR[spyR.length-1].close/base-1)*100),d:spyR.map(p=>p.iso),v:spyR.map(p=>r3((p.close/base-1)*100))}:null};
  for(const acc of Object.keys(CUENTAS)){
    const C=CUENTAS[acc];const cap=CFG.capitalBase[acc];
    if(!(cap>0)){console.log(acc+": sin capital base en CONFIG_PRIVADA; pestaña omitida");continue;}
    /* vista de la pestaña: sus posiciones re-etiquetadas con la clave de la pestaña (METRICS filtra por p.account) */
    const vista=positions.filter(p=>enPestana(p,C)).map(p=>({...p,account:acc}));
    const m=METRICS.compute(vista,{account:acc,year:y,subject:SUBJECT});const k=m.kpis;const cum=m.daily.cum;
    const ab=actual?abiertas(vista,acc,cap,sec,hoy):null;const ce=cerradas(vista,acc,cap,sec,y,hasta);
    const D={label:C.label,claim:C.claim,conBot:!!C.conBot,objetivo:CFG.targets.annualPctByAccount[acc],
      kpis:{operaciones:k.operaciones,rentPct:r3(k.cagr),peakPct:r3(Math.max(0,...cum)/cap*100),
        winRate:r3(k.winRate),profitFactor:r3(k.profitFactor),rr:r3(k.rr),efi:r3(k.efi),sharpe:r3(k.sharpe),sortino:r3(k.sortino),
        recovery:r3(k.recovery),roiMedio:r3(k.roiMedio),avgGainPct:r3(k.avgGainPct),avgLossPct:r3(k.avgLossPct),
        medianaDias:r3(k.medianaDias),streakWins:k.streakWins,streakLosses:k.streakLosses,
        maxDDPct:r3(Math.abs(m.maxDrawdownAbs)/cap*100),curDDPct:r3(Math.abs(m.currentDD)/cap*100)},
      curva:{d:m.daily.isoDates,v:cum.map(c=>r3(c/cap*100))},
      abiertas:ab?ab.rows:null,invertido:ab?ab.invertido:null,cerradas:ce};
    if(C.conBot){
      const bot=parte(vista.filter(esBot),BOT.clave,y);
      if(bot&&bot.operaciones)D.partes={sinBot:parte(vista.filter(p=>!esBot(p)),acc,y),bot};
    }
    A.cuentas[acc]=D;
    console.log(y+" "+acc+": "+k.operaciones+" cerradas · "+(ab?ab.rows.length+" abiertas · ":"")+ce.length+" en la lista"+(D.partes?" · con desglose del bot":""));
  }
  out.anios[y]=A;
}
fs.mkdirSync(path.dirname(OUT)||".",{recursive:true});
fs.writeFileSync(OUT,JSON.stringify(out));
console.log("snapshot.json listo ("+EXCLUDE.list().length+" exclusiones)");
