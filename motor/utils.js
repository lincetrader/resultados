/* COPIA LITERAL de trading-platform-v2/js/core/utils.js (tools/sincronizar-motor.mjs). No editar aquí. */
/* utils.js · Portado LITERAL del bloque UTILS de trading-platform/Plataforma.html (C0, 15/10/2026). No cambiar la lógica sin rehacer el test de paridad. */
export const U = (function(){
  function parseNumber(raw){
    if(raw==null) return null;
    if(typeof raw==="number") return isFinite(raw)?raw:null;
    let s=String(raw).trim();
    if(s===""||s==="-"||s==="—"||s==="#N/A"||s==="#VALUE!") return null;
    let neg=false;
    if(/^\(.*\)$/.test(s)){neg=true;s=s.slice(1,-1);}
    if(/[-−]/.test(s)) neg=true;
    s=s.replace(/[^0-9.]/g,"");
    if(s===""||s===".") return null;
    let n=parseFloat(s);
    if(!isFinite(n)) return null;
    return neg?-n:n;
  }
  const parsePercent=parseNumber;
  /* STOP con historial (formato Bitacora 2.0 desde 24/08/2026):
       "43.39"                                        -> stop de apertura, nunca movido (sin fecha: es la del trade)
       "43.39 | 2026-08-13: 46.12 | 2026-08-19: 48"   -> primero = apertura (sin fecha); siguientes = FECHA: precio
     Devuelve {initial, current, history:[{iso,price}], moves}. initial define la R; current es el stop vigente al cierre. */
  function parseStopHistory(raw){
    const empty={initial:null,current:null,history:[],moves:0};
    if(raw==null) return empty;
    const s=String(raw).trim();
    if(s===""||s==="-"||s==="—"||s==="#N/A"||s==="#VALUE!") return empty;
    const hist=[];
    s.split("|").forEach((partRaw,i)=>{
      const part=partRaw.trim(); if(!part) return;
      const m=part.match(/^(\d{4}-\d{2}-\d{2})\s*:\s*(.+)$/);
      const iso=m?m[1]:null;
      const price=parseNumber(m?m[2]:part);
      if(price==null||!(price>0)) return;
      hist.push({iso:iso,price:price});
    });
    if(!hist.length) return empty;
    return {initial:hist[0].price,current:hist[hist.length-1].price,history:hist,moves:hist.length-1};
  }
  function parseDMY(raw){if(!raw)return null;const s=String(raw).trim().split(" ")[0];const m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);if(!m)return null;let d=+m[1],mo=+m[2],y=+m[3];if(y<100)y+=2000;const dt=new Date(y,mo-1,d);return isNaN(dt.getTime())?null:dt;}
  function parseMDY(raw){if(!raw)return null;const s=String(raw).trim().split(" ")[0];const m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);if(!m)return null;let mo=+m[1],d=+m[2],y=+m[3];if(y<100)y+=2000;const dt=new Date(y,mo-1,d);return isNaN(dt.getTime())?null:dt;}
  function isoDate(dt){if(!dt)return null;const y=dt.getFullYear();const m=String(dt.getMonth()+1).padStart(2,"0");const d=String(dt.getDate()).padStart(2,"0");return y+"-"+m+"-"+d;}
  const sum=a=>a.reduce((x,y)=>x+y,0);
  const mean=a=>a.length?sum(a)/a.length:0;
  function median(a){if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y);const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;}
  function stdPop(a){if(a.length<1)return 0;const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)*(x-m))));}
  function groupBy(a,f){const m=new Map();for(const it of a){const k=f(it);if(!m.has(k))m.set(k,[]);m.get(k).push(it);}return m;}
  function fmtMoney(n,d=0){if(n==null||!isFinite(n))return"—";const s=n<0?"-":"";return s+"$"+Math.abs(n).toLocaleString("es-ES",{minimumFractionDigits:d,maximumFractionDigits:d});}
  function fmtNum(n,d=1){if(n==null||!isFinite(n))return"—";return n.toLocaleString("es-ES",{minimumFractionDigits:d,maximumFractionDigits:d});}
  function fmtPct(n,d=1){if(n==null||!isFinite(n))return"—";return n.toFixed(d)+"%";}
  const signClass=n=>n>0?"gain":n<0?"loss":"";
  function escHtml(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
  return {parseNumber,parsePercent,parseStopHistory,parseDMY,parseMDY,isoDate,sum,mean,median,stdPop,groupBy,fmtMoney,fmtNum,fmtPct,signClass,escHtml};
})();
