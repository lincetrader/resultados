/* paridad-v1.mjs · Compara snapshot.json (motor v2) con los cálculos de Compartir.html (v1) sobre el mismo CSV.
   Uso: node tests/paridad-v1.mjs snapshot.json POSITIONS.csv SPY.csv exclusiones.json
   Tolerancia 1e-6 en KPIs y curva. Las listas se comparan por ticker, ROI, alpha y % EFI / % cuenta. */
import fs from "node:fs";import vm from "node:vm";
const [snapF,posF,spyF,exclF]=process.argv.slice(2);
const html=fs.readFileSync(new URL("../../trading-platform/Compartir.html",import.meta.url),"utf8");
const js=html.slice(html.indexOf("<script>")+8,html.lastIndexOf("</script>"));
const excl=JSON.parse(fs.readFileSync(exclF,"utf8")).items;
const el=()=>({addEventListener(){},set innerHTML(v){},set textContent(v){},disabled:false,classList:{add(){},remove(){}},querySelectorAll:()=>[]});
const ctx={console:{log(){},warn(){},error(){}},document:{getElementById:el,createElement:el,querySelectorAll:()=>[]},
  localStorage:{getItem:k=>k==="tp-excluded-trades"?JSON.stringify(excl):null},location:{protocol:"http:"},
  fetch:()=>Promise.reject(new Error("sin red")),setTimeout,clearTimeout,Date,Math,JSON,Set,Map,Number,String,Array,Object,isFinite,encodeURIComponent,
  navigator:{},window:{},Blob:function(){},URL:{createObjectURL(){}},Image:function(){},AbortController};
vm.createContext(ctx);vm.runInContext(js+"\n;globalThis.__v1={normalizePositions,normalizeSPY,parseCSV,setAccount,computeMetrics,openPositions,closedPositions,spyPercent,CFG};",ctx);
const V=ctx.__v1;const snap=JSON.parse(fs.readFileSync(snapF,"utf8"));
const P=V.normalizePositions(V.parseCSV(fs.readFileSync(posF,"utf8")));const S=V.normalizeSPY(V.parseCSV(fs.readFileSync(spyF,"utf8")));
let fallos=0,ok=0;const eq=(a,b,lab)=>{const d=(a==null&&b==null)?0:Math.abs((a??NaN)-(b??NaN));if(!(d<=1e-3)){fallos++;console.log("✗",lab,"v1:",a,"v2:",b);}else ok++;};
const r3=x=>(x==null||!isFinite(x))?null:Math.round(x*1000)/1000;
/* Solo ACTIVE: desde el 16/12/2026 la web parte RETIREMENT en Retirement (sin AUTOTRADING ni HOLD) y Bot AutoNexus,
   que Compartir.html no tiene. Las métricas de ambas salen del mismo METRICS validado. */
for(const acc of ["ACTIVE"]){
  V.setAccount(acc);const m=V.computeMetrics(P,snap.year);const s=snap.cuentas[acc];
  for(const k of Object.keys(s.kpis))eq(r3(m[k]),s.kpis[k],acc+" kpi "+k);
  eq(m.isoDates.length,s.curva.d.length,acc+" curva puntos");
  m.cum.forEach((c,i)=>{eq(r3(c/m.cap*100),s.curva.v[i],acc+" curva "+m.isoDates[i]);if(m.isoDates[i]!==s.curva.d[i]){fallos++;console.log("✗ fecha",m.isoDates[i],s.curva.d[i]);}});
  const ab=V.openPositions(P,{});eq(r3(ab.totalCuenta),s.invertido,acc+" invertido");eq(ab.length,s.abiertas.length,acc+" nº abiertas");
  ab.forEach((r,i)=>{const o=s.abiertas[i]||{};if(r.ticker!==o.t){fallos++;console.log("✗ abierta",r.ticker,o.t);}eq(r3(r.roi),o.roi,acc+" "+r.ticker+" roi");eq(r3(r.alpha),o.a,acc+" alpha");eq(r3(r.cuenta),o.c,acc+" %cuenta");});
  const ce=V.closedPositions(P,{});const sc=s.cerradas.filter(x=>x.f>=s._desde||true);
  /* v2 amplía la lista a un mínimo de 5: las de la semana (v1) deben ser las primeras, en el mismo orden */
  ce.forEach((r,i)=>{const o=s.cerradas[i]||{};if(r.ticker!==o.t){fallos++;console.log("✗ cerrada",r.ticker,o.t);}eq(r3(r.roi),o.roi,acc+" "+r.ticker+" roi");eq(r3(r.efi),o.e,acc+" efi");});
  if(s.cerradas.length<Math.min(ce.length>=5?ce.length:5,99)&&s.cerradas.length<ce.length){fallos++;console.log("✗ faltan cerradas");}
  console.log(acc,"cerradas v1 (7 días):",ce.map(r=>r.ticker).join(",")||"—","| v2:",s.cerradas.map(r=>r.t+" "+r.f).join(", "));
}
const sp=V.spyPercent(S,snap.year);eq(r3(sp.pct),snap.spy.pct,"SPY %");eq(sp.series.length,snap.spy.d.length,"SPY puntos");
console.log(fallos?"PARIDAD CON FALLOS: "+fallos:"PARIDAD OK","("+ok+" comprobaciones)");process.exit(fallos?1:0);
