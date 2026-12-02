/* COPIA LITERAL de trading-platform-v2/js/core/exclusions.js (tools/sincronizar-motor.mjs). No editar aquí. */
/* exclusions.js · Exclusiones por REF (ocultar operaciones puntuales de TODA la plataforma). Misma API y misma lógica
   de filtrado que la v1 (list, isExcluded, add, remove, setActive). NO modifica la Bitácora.
   Cambio v2 (decisión C0): persistencia en archivo — server.py guarda datos/exclusiones.json en la carpeta del proyecto
   (GET/POST /api/exclusiones). localStorage queda solo como copia de respaldo si el servidor no responde.
   Sin E/S al importar: app.js llama a load(). En node (tests) funciona solo en memoria. */
import {CFG} from "./config.js";

export const EXCLUDE = (function(){
  const LSKEY="tp2-excluded-trades";
  let items=[]; /* {ref,ticker,dateCloseIso,cash,active} */
  let source="sin cargar";
  const listeners=new Set();
  const online=()=>typeof window!=="undefined"&&typeof location!=="undefined"&&location.protocol!=="file:";
  function sanitize(a){return Array.isArray(a)?a.filter(i=>i&&i.ref).map(i=>({ref:String(i.ref),ticker:i.ticker||"",dateCloseIso:i.dateCloseIso||"",cash:Number(i.cash)||0,active:i.active!==false})):[];}
  function lsRead(){try{const raw=localStorage.getItem(LSKEY);return raw?JSON.parse(raw):null;}catch(e){return null;}}
  function lsWrite(){try{localStorage.setItem(LSKEY,JSON.stringify(items));}catch(e){}}
  function emit(){listeners.forEach(f=>{try{f(status());}catch(e){console.error(e);}});}
  async function load(){
    if(online()){
      try{const r=await fetch(CFG.v2.api.exclusions,{cache:"no-store"});
        if(r.ok){const j=await r.json();items=sanitize(j.items);source="archivo";lsWrite();emit();return;}}catch(e){}
    }
    const c=lsRead();items=sanitize(c);source=c?"navegador (servidor no disponible)":"vacío";emit();
  }
  async function persist(){
    lsWrite();emit();
    if(!online())return;
    try{const r=await fetch(CFG.v2.api.exclusions,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items})});
      source=r.ok?"archivo":"navegador (no se pudo guardar en archivo)";}
    catch(e){source="navegador (no se pudo guardar en archivo)";}
    emit();
  }
  function list(){return items.slice();}
  function isExcluded(ref){if(!ref)return false;for(let i=0;i<items.length;i++){if(items[i].ref===ref)return items[i].active;}return false;}
  function add(p){if(!p||!p.ref)return;if(items.some(i=>i.ref===p.ref))return;items.push({ref:p.ref,ticker:p.ticker||"",dateCloseIso:p.dateCloseIso||"",cash:p.cash||0,active:true});persist();}
  function remove(ref){items=items.filter(i=>i.ref!==ref);persist();}
  function setActive(ref,val){const it=items.find(i=>i.ref===ref);if(it){it.active=!!val;persist();}}
  function status(){return {source,total:items.length,active:items.filter(i=>i.active).length};}
  function onChange(f){listeners.add(f);return()=>listeners.delete(f);}
  return {load,list,isExcluded,add,remove,setActive,status,onChange};
})();
