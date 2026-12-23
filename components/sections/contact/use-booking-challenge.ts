"use client";
import {useEffect,useRef,useState} from "react";
type Widget={render:(root:HTMLElement,options:Record<string,unknown>)=>string;reset:(id:string)=>void;remove:(id:string)=>void};
type TurnstileWindow=Window&{turnstile?:Widget};
let loading:Promise<Widget>|undefined;
function loadWidget(){
  const w=window as TurnstileWindow;
  if(w.turnstile)return Promise.resolve(w.turnstile);
  if(loading)return loading;
  loading=new Promise<Widget>((resolve,reject)=>{
    const script=document.createElement("script");script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";script.async=true;script.defer=true;
    const timeout=window.setTimeout(()=>{script.remove();reject(Error("Verification unavailable"));},20000);
    script.onload=()=>{window.clearTimeout(timeout);if(w.turnstile)resolve(w.turnstile);else reject(Error());};
    script.onerror=()=>{window.clearTimeout(timeout);script.remove();reject(Error());};
    document.head.append(script);
  }).catch(error=>{loading=undefined;throw error;});
  return loading;
}
export function useBookingChallenge(siteKey:string|undefined,locale:string,enabled:boolean){
  const root=useRef<HTMLDivElement>(null),widget=useRef<{api:Widget;id:string}|null>(null);
  const [token,setToken]=useState(""),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!enabled||!siteKey||!root.current)return;
    const node=root.current;let active=true;
    setToken("");setFailed(false);
    void loadWidget().then(api=>{
      if(!active)return;
      const id=api.render(node,{sitekey:siteKey,action:"booking_request","response-field":false,theme:"auto",size:"flexible",language:["es","en","pt"].includes(locale)?locale:"en",
        callback:(value:string)=>{if(active){setToken(value);setFailed(false);}},
        "expired-callback":()=>{if(active)setToken("");},
        "error-callback":()=>{if(active){setToken("");setFailed(true);}}});
      widget.current={api,id};
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;const current=widget.current;widget.current=null;if(current)try{current.api.remove(current.id);}catch{/* unmounted */}};
  },[siteKey,locale,enabled,attempt]);
  return {root,token:enabled?token:"",failed,retry:()=>setAttempt(x=>x+1),reset:()=>{setToken("");const current=widget.current;if(current)try{current.api.reset(current.id);}catch{setAttempt(x=>x+1);}}};
}
