/* COPIA LITERAL de trading-platform-v2/js/core/metrics.js (tools/sincronizar-motor.mjs). No editar aquí. */
/* metrics.js · Portado del bloque METRICS de Plataforma.html (C0). ÚNICO cambio: el capital sale de capital() (misma cifra: capital base fijo).
   Exclusiones: mismo EXCLUDE.isExcluded(ref) que la v1. Validado con tests/paridad.test.mjs. */
import {U} from "./utils.js";
import {CFG} from "./config.js";
import {EXCLUDE} from "./exclusions.js";
import {capital} from "./capital.js";

export const METRICS = (function(){
  function filterSubset(pos,sel){const acc=sel.account||"TOTAL";const yr=sel.year;const su=sel.subject||null;
    return pos.filter(p=>{if(p.state!==CFG.states.close)return false;if(EXCLUDE.isExcluded(p.ref))return false;if(su&&p.subject!==su)return false;if(acc!=="TOTAL"&&p.account!==acc)return false;if(yr&&yr!=="Histórico"){if(p.year!==Number(yr))return false;}return true;});}
  function dailySeries(sub){const by=U.groupBy(sub.filter(p=>p.dateCloseIso),p=>p.dateCloseIso);
    const iso=[...by.keys()].sort();const net=iso.map(d=>by.get(d).reduce((a,p)=>a+(p.cash||0),0));
    const cum=[];net.reduce((a,v,i)=>cum[i]=a+v,0);return {isoDates:iso,net,cum};}
  function maxDrawdown(cum){if(!cum.length)return 0;let peak=0,mdd=0;for(const v of cum){if(v>peak)peak=v;const dd=v-peak;if(dd<mdd)mdd=dd;}return mdd;} /* pico arranca en 0 (SCAN(0,...)) */
  function currentDrawdown(cum){if(!cum.length)return 0;let peak=0;for(const v of cum){if(v>peak)peak=v;}return cum[cum.length-1]-peak;} /* 0 si estamos en pico, negativo si estamos por debajo */
  function maxStreak(net,pos){let best=0,cur=0;for(const v of net){const hit=pos?v>0:v<0;if(hit){cur++;if(cur>best)best=cur;}else cur=0;}return best;}
  function compute(pos,sel){
    const sub=filterSubset(pos,sel);const cap=capital(sel.account); /* v1: CFG.capitalBase[sel.account]||CFG.capitalBase.TOTAL */
    const operaciones=sub.length;const neto=U.sum(sub.map(p=>p.cash||0));
    const wins=sub.filter(p=>(p.cash||0)>0);const losses=sub.filter(p=>(p.cash||0)<0);
    const winRate=operaciones?wins.length/operaciones*100:0;
    const gP=U.sum(wins.map(p=>p.cash));const gL=U.sum(losses.map(p=>p.cash));
    const profitFactor=gL!==0?gP/Math.abs(gL):0;
    const avgGain=wins.length?U.mean(wins.map(p=>p.cash)):0;const avgLoss=losses.length?U.mean(losses.map(p=>p.cash)):0;
    const winsRoi=wins.map(p=>p.roi).filter(v=>v!=null);const lossesRoi=losses.map(p=>p.roi).filter(v=>v!=null);
    const avgGainPct=winsRoi.length?U.mean(winsRoi):0;const avgLossPct=lossesRoi.length?U.mean(lossesRoi):0;
    const profitability=operaciones?neto/operaciones:0;const rr=avgLoss!==0?avgGain/Math.abs(avgLoss):0;
    const roiV=sub.map(p=>p.roi).filter(v=>v!=null);const roiMedio=roiV.length?U.mean(roiV):0;
    const dV=sub.map(p=>p.days).filter(v=>v!=null);const medianaDias=U.median(dV);
    const efi=(profitFactor>0)?(1-1/profitFactor)*100:0; /* % EFI = 1 - 1/Profit Factor (formula real de la hoja) */
    const ds=dailySeries(sub);const mdd=maxDrawdown(ds.cum);const curDD=currentDrawdown(ds.cum);
    const meanD=ds.net.length?U.mean(ds.net):0;const stdD=U.stdPop(ds.net);const neg=ds.net.filter(v=>v<0);const stdN=U.stdPop(neg);const sq=Math.sqrt(CFG.tradingDays);
    const sharpe=stdD!==0?meanD/stdD*sq:0;const sortino=stdN!==0?meanD/stdN*sq:0;
    const streakWins=maxStreak(ds.net,true);const streakLosses=maxStreak(ds.net,false);
    const maxWinner=ds.net.length?Math.max.apply(null,ds.net):0;const maxLoser=ds.net.length?Math.min.apply(null,ds.net):0; /* por DIA (MAX/MIN del neto diario) */
    const cagrFrac=cap?neto/cap:0;const cagr=cagrFrac*100;const absDD=Math.abs(mdd);
    const recovery=absDD!==0?neto/absDD:0;const ddPct=cap?absDD/cap:0;const mar=ddPct!==0?cagrFrac/ddPct:0;
    return {sel:{...sel,capitalBase:cap},subset:sub,daily:ds,maxDrawdownAbs:mdd,currentDD:curDD,
      kpis:{operaciones,medianaDias,neto,winRate,profitFactor,avgGain,avgLoss,avgGainPct,avgLossPct,profitability,roiMedio,cagr,rr,maxDrawdown:mdd,maxWinner,maxLoser,recovery,mar,sharpe,streakWins,streakLosses,efi,sortino}};
  }
  return {compute,filterSubset,dailySeries};
})();
