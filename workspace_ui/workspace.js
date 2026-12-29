'use strict';
const $ = id => document.getElementById(id);
const views = ['auth','dash','roles','section','loading'];
const groups = {approvals:['Department Manager','Vehicle Allocator','HR Manager'], operations:['Security','Driver','Administration']};
let config, session, timer, mode = 'login', pendingEmail = '', generation = 0;
let page = {route:'home', visit:0};
let origin;
let requestedRole = "";
const storageKey = () => 'alumex.employee.' + new URL(config.url).host;
function post(type, data = {}) {
  parent.postMessage({isStreamlitMessage:true, type:'streamlit:' + type, ...data}, origin || '*');
}
function resize() { post('setFrameHeight',{height:Math.ceil($('app').getBoundingClientRect().height + 8)}); }
new ResizeObserver(resize).observe($('app'));
function notify(text = '') { $('notice').textContent = text; $('notice').hidden = !text; }
function show(id) {
  views.forEach(view => $(view).hidden = view !== id);
  $('tools').hidden = !session;
  $('home').hidden = id === 'dash';
  notify();
  resize();
}
function send() { post('setComponentValue',{dataType:'json',value: session ? {token:session.access_token,...page,requestedRole} : {token:''}}); }
function route(name, role = '', tracking = '') {
  page = {route:name, role, tracking, visit:page.visit+1};
  if (name === 'home') {
    $('identity').textContent = session.user.email;
    show('dash');
    $('dash').querySelector('h1').focus({preventScroll:true});
  } else {
    $('sectionTitle').textContent = role || (name === 'request' ? 'Vehicle requisition' : 'Gate pass status');
    show('section');
  }
  send();
}
async function api(path, body, access) {
  const response = await fetch(config.url + '/auth/v1/' + path,{
    method:'POST',headers:{apikey:config.apiKey,'Content-Type':'application/json',...(access ? {Authorization:'Bearer '+access} : {})},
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
  notify();
}
function reset() {
  generation++;
  clearTimeout(timer);
  session = null;
  page = {route:'home',visit:0};
  $('email').value = ''; $('number').value = '';
  inputMode('login'); show('auth'); send();
}
function keep(data) {
  if (!data.user?.email_confirmed_at || !/^[^@\s]+@alumexgroup\.com$/i.test(data.user.email) || !data.refresh_token || !data.access_token)
    throw new Error('A verified Alumex account is required.');
  localStorage.setItem(storageKey(),data.refresh_token);
  session = data;
  clearTimeout(timer);
  timer = setTimeout(restore, Math.max(5,Number(data.expires_in || 3600)-90)*1000);
}
async function restore() {
  const attempt = generation;
  async function renew() {
    if (attempt !== generation) return;
    const saved = localStorage.getItem(storageKey());
    if (!saved) { reset(); return; }
    const data = await api('token?grant_type=refresh_token',{refresh_token:saved});
    if (generation !== attempt || !localStorage.getItem(storageKey())) return;
    const alreadyOpen = !!session;
    keep(data);
    if (alreadyOpen && $('loading').hidden) send();
    else route('home');
  }
  try {
    if (navigator.locks) await navigator.locks.request(storageKey(),renew);
    else await renew();
  } catch (error) {
    if (attempt !== generation) return;
    if ([400,401,403].includes(error.status)) {
      localStorage.removeItem(storageKey()); reset(); notify('Your session ended. Sign in again.');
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
    $('emailForm').hidden = true; $('codeForm').hidden = false; $('code').focus();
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
  localStorage.removeItem(storageKey()); reset();
  if (token) try { await api('logout?scope=local',{},token); } catch { /* Local credentials were removed. */ }
};
window.addEventListener('storage',e => { if (config && e.key === storageKey() && !e.newValue) reset(); });
$('home').onclick = () => route('home');
$('request').onclick = () => route('request');
$('track').onsubmit = e => { e.preventDefault(); const n = $('number').value.trim(); if (n) route('status','',n); else $('number').focus(); };
Object.entries(groups).forEach(([group,roles]) => {
  $(group).onclick = () => {
    $('roleTitle').textContent = $(group).querySelector('strong').textContent;
    $('choices').replaceChildren(...roles.map(role => {
      const b = document.createElement('button');
      b.textContent = role + '  →'; b.onclick = () => route(group,role); return b;
    }));
    show('roles'); $('roleTitle').focus({preventScroll:true});
  };
});
window.addEventListener('message',e => {
  if (e.source !== parent || e.data?.type !== 'streamlit:render') return;
  origin = e.origin;
  if (!config) { config = e.data.args; restore(); }
  resize();
});
post('componentReady',{apiVersion:1});
