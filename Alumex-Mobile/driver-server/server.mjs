import express from 'express';
import pg from 'pg';
import {randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {matches,makeHash} from './password.mjs';
const env=process.env;
const origin=env.DRIVER_ORIGIN||('https://'+env.CODESPACE_NAME+'-8082.'+env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN);
if(!env.PGHOST||!env.PGUSER||!env.PGPASSWORD||origin.includes('undefined')||!origin.startsWith('https://'))throw Error('Check server settings');
const pool=new pg.Pool({database:'postgres',max:4,ssl:{rejectUnauthorized:true,...(env.PGROOT?{ca:readFileSync(env.PGROOT)}:{})},connectionTimeoutMillis:8000});
pool.on('error',()=>console.error('Database connection closed'));
const app=express();
const cookie='__Host-gatedriver';
const opts={httpOnly:true,secure:true,sameSite:'strict',path:'/'};
const digest=x=>createHash('sha256').update(x).digest('hex');
function check(ok,status=400){if(!ok)throw Object.assign(Error(),{codeNum:status})}
async function throttle(name){
 const {rows}=await pool.query(`insert into gate_private.attempts as a values($1,now(),1)
 on conflict(name) do update set attempts=case when a.started<now()-interval '15 minutes' then 1 else a.attempts+1 end,
 started=case when a.started<now()-interval '15 minutes' then now() else a.started end returning attempts`,[name]);
 check(rows[0].attempts<=10,429);
}
app.use('/driver-api',(req,res,next)=>{
 console.log("===== DRIVER CONNECTION CHECK =====");
 console.log("Expected origin:", origin);
 console.log("Received origin:", req.get("origin"));
 console.log("Content type:", req.get("content-type"));
 console.log("Request method:", req.method);
 console.log("===================================");

 res.set('Cache-Control','no-store');
 
 const site = req.get("sec-fetch-site");

 const trusted = site
   ? site === "same-origin"
   : req.get("origin") === origin;

 if (
   !trusted ||
   req.get("X-Driver-App") !== "1" ||
   !req.is("application/json")
 ) {
   console.log("Driver request rejected", {
     site,
     originMatch: req.get("origin") === origin,
     headerPresent: req.get("X-Driver-App") === "1"
   });

   return res.status(403).json({
     error: "Driver connection verification failed"
   });
 }

 next();
},express.json({limit:'6mb'}));
app.post('/driver-api',async(req,res)=>{
 let db;
 try{
 const {action,username,password,next,remember,id,reading,image}=req.body;
 const token=digest(req.headers.cookie?.match(/(?:^|; *)__Host-gatedriver=([a-f0-9]{64})(?:;|$)/)?.[1]||'');
 if(action==='logout'){
 await pool.query('update public.driver_login_sessions set revoked_at=now() where token_hash=$1',[token]);
 res.clearCookie(cookie,opts);return res.json({});
 }
 const login=action==='login';
 const name=String(username||'').trim().toLowerCase();
 if(login||action==='change'){
 check(typeof password==='string'&&password.length<=1024);
 if(login)check(/^[a-z0-9_.-]{1,64}$/.test(name),401);
 await throttle(login?'user:'+name:'session:'+token);
 }
 db=await pool.connect();
 const q=async(sql,params=[]) => (await db.query(sql,params)).rows;
 await q('begin');
 const [d]=login?await q('select * from public.driver_accounts where username=$1 and is_active for update',[name]):
 await q(`select d.*,s.expires_at from public.driver_accounts d join public.driver_login_sessions s on d.id=s.driver_id
 where s.token_hash=$1 and s.revoked_at is null and s.expires_at>now() and d.is_active for update of d,s`,[token]);
 if(login||action==='change')check(await matches(password,d?.password_hash),login?401:422);
 check(d,401);
 let fresh,age;
 if(login||action==='change'){
 if(login)await q("delete from gate_private.attempts where name=$1",['user:'+name]);
 if(action==='change'){
 check(typeof next==='string'&&[...next].length>=12&&next.length<=1024&&next!==password,422);
 await q('update public.driver_accounts set password_hash=$1,must_change_password=false,password_changed_at=now() where id=$2',[await makeHash(next),d.id]);
 d.must_change_password=false;
 }
 fresh=randomBytes(32).toString('hex');
 age=d.must_change_password?900:remember===true?2592000:28800;
 await q("update public.driver_login_sessions set revoked_at=now() where token_hash=$1",[token]);
 await q("insert into public.driver_login_sessions(driver_id,token_hash,expires_at) values($1,$2,now()+$3::int*interval '1 second')",[d.id,digest(fresh),age]);
 }
 if(action==='start'||action==='finish'){
 check(!d.must_change_password,403);
 const start=action==='start';
 const [trip]=await q('select * from public.gate_passes where request_id=$1 and driver_username=$2 for update',[id,d.username]);
 check(trip&&trip.status===(start?'Vehicle Released':'Trip In Progress'),409);
 const valid=x=>typeof x==='string'&&/^[0-9]{1,9}([.][0-9]{1,2})?$/.test(x);
 check(valid(reading)&&(start||(valid(trip.start_mileage)&&Number(reading)>=Number(trip.start_mileage))),422);
 check(env.DRIVE_FOLDER_ID&&env.GOOGLE_APPLICATION_CREDENTIALS,503);
 check(typeof image==='string'&&image.startsWith('data:image/jpeg;base64,'));
 const bytes=Buffer.from(image.split(',')[1],'base64');
 check(bytes.length>100&&bytes.length<=4000000&&bytes.readUInt16BE(0)===65496);
 const {GoogleAuth}=await import('google-auth-library');
 const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/drive.file']});
 const boundary=randomBytes(16).toString('hex');
 const meta=JSON.stringify({name:id+'-'+action+'-'+Date.now()+'.jpg',parents:[env.DRIVE_FOLDER_ID]});
 const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+meta+'\r\n--'+boundary+'\r\nContent-Type: image/jpeg\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const result=await auth.request({url:'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id',method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},data:body,timeout:20000,retry:false});
 check(result.data?.id,502);
 const stamp="to_char(clock_timestamp() at time zone 'Asia/Colombo','YYYY-MM-DD HH24:MI:SS')";
 const fields=start?"start_mileage=$1,start_photo_id=$2,driver_started_at="+stamp:
 "end_mileage=$1,end_photo_id=$2,driver_completed_at="+stamp+",distance_km=($1::text::numeric-start_mileage::numeric)::text";
 await q("update public.gate_passes set "+fields+",status=$3,changed_by=$4,changed_as='Driver',change_note=$3,updated_at=now() where request_id=$5",
 [reading,result.data.id,start?'Pending Security Start Mileage Verification':'Pending Security Verification',d.username,id]);
 }
 const trips=d.must_change_password?[]:await q(`select request_id,travel_date,start_time,end_time,vehicle_number,destination,plant,status,start_mileage,end_mileage,distance_km
 from public.gate_passes where driver_username=$1 and status in ('Pending Security','Vehicle Released','Pending Security Start Mileage Verification','Trip In Progress','Pending Security Verification','Completed')
 order by (status='Completed'), case when status='Completed' then travel_date end desc, travel_date,start_time limit 100`,[d.username]);
 await q('commit');
 if(fresh)res.cookie(cookie,fresh,{...opts,...(remember===true&&!d.must_change_password?{maxAge:age*1000}:{})});
 res.json({name:d.driver_name,change:d.must_change_password,trips,drive:Boolean(env.DRIVE_FOLDER_ID&&env.GOOGLE_APPLICATION_CREDENTIALS)});
 }catch(e){
 if(db)await db.query('rollback').catch(()=>{});
 if(e.codeNum===401)res.clearCookie(cookie,opts);
 if(!e.codeNum)console.error('Driver service error',e.code||e.name);
 res.status(e.codeNum||500).json({});
 }finally{db?.release()}
});
app.use(express.static(fileURLToPath(new URL('../dist/',import.meta.url))));
await pool.query('select session_version from public.driver_accounts limit 0');
app.listen(8082,'0.0.0.0',()=>console.log('Open private port 8082',origin));
