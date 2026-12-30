from language_ui import tr
"""Server-only role and driver account access. Never expose the service key."""
from contextvars import ContextVar
import hashlib
import hmac
import secrets
import requests
import streamlit as st

ROLES = ['Department Manager','Vehicle Allocator','HR Manager','Security']

# A script rerun gets its own lookup cache. Never share user data across sessions.
_reads = ContextVar("render_reads", default=None)

def begin_render():
    _reads.set({})

def db(table, method='GET', params=None, data=None, raise_error=False):
    cache = _reads.get()
    lookup = (table,tuple(sorted((params or {}).items())))
    reusable = method == 'GET' and table in {'authorized_roles','departments','vehicles','plants'}
    if cache is not None:
        if reusable and lookup in cache:
            return cache[lookup]
        if method != 'GET':
            cache.clear()
    cfg = st.secrets['employee_auth']
    key = cfg['service_role_key']
    headers = {'apikey':key,'Prefer':'return=representation'}
    if not key.startswith('sb_secret_'):headers['Authorization']='Bearer '+key
    try:
        if "_supabase_http" not in st.session_state:
            st.session_state["_supabase_http"] = requests.Session()
        response = st.session_state["_supabase_http"].request(method, cfg['url'].rstrip('/')+'/rest/v1/'+table, headers=headers, params=params, json=data, timeout=15)
        response.raise_for_status()
    except requests.RequestException as error:
        if raise_error: raise
        if error.response is not None and error.response.status_code in (400,409):
            st.error('Update declined. Check the current assignment, status or time slot and refresh.'); st.stop()
        status = error.response.status_code if error.response is not None else 'connection'
        st.error(f"Supabase {table} ({status}). Check the project URL, server key and role-security.sql.")
        st.stop()
    result = response.json() if response.content else []
    if reusable and cache is not None:
        cache[lookup] = result
    return result

def employee_role(email):
    rows = db('authorized_roles', params={'email':'eq.'+email,'select':'role,is_active'})
    if not rows: return 'Requisitioner'
    return rows[0]['role'] if rows[0]['is_active'] else None

def driver_record(username):
    rows = db('driver_accounts', params={'username':'eq.'+username,'limit':1})
    return rows[0] if rows and rows[0]['is_active'] else None

def password_hash(password):
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=1,maxmem=64*1024*1024).hex()
    return salt+':'+digest

def matches(password, stored):
    try:
        salt,digest=stored.split(':')
        actual=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=1,maxmem=64*1024*1024).hex()
        return hmac.compare_digest(actual,digest)
    except (ValueError,TypeError): return False

def driver_login():
    from datetime import datetime, timezone
    session=st.session_state.get('_driver_session')
    if session:
        row=driver_record(session[0])
        from driver_device import valid,finish,issue,start
        key=st.session_state.get('_remembered_driver')
        if not row or row.get('session_version')!=session[1] or (key and not valid(row,key)):
            finish()
        if st.button(tr('Sign out'),key='driver_out'):
            if key:
                db('driver_accounts','PATCH',{'id':'eq.'+row['id'],'device_public_key':'eq.'+key},
                   {'device_public_key':None})
            finish()
        if key:
            st.caption(('මතක තබාගන්නා අවසන් දිනය · ' if st.session_state.get('language')=='සිංහල' else 'Remembered until · ')+row['device_expires_at'][:10]+' UTC')
        change=row['must_change_password'] or st.checkbox(tr('Change password'))
        if change:
            with st.form('driver_change',clear_on_submit=True):
                old=st.text_input(tr('Current password'),type='password'); new=st.text_input(tr('New password'),type='password'); confirm=st.text_input(tr('Confirm new password'),type='password')
                if st.form_submit_button(tr('Change password')):
                    if not matches(old,row['password_hash']) or len(new)<12 or new!=confirm or new==old: st.error(tr('Check your current password and use a different matching password of at least 12 characters.'))
                    else:
                        hashed=password_hash(new)
                        result=db('driver_accounts','PATCH',{'id':'eq.'+row['id'],'session_version':'eq.'+session[1],'is_active':'eq.true'},{'password_hash':hashed,'must_change_password':False,'password_changed_at':datetime.now(timezone.utc).isoformat()})
                        if result:
                            pending=st.session_state.pop('_pending_device',None)
                            if pending and issue(result[0],pending):
                                start(result[0],pending)
                                st.rerun()
                            finish()
                        else: st.error(tr('Account changed. Sign in again.'))
            return None
        return {"username":row["username"], "driver_name":row["driver_name"]}
    return None

