'use strict';
const $ = id => document.getElementById(id);
const views = ['auth','dash','roles','section','loading'];
const groups = {approvals:['Department Manager','Vehicle Allocator','HR Manager'], operations:['Security','Driver']};
let config, session, timer, mode = 'login', pendingEmail = '', generation = 0;
let page = {route:'home', visit:0};
let origin;
let memoryToken = '';
const tokenStore = {
  getItem(key) { try { return localStorage.getItem(key) || memoryToken; } catch { return memoryToken; } },
  setItem(key,value) { memoryToken=value; try { localStorage.setItem(key,value); } catch {} },
  removeItem(key) { memoryToken=''; try { localStorage.removeItem(key); } catch {} }
};
let requestedRole = "";
let language = 'en', kind = 'employee', driverActive = false;
const si = {'Employee':'සේවක','Driver':'රියදුරු','Log in':'පිවිසෙන්න','Register':'ලියාපදිංචිය','Welcome back':'නැවත සාදරයෙන් පිළිගනිමු','Create your account':'ගිණුමක් සාදන්න','Use your Alumex work email to receive a sign-in code.':'පිවිසුම් කේතයක් ලබා ගැනීමට ඔබගේ Alumex විද්‍යුත් තැපෑල භාවිත කරන්න.','Verify your Alumex work email to register.':'ලියාපදිංචි වීමට ඔබගේ විද්‍යුත් තැපෑල තහවුරු කරන්න.','Work email':'කාර්යාල විද්‍යුත් තැපෑල','Send login code':'පිවිසුම් කේතය යවන්න','Send registration code':'ලියාපදිංචි කේතය යවන්න','Username':'පරිශීලක නාමය','Password':'මුරපදය','Driver login':'රියදුරු පිවිසුම','Sign in using your assigned driver account.':'ඔබට ලබා දී ඇති රියදුරු ගිණුම භාවිත කරන්න.','Select your role':'ඔබගේ භූමිකාව තෝරන්න','Email verification code':'විද්‍යුත් තැපැල් තහවුරු කිරීමේ කේතය','Verify and continue':'තහවුරු කර ඉදිරියට යන්න','Change email or request another code':'විද්‍යුත් තැපෑල වෙනස් කරන්න හෝ නව කේතයක් ඉල්ලන්න','EMPLOYEE ACCESS':'සේවක ප්‍රවේශය','Dashboard':'උපකරණ පුවරුව','Sign out':'පිටවන්න','Gate pass dashboard':'ගේට් පාස් උපකරණ පුවරුව','EMPLOYEE WORKSPACE':'සේවක වැඩ අවකාශය','Requisitioner':'වාහන ඉල්ලුම්කරු','Department Manager':'දෙපාර්තමේන්තු කළමනාකරු','Vehicle Allocator':'වාහන වෙන් කරන්නා','HR Manager':'මානව සම්පත් කළමනාකරු','Security':'ආරක්ෂක අංශය','Administrator':'පරිපාලක','Check your inbox':'ඔබගේ විද්‍යුත් තැපෑල පරීක්ෂා කරන්න','Your requests, approvals and gate operations in one place.':'ඔබගේ ඉල්ලීම්, අනුමැතිය සහ ගේට්ටු මෙහෙයුම් එකම තැනකින්.'};
Object.assign(si, {
  'Request a vehicle':'වාහනයක් ඉල්ලන්න', 'Request number':'ඉල්ලීම් අංකය',
  'Check Gate Pass Status':'ගේට් පාස් තත්ත්වය පරීක්ෂා කරන්න',
  'Approvals & allocation':'අනුමැති සහ වාහන වෙන් කිරීම',
  'Gate operations':'ගේට්ටු මෙහෙයුම්', 'Staff access':'කාර්ය මණ්ඩල ප්‍රවේශය',
  'User & Role Management':'පරිශීලක සහ භූමිකා කළමනාකරණය'
});
let menu = [], currentGroup = '';
const t = x => language === 'si' ? si[x] || x : x;
const label = role => t(role === 'Administration' ? 'User & Role Management' : role);
function drawTiles() {
  const visible = [];
  function tile(id, allowed, title, hint) {
    const node = $(id);
    node.hidden = !allowed;
    node.classList.remove('wide');
    if (!allowed) return;
    visible.push(node);
    node.querySelector('strong').textContent = t(title);
    if (id !== 'track') node.querySelector('span:not(.icon)').textContent = hint;
  }
  tile('request',menu.includes('request'),'Requisitioner',t('Request a vehicle'));
  tile('track',menu.includes('status'),'Check Gate Pass Status');
  $('track').querySelector('label').textContent = t('Request number');
  for (const [group, roles] of Object.entries(groups)) {
    const permitted = roles.filter(role => menu.includes(role));
    tile(group,permitted.length,group==='approvals'?'Approvals & allocation':'Gate operations',permitted.map(label).join(' · '));
    if (currentGroup === group) {
      $('roleTitle').textContent = $(group).querySelector('strong').textContent;
      $('choices').replaceChildren(...permitted.map(role => {
        const button = document.createElement('button');
        button.textContent = label(role)+'  →';
        button.onclick = () => route(group,role);
        return button;
      }));
    }
  }
  tile('admin',menu.includes('Administration'),'User & Role Management',t('Administrator'));
  if (visible.length % 2) visible[visible.length-1].classList.add('wide');
  $('roles').querySelector('.tag').textContent=t('Staff access');
  if (session && page.route !== 'home')
    $('sectionTitle').textContent = label(page.role || (page.route==='request'?'Requisitioner':'Check Gate Pass Status'));
}
function translate(){
  drawTiles();
  document.documentElement.lang=language;
  document.querySelectorAll('#auth button,#auth label,#auth option,#auth .tag,#auth p,#auth h2,#tools button,#dash h1,#dash .tag').forEach(el=>{
    if(['en','si','languageToggle'].includes(el.id)) return;
    if(el.tagName==='OPTION' && !el.hasAttribute('value')) el.value=el.textContent;
    const original=Object.keys(si).find(k=>si[k]===el.textContent)||el.textContent;
    el.textContent=t(original);
  });
  $('auth').querySelector('h1').innerHTML=language==='si'?'වාහන <br>ගේට් පාස්':'Vehicle <br>Gate Pass';
  $('en').setAttribute('aria-pressed',String(language==='en')); $('si').setAttribute('aria-pressed',String(language==='si'));
  $('languageToggle').textContent=language==='en'?'සිංහල':'English';
}
function setKind(next){
  kind=next; driverActive=false;
  $('employeeMode').setAttribute('aria-pressed',String(kind==='employee')); $('driverMode').setAttribute('aria-pressed',String(kind==='driver'));
  $('employeeTabs').hidden=kind==='driver'; $('driverForm').hidden=kind!=='driver';
  $('driverPassword').value='';
  if(kind==='driver'){ $('emailForm').hidden=true; $('codeForm').hidden=true; $('authTitle').textContent='Driver login'; $('authHint').textContent='Sign in using your assigned driver account.'; }
  else inputMode('login');
  translate(); send();
}
$('employeeMode').onclick=()=>setKind('employee'); $('driverMode').onclick=()=>setKind('driver');
function setLanguage(next){language=next; translate(); send();}
$('en').onclick=()=>setLanguage('en'); $('si').onclick=()=>setLanguage('si'); $('languageToggle').onclick=()=>setLanguage(language==='en'?'si':'en');
$('driverForm').onsubmit=e=>{e.preventDefault(); const password=$('driverPassword').value; $('driverPassword').value=''; post('setComponentValue',{dataType:'json',value:{kind:'driver',language,username:$('driverUser').value,password,attempt:crypto.randomUUID()}});};
const storageKey = () => 'alumex.employee.' + new URL(config.url).host;
function post(type, data = {}) {
  parent.postMessage({isStreamlitMessage:true, type:'streamlit:' + type, ...data}, origin || '*');
}
function resize() { post('setFrameHeight',{height:Math.ceil($('app').getBoundingClientRect().height + 8)}); }
new ResizeObserver(resize).observe($('app'));
function notify(text = '') { $('notice').textContent = text; $('notice').hidden = !text; }
function show(id) {
  views.forEach(view => $(view).hidden = view !== id);
  $('tools').hidden = !session && !driverActive;
  $('home').style.display = driverActive ? 'none' : '';
  $('out').style.display = driverActive ? 'none' : '';
  $('home').hidden = id === 'dash';
  notify();
  resize();
}
let confirmed = '';
function displayedTiles(){
  if ($('dash').hidden || !menu.length) return [];
  const grid = $('dash').querySelector('.grid');
  if (getComputedStyle(grid).display === 'none') return [];
  const ids = {request:'request',status:'track',Administration:'admin'};
  const visible = menu.every(item => {
    const id = ids[item] || (groups.approvals.includes(item) ? 'approvals' : 'operations');
    return !$(id).hidden && getComputedStyle($(id)).display !== 'none';
  });
  return visible ? menu : [];
}
function send() { post('setComponentValue',{dataType:'json',value: kind==='driver' ? {kind,language} : session ? {kind,language,token:session.access_token,...page,requestedRole,displayed:displayedTiles()} : {kind,language,token:''}}); }
function route(name, role = '', tracking = '') {
  currentGroup = "";
  page = {route:name, role, tracking, visit:page.visit+1};
  if (name === 'home') {
    $('identity').textContent = session.user.email;
    drawTiles(); show('dash');
    $('dash').querySelector('h1').focus({preventScroll:true});
  } else {
    $('sectionTitle').textContent = role || (name === 'request' ? 'Vehicle requisition' : 'Gate pass status');
    drawTiles(); show('section');
  }
  send();
}
async function api(path, body, access) {
  const response = await fetch(config.url + '/auth/v1/' + path,{
    method:'POST',signal:AbortSignal.timeout(20000),headers:{apikey:config.apiKey,'Content-Type':'application/json',...(access ? {Authorization:'Bearer '+access} : {})},
    body:JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(response.status === 429 ? 'Too many attempts. Please wait before trying again.' :
      'The request could not be completed. Check your email or code and try again.');
    error.status = response.status;
    error.code = data.error_code;
    throw error;
  }
  return data;
}
function inputMode(next) {
  mode = next;
  const register = mode === 'register';
  $('roleField').hidden = !register;
  requestedRole = '';
  $('loginMode').setAttribute('aria-pressed',String(!register));
  $('registerMode').setAttribute('aria-pressed',String(register));
  $('authTitle').textContent = register ? 'Create your account' : 'Welcome back';
  $('authHint').textContent = register ? 'Verify your Alumex work email to register.' : 'Use your Alumex work email to receive a sign-in code.';
  $('emailForm').querySelector('button').textContent = register ? 'Send registration code' : 'Send login code';
  $('emailForm').hidden = false;
  $('codeForm').hidden = true;
  $('code').value = '';
  notify(); translate();
}
function reset() {
  generation++;
  clearTimeout(timer);
  menu=[]; confirmed=""; currentGroup="";
  session = null;
  page = {route:'home',visit:0};
  $('email').value = ''; $('number').value = '';
  inputMode('login'); show('auth'); send();
}
function keep(data) {
  if (!data.user?.email_confirmed_at || !/^[^@\s]+@alumexgroup\.com$/i.test(data.user.email) || !data.refresh_token || !data.access_token)
    throw new Error('A verified Alumex account is required.');
  tokenStore.setItem(storageKey(),data.refresh_token);
  session = data;
  clearTimeout(timer);
  timer = setTimeout(restore, Math.max(5,Number(data.expires_in || 3600)-90)*1000);
}
async function restore() {
  const attempt = generation;
  async function renew() {
    if (attempt !== generation) return;
    const saved = tokenStore.getItem(storageKey());
    if (!saved) { reset(); return; }
    const data = await api('token?grant_type=refresh_token',{refresh_token:saved});
    if (generation !== attempt || !tokenStore.getItem(storageKey())) return;
    const alreadyOpen = !!session;
    keep(data);
    if (alreadyOpen && $('loading').hidden) send();
    else route('home');
  }
  try {
    if (!tokenStore.getItem(storageKey())) { reset(); return; }
    if (navigator.locks) await navigator.locks.request(storageKey(),renew);
    else await renew();
  } catch (error) {
    if (attempt !== generation) return;
    if ([400,401,403].includes(error.status)) {
      tokenStore.removeItem(storageKey()); reset(); notify('Your session ended. Sign in again.');
    } else {
      session = null; send(); show('loading'); $('retry').hidden = false;
      notify('Could not restore your session. Check your connection and allow storage for this app, then try again.');
    }
  }
}
$('retry').onclick = restore;
$('loginMode').onclick = () => inputMode('login');
$('registerMode').onclick = () => inputMode('register');
$('editEmail').onclick = () => inputMode(mode);
async function submit(form, action) {
  const buttons = [...$('auth').querySelectorAll('button')];
  buttons.forEach(b => b.disabled = true);
  notify();
  try { await action(); } catch (error) { notify(error.message || 'Check your connection and try again.'); }
  finally { buttons.forEach(b => b.disabled = false); }
}
$('emailForm').onsubmit = e => {
  e.preventDefault();
  submit(e.target,async () => {
    const email = $('email').value.trim().toLowerCase();
    if (!/^[a-z0-9_][a-z0-9_+.'-]{0,63}@alumexgroup\.com$/.test(email) || email.includes('..') || email.includes('.@'))
      throw new Error('Enter your @alumexgroup.com work email.');
    requestedRole = mode === 'register' ? $('registerRole').value : '';
    await api('otp',{email,create_user:mode === 'register'});
    pendingEmail = email;
    $('authTitle').textContent = 'Check your inbox';
    $('authHint').textContent = 'Enter the code sent to ' + email + '.';
    $('emailForm').hidden = true; $('codeForm').hidden = false; $('code').focus(); translate();
  });
};
$('codeForm').onsubmit = e => {
  e.preventDefault();
  submit(e.target,async () => {
    const data = await api('verify',{type:'email',email:pendingEmail,token:$('code').value.trim()});
    keep(data); $('code').value = ''; route('home');
  });
};
$('out').onclick = async () => {
  const token = session?.access_token;
  tokenStore.removeItem(storageKey()); reset();
  if (token) try { await api('logout?scope=local',{},token); } catch { /* Local credentials were removed. */ }
};
window.addEventListener('storage',e => { if (config && kind==='employee' && e.key === storageKey() && !e.newValue) { memoryToken=''; reset(); } });
$('admin').onclick = () => route('operations','Administration');
$('home').onclick = () => route('home');
$('request').onclick = () => route('request');
$('track').onsubmit = e => { e.preventDefault(); const n = $('number').value.trim(); if (n) route('status','',n); else $('number').focus(); };
for (const group of Object.keys(groups)) {
  $(group).onclick = () => {
    currentGroup = group;
    drawTiles();
    show('roles');
    $('roleTitle').focus({preventScroll:true});
  };
}
window.addEventListener('message',e => {
  if (e.source !== parent || e.data?.type !== 'streamlit:render') return;
  origin = e.origin;
  menu = e.data.args.menu || [];
  if (!config) { config = e.data.args; if (!config.driverActive) restore(); }
  if (e.data.args.driverActive && !driverActive) { driverActive=true; kind='driver'; $('sectionTitle').textContent=t('Driver'); show('section'); send(); }
  else if (!e.data.args.driverActive && driverActive) { driverActive=false; show('auth'); setKind('driver'); }
  translate();
  resize();
  if (session && page.route === 'home' && !$('dash').hidden) {
    const painted = displayedTiles().join('|');
    if (painted && painted !== confirmed) { confirmed=painted; send(); }
  }
});
post('componentReady',{apiVersion:1});
