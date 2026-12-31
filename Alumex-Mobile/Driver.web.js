import {createPortal} from "react-dom";
import React,{useEffect,useRef,useState} from "react";

const styles=`
.gd{font:16px system-ui;color:#103954;overflow-wrap:anywhere}
.gd *{box-sizing:border-box}.gd input:not([type=checkbox]),.gd button{width:100%;font:inherit;border-radius:14px;padding:13px;margin:7px 0 12px;border:1px solid #bed3df}
.gd input{color:#123;background:white}.gd button{cursor:pointer;background:#153f65;color:white;font-weight:700}
.gd button:disabled{opacity:.55}.gd article{background:#e3f2fb;padding:18px;margin:15px 0;border-radius:20px}
.gd h2,.gd h3{margin:8px 0}.gd label{display:block;margin-top:10px}.gd summary{cursor:pointer;padding:10px;font-weight:700}
.gd .row{display:flex;gap:8px;flex-wrap:wrap}.gd .row button{width:auto;flex:1;font-size:14px}
.gd .msg{color:#9d2739;background:#fff0f1;padding:14px;border-radius:14px}
`;
async function photo(file){
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement("canvas");
 canvas.width=bitmap.width*scale; canvas.height=bitmap.height*scale;
 canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
 bitmap.close();
 return canvas.toDataURL("image/jpeg",.85);
}
export default function Driver({language,setLanguage,onExit}){
 const t=(a,b)=>language==="si"?b:a;
 const [data,set]=useState(null),[busy,wait]=useState(true),[err,error]=useState("");
 const [remember,save]=useState(false),[change,edit]=useState(false);
 const [history,show]=useState(false);
 const active=useRef(false);
 async function run(action,values={},file){
  if(active.current)return;
  active.current=true;wait(true);error("");
  try{
   const image=file?await photo(file):undefined;
   const r=await fetch("/driver-api",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Driver-App":"1"},body:JSON.stringify({action,remember,...values,image})});
   if(r.status===401){set(null);edit(false);if(action==="login")error(t("Check your username and password.","පරිශීලක නම සහ මුරපදය පරීක්ෂා කරන්න."));else if(data)error(t("Session ended. Sign in again.","නැවත පිවිසෙන්න."));return}
   if(!r.ok){
    error(r.status===429?t("Too many attempts. Wait 15 minutes.","මිනිත්තු 15ක් රැඳී සිටින්න."):
     r.status===422?t("Check the password or mileage entered.","මුරපදය හෝ කිලෝමීටර් අගය පරීක්ෂා කරන්න."):
     r.status===409?t("Trip changed. Refresh first.","ගමන වෙනස් වී ඇත. නැවත ලබාගන්න."):
     t("Could not confirm. Refresh before retrying.","තහවුරු කළ නොහැක. නැවත ලබාගන්න."));return
   }
   const result=await r.json();
   if(action==="logout"){set(null);edit(false);save(false);onExit();return}
   set(result);edit(false);
  }catch{error(t("Check the photo and driver server connection.","ඡායාරූපය සහ සේවාදායක සබැඳිය පරීක්ෂා කරන්න."))}
  finally{wait(false);active.current=false}
 }
 useEffect(()=>{run("session")},[]);
 const changing=data&&(data.change||change);
 const labels={
 "Pending Security":t("Awaiting Security","ආරක්ෂක අනුමැතිය සඳහා"),
 "Vehicle Released":t("Enter starting mileage","ආරම්භක අගය ඇතුළත් කරන්න"),
 "Pending Security Start Mileage Verification":t("Waiting for starting mileage verification","ආරම්භක අගය තහවුරු කරන තෙක්"),
 "Trip In Progress":t("Trip in progress","ගමන සිදුවෙමින් පවතී"),
 "Pending Security Verification":t("Waiting for return verification","අවසන් අගය තහවුරු කරන තෙක්"),
 "Completed":t("Completed","සම්පූර්ණයි")};
 const trips=data?.trips?.filter(x=>(x.status==="Completed")===history)||[];
 const content=<div className="gd">
 <style>{styles}</style>
 {data&&<><header style={{background:"linear-gradient(125deg,#176184,#26396a)",padding:22,borderRadius:22,color:"white"}}>
 <small>ALUMEX · {t("DRIVER","රියදුරු")}</small><h2>{data.name}</h2></header>
 <div className="row"><button disabled={busy} onClick={()=>setLanguage(language==="si"?"en":"si")}>{t("සිංහල","English")}</button>
 {!data.change&&<button disabled={busy} onClick={()=>{edit(!change);error("")}}>{change?t("Back","ආපසු"):t("Password","මුරපදය")}</button>}
 <button disabled={busy} onClick={()=>run("logout")}>{t("Sign out","ඉවත් වන්න")}</button></div></>}
 {err&&<p className="msg" role="alert">{err}</p>}
 {busy&&<p role="status">{t("Please wait…","රැඳී සිටින්න…")}</p>}
 {(!data||changing)?<form key={changing?"change":"login"} onSubmit={e=>{
 e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));
 if(changing&&(f.next!==f.confirm||f.next===f.password||[...f.next].length<12)){error(t("Use a different matching password of at least 12 characters.","අවම අක්ෂර 12ක වෙනස් මුරපදයක් දෙවරක් ඇතුළත් කරන්න."));return}
 delete f.confirm;run(changing?"change":"login",f);
 }}>
 <h2>{changing?t("Change password","මුරපදය වෙනස් කරන්න"):t("Driver login","රියදුරු පිවිසුම")}</h2>
 {!changing&&<label>{t("Username","පරිශීලක නම")}<input required name="username" autoCapitalize="none" autoComplete="username"/></label>}
 <label>{t("Current password","වත්මන් මුරපදය")}<input required name="password" type="password" autoComplete="current-password"/></label>
 {changing&&<><label>{t("New password (12+ characters)","නව මුරපදය (අක්ෂර 12 හෝ වැඩි)")}<input required minLength={12} name="next" type="password" autoComplete="new-password"/></label>
 <label>{t("Confirm password","මුරපදය තහවුරු කරන්න")}<input required name="confirm" type="password" autoComplete="new-password"/></label></>}
 <label><input type="checkbox" checked={remember} onChange={e=>save(e.target.checked)}/> {t("Remember me for 30 days on this device","මෙම උපාංගයේ දින 30ක් මතක තබාගන්න")}</label>
 <button disabled={busy}>{changing?t("Save password","සුරකින්න"):t("Sign in","පිවිසෙන්න")}</button>
 </form>:<>
 <div className="row"><button disabled={busy} onClick={()=>show(!history)}>{history?t("← Assigned trips","← පවරා ඇති ගමන්"):t("Trip history","ගමන් ඉතිහාසය")}</button>
 <button disabled={busy} onClick={()=>run("session")}>{t("Refresh","නැවත ලබාගන්න")}</button></div>
 <h2>{history?t("Trip history","ගමන් ඉතිහාසය"):t("My assigned trips","මගේ ගමන්")}</h2>
 {!trips.length&&<article>{t("No trips here.","ගමන් නොමැත.")}</article>}
 {trips.map(x=>{
 const start=x.status==="Vehicle Released",end=x.status==="Trip In Progress";
 return <article key={x.request_id+x.status} style={{background:end?"#dff4e9":start?"#ece9fc":"#e3f2fb"}}>
 <small>{x.request_id} · {x.plant}</small><h3>{x.vehicle_number} → {x.destination}</h3>
 <p>{x.travel_date} · {x.start_time} – {x.end_time}</p><strong>{labels[x.status]}</strong>
 {x.start_mileage&&<p>{x.start_mileage} km {x.end_mileage&&"→ "+x.end_mileage+" km"}</p>}
 {x.distance_km&&<p>{t("Distance","දුර")} · {x.distance_km} km</p>}
 {(start||end)&&(!data.drive?<p>{t("Photo uploads need Google Drive setup (Step 46).","ඡායාරූප සඳහා Google Drive සකසන්න (46).")}</p>:
 <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(start?"start":"finish",{id:x.request_id,reading:f.get("reading")},f.get("photo"))}}>
 <label>{start?t("Starting mileage","ආරම්භක අගය"):t("Ending mileage","අවසන් අගය")} (km)<input required type="number" min={end?x.start_mileage:0} step=".01" name="reading"/></label>
 <label>{t("Odometer photo","මීටරයේ ඡායාරූපය")}<input required type="file" accept="image/*" capture="environment" name="photo"/></label>
 <button disabled={busy}>{t("Send for Security verification","ආරක්ෂක අංශයට යවන්න")}</button></form>)}
 </article>})}</>}
 </div>;
 return data?createPortal(<div style={{position:"fixed",inset:0,zIndex:9999,background:"white",overflowY:"auto"}}><div style={{maxWidth:720,margin:"auto",padding:20}}>{content}</div></div>,document.body):content;
}
