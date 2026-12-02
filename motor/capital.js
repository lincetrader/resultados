/* capital.js · Sustituto del de la v2 SIN bróker: siempre el capital base fijo (el uso por defecto de la v2,
   el validado contra la hoja Métricas). Lo importa metrics.js. */
import {CFG} from "./config.js";
export function capital(account){return CFG.capitalBase[account]||CFG.capitalBase.TOTAL;}
