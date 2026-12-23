// Local test only. Start explicitly in a separate terminal; Ctrl+C pauses it.
const { readFileSync, writeFileSync, mkdirSync, existsSync } = require("node:fs");
const { randomBytes } = require("node:crypto");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const dir=join(process.cwd(),".fourbridges-local");
const path=join(dir,"mail-worker.json");
function stop(message){console.error(message);process.exit(1);}
const git=(args)=>spawnSync("git",args,{encoding:"utf8"});
const branch=git(["branch","--show-current"]).stdout?.trim();
if(!["feature/contact-v2","develop"].includes(branch)||/FourBridges-(Demo|Visual)/i.test(process.cwd())||
  git(["rev-parse","--show-prefix"]).stdout?.trim()!==""||
  git(["check-ignore","-q","--",".fourbridges-local/mail-worker.json"]).status!==0||
  git(["check-ignore","-q","--",".fourbridges-local/gmail-test.json"]).status!==0||
  git(["ls-files","--",".fourbridges-local/mail-worker.json",".fourbridges-local/gmail-test.json"]).stdout?.trim())
  stop("Ejecuta este trabajador solo en la raiz de desarrollo FourBridges y conserva las credenciales fuera de Git.");
const port=process.argv[2]||"3000";
if(!/^\d{1,5}$/.test(port)||Number(port)<1||Number(port)>65535) stop("Puerto invalido.");
if(!existsSync(join(dir,"gmail-test.json")))stop("Primero configura Gmail de prueba.");
mkdirSync(dir,{recursive:true});
if(!existsSync(path)){
  try{writeFileSync(path,JSON.stringify({secret:randomBytes(32).toString("hex"),since:Date.now()}),{mode:0o600,flag:"wx"});}
  catch(error){if(error.code!=="EEXIST")stop("No se pudo crear la configuracion local del trabajador.");}
}
let config;
try{config=JSON.parse(readFileSync(path,"utf8"));}
catch{stop("Configuracion local del trabajador invalida.");}
if(typeof config.secret!=="string"||! /^[a-f0-9]{64}$/.test(config.secret)||!Number.isSafeInteger(config.since)||config.since<=0||config.since>Date.now())
  stop("Configuracion local del trabajador invalida.");
const origin="http://127.0.0.1:"+Number(port);
const labels={request:"Solicitud para la asesora",receipt:"Acuse de recibo",payment:"Instrucciones de pago",rejected:"Solicitud no aprobada",confirmation:"Confirmacion",reminder:"Recordatorio"};
let active=true;
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>{active=false;});
console.log("Four Bridges · Envio automatico de PRUEBA.");
console.log("Solo a tu Gmail configurado. No se enviaran solicitudes anteriores a la primera activacion.");
console.log("Servidor: "+origin+" | Ctrl+C para detener.");
let lastError="";
async function main(){
  while(active){
    let wait=5000;
    try{
      const response=await fetch(origin+"/api/local-mail/worker",{method:"POST",
        headers:{Authorization:"Bearer "+config.secret,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(90000),redirect:"error"});
      const result=await response.json().catch(()=>({}));
      if(response.status===403||response.status===404){stop("Trabajador no autorizado o servidor incorrecto. Revisa la version y el puerto.");}
      if(result.code==="gmail_not_configured"||result.outcome==="gmail_auth"){stop("Gmail no configurado o autenticacion rechazada. Corrige el archivo y vuelve a iniciar.");}
      if(!response.ok||!result.success)throw Error("Servidor no disponible");
      if(lastError)console.log("Conexion restablecida.");
      lastError="";
      if(result.outcome==="sent"){console.log(new Date().toLocaleTimeString()+" · Gmail acepto: "+(labels[result.kind]||"Mensaje"));wait=1000;}
      if(result.outcome==="delivery_uncertain")console.log("Envio no confirmado. Revisa Gmail; no se reintentara automaticamente ese mensaje.");
    }catch{
      const message="No se pudo completar el ciclo. Se reintentara la consulta de la cola (no los envios inciertos).";
      if(lastError!==message)console.log(message);
      lastError=message;wait=10000;
    }
    if(active)await delay(wait);
  }
  console.log("Trabajador detenido.");
}
main().catch(()=>stop("No se pudo iniciar el trabajador."));
