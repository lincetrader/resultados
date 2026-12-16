/* sincronizar-motor.mjs · Copia el motor de cálculo de la plataforma v2 a la tarjeta pública.
   Uso (desde TRADER/Plataforma Trading/tarjeta-publica):  node tools/sincronizar-motor.mjs
   - Copia LITERAL utils.js, sheets.js, metrics.js y exclusions.js de trading-platform-v2/js/core → motor/.
     Así las fórmulas son las mismas que las validadas en la plataforma (paridad con la hoja Métricas).
   - Genera motor/config.js con SOLO la parte pública de CFG (columnas, estados, formatos de fecha, días de
     mercado). Las URL de la Bitácora, el capital base y las exclusiones NO se copian: llegan en tiempo de
     ejecución por la variable de entorno CONFIG_PRIVADA (secret de GitHub Actions).
   Ejecutar cada vez que cambie alguno de esos archivos en la v2 y volver a subir el repositorio. */
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const HERE=path.dirname(fileURLToPath(import.meta.url));
const ROOT=path.resolve(HERE,"..");
const CORE=path.resolve(ROOT,"..","trading-platform-v2","js","core");
const OUT=path.join(ROOT,"motor");
const LITERAL=["utils.js","sheets.js","metrics.js","exclusions.js"];

fs.mkdirSync(OUT,{recursive:true});
for(const f of LITERAL){
  const src=fs.readFileSync(path.join(CORE,f),"utf8");
  fs.writeFileSync(path.join(OUT,f),"/* COPIA LITERAL de trading-platform-v2/js/core/"+f+" (tools/sincronizar-motor.mjs). No editar aquí. */\n"+src);
}
const {CFG}=await import(pathToFileURL(path.join(CORE,"config.js")).href);
const pub={
  columns:CFG.columns,spyColumns:CFG.spyColumns,states:CFG.states,tradingDays:CFG.tradingDays,
  sources:{POSITIONS:{dateFormat:CFG.sources.POSITIONS.dateFormat},SPY:{dateFormat:CFG.sources.SPY.dateFormat}},
  localProxy:CFG.localProxy,v2:{api:{exclusions:CFG.v2.api.exclusions}},
  targets:{annualPctByAccount:CFG.targets.annualPctByAccount},
  riskThresholds:{ddWarnPct:CFG.riskThresholds.ddWarnPct,ddDangerPct:CFG.riskThresholds.ddDangerPct,ddMaxPct:CFG.riskThresholds.ddMaxPct}
};
const cfg=`/* config.js · GENERADO por tools/sincronizar-motor.mjs a partir de trading-platform-v2/js/core/config.js. No editar aquí.
   Solo lleva la parte pública. Lo privado (URL de la Bitácora, capital base, exclusiones) entra por la variable de
   entorno CONFIG_PRIVADA, que en GitHub es un secret cifrado. */
const PUB=${JSON.stringify(pub)};
function privada(){
  const raw=(typeof process!=="undefined"&&process.env&&process.env.CONFIG_PRIVADA)||"";
  if(!raw)throw new Error("Falta la variable de entorno CONFIG_PRIVADA");
  let j;try{j=JSON.parse(raw);}catch(e){throw new Error("CONFIG_PRIVADA no es un JSON válido");}
  if(!j.positions||!j.capital||!j.capital.ACTIVE||!j.capital.RETIREMENT)throw new Error("CONFIG_PRIVADA incompleta (positions, capital.ACTIVE, capital.RETIREMENT)");
  return j;
}
const P=privada();
export const CFG={...PUB,
  sources:{POSITIONS:{...PUB.sources.POSITIONS,url:P.positions},SPY:{...PUB.sources.SPY,url:P.spy||""}},
  /* Todas las claves de capital que traiga el secret (ACTIVE, RETIREMENT, AUTONEXUS…); TOTAL = ACTIVE + RETIREMENT como en la v2 */
  capitalBase:{...Object.fromEntries(Object.entries(P.capital).map(([k,v])=>[k,Number(v)])),TOTAL:Number(P.capital.ACTIVE)+Number(P.capital.RETIREMENT)},
  excluir:Array.isArray(P.excluir)?P.excluir.map(String):[]};
`;
fs.writeFileSync(path.join(OUT,"config.js"),cfg);
fs.writeFileSync(path.join(OUT,"capital.js"),`/* capital.js · Sustituto del de la v2 SIN bróker: siempre el capital base fijo (el uso por defecto de la v2,
   el validado contra la hoja Métricas). Lo importa metrics.js. */
import {CFG} from "./config.js";
export function capital(account){return CFG.capitalBase[account]||CFG.capitalBase.TOTAL;}
`);
console.log("Motor sincronizado:",LITERAL.join(", "),"+ config.js + capital.js");
