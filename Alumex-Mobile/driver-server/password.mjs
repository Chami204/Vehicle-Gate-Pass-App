import {scrypt,randomBytes,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=(password,salt)=>promisify(scrypt)(password,Buffer.from(salt,'hex'),64,{N:32768,r:8,p:1,maxmem:67108864});
export async function matches(password,hash){
 const valid=/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash||'');
 const [salt,digest]=valid?hash.split(':'):['00'.repeat(16),'00'.repeat(64)];
 return timingSafeEqual(await derive(password,salt),Buffer.from(digest,'hex')) && valid;
}
export async function makeHash(password){
 const salt=randomBytes(16).toString('hex');
 return salt+':'+(await derive(password,salt)).toString('hex');
}