def manage_accounts(email):
    if employee_role(email)!='Administrator': st.stop()
    from workspace_access import company_email
    with st.form('employee_roles',clear_on_submit=True):
        address=st.text_input(tr('Employee email')); role=st.selectbox(tr('Role'),ROLES,index=None,format_func=tr); active=st.checkbox(tr('Active'),value=True)
        if st.form_submit_button(tr('Save employee access')):
            address=company_email(address)
            if role not in ROLES: st.error(tr('Select a role.'))
            elif not address or employee_role(address)=='Administrator': st.error(tr('Invalid email or protected administrator account.'))
            else:
                rows=db('authorized_roles',params={'email':'eq.'+address})
                data={'email':address,'role':role,'is_active':active}
                db('authorized_roles','PATCH' if rows else 'POST',{'email':'eq.'+address} if rows else None,data); st.success(tr('Saved'))
    accounts = db('authorized_roles',params={'select':'email,role,is_active','order':'email'})
    st.dataframe(accounts)
    special = [a['email'] for a in accounts if a['role'] in ROLES and a['is_active']]
    if special:
        with st.form('remove_staff_access',clear_on_submit=True):
            target=st.selectbox('Remove special access',special,index=None)
            if st.form_submit_button('Restore default access') and target in special:
                # Only downgrade active staff. Never enable a disabled account.
                updated=db('authorized_roles','PATCH',{'email':'eq.'+target,
                    'role':'in.('+','.join(ROLES)+')','is_active':'eq.true'}, {'role':'Requisitioner'})
                if updated: st.rerun()
                else: st.warning('Account changed. Refresh and try again.')
    with st.expander('Sign a driver out of all devices'):
        targets=db('driver_accounts',params={'select':'id,username','order':'username'})
        selected=st.selectbox('Driver account',[r['username'] for r in targets],index=None,key='revoke_driver')
        if st.button('Revoke all driver sessions',disabled=not selected):
            import uuid
            db('driver_accounts','PATCH',{'username':'eq.'+selected},{'session_version':str(uuid.uuid4())})
            st.success('Revoked. This driver must sign in again.')
    with st.form('driver_admin',clear_on_submit=True):
        name=st.text_input(tr('Driver name')); username=st.text_input(tr('Driver username')).strip().lower(); password=st.text_input(tr('Temporary password (leave blank to retain existing password)'),type='password'); active=st.checkbox(tr('Driver active'),value=True)
        if st.form_submit_button(tr('Save driver account')):
            import re
            rows=db('driver_accounts',params={'username':'eq.'+username}) if re.fullmatch(r'[a-z0-9_.-]{1,64}',username) else []
            if (rows and rows[0]['password_hash']=='DISABLED' and active and not password) or not name.strip() or not re.fullmatch(r'[a-z0-9_.-]{1,64}',username) or (not rows and not password) or (password and len(password)<12): st.error(tr('Enter valid details and a temporary password of at least 12 characters for new accounts.'))
            else:
                data={'driver_name':name,'username':username,'is_active':active}
                if password: data.update(password_hash=password_hash(password),must_change_password=True)
                db('driver_accounts','PATCH' if rows else 'POST',{'username':'eq.'+username} if rows else None,data); st.success(tr('Saved'))
    st.dataframe(db('driver_accounts',params={'select':'driver_name,username,is_active,must_change_password'}))
