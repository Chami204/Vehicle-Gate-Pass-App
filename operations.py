"""Server-only operations for the existing Alumex Supabase schema."""
import re
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
import pandas as pd
import streamlit as st
from role_access import db,employee_role
from language_ui import tr
from columns import FIELDS

def pages(table,**filters):
    offset=0
    while True:
        page=db(table,params=dict(filters,offset=offset,limit=400))
        yield from page
        if len(page)<400:return
        offset+=len(page)

def get_users():
    return pd.DataFrame(pages('authorized_roles',select='email,role',is_active='eq.true',order='email'),columns=['email','role'])

def get_departments():
    users=get_users()
    managers=set(users[users.role=='Department Manager'].email)
    return pd.DataFrame([r for r in pages('departments',order='department',active='eq.true') if r['email'] in managers],
                        columns=['department','manager_username','manager_name','email'])

def get_plants():
    return [r['plant'] for r in pages('plants',order='plant',active='eq.true')]

def get_drivers():
    return pd.DataFrame(pages('driver_accounts',order='username',is_active='eq.true',select='driver_username:username,driver_name,available'),
                        columns=['driver_username','driver_name','available'])

def get_vehicles():
    drivers={d.driver_username:d.driver_name for d in get_drivers().itertuples() if d.available}
    return pd.DataFrame([dict(v,driver_name=drivers[v['driver_username']]) for v in pages('vehicles',active='eq.true',order='vehicle_number')
                         if v['driver_username'] in drivers],columns=['vehicle_number','vehicle_type','driver_username','driver_name'])

def reservations(day):
    return pd.DataFrame(pages('gate_passes',select='request_id,status,vehicle_number,driver_username,travel_date,start_time,end_time',
        status='in.(Pending HR,Pending Security,Vehicle Released,Pending Security Start Mileage Verification,Trip In Progress,Pending Security Verification)',
        travel_date='eq.'+str(day),order='request_id'))

def today():
    return datetime.now(ZoneInfo('Asia/Colombo')).date()

def get_gatepasses():
    ss=st.session_state
    role=ss.role
    params=dict(select=','.join(FIELDS),order='request_id.desc')
    if role=='Department Manager':
        items=db('rpc/manager_queue','POST',data={'actor':ss['_employee_identity'],'unit':ss.user['department']})
        return pd.DataFrame(items,columns=FIELDS)
    if role=='Vehicle Allocator':params['status']='eq.Pending Vehicle Allocation'
    elif role=='HR Manager':params['status']='eq.Pending HR'
    elif role=='Security':params['status']='in.(Pending Security,Pending Security Start Mileage Verification,Pending Security Verification)'
    elif role=='Driver':
        params['driver_username']='eq.'+ss.username
        params['or']='(status.neq.Completed,travel_date.gte.'+str(today()-timedelta(days=31))+')'
    elif role=='Administration':
        params['status']='neq.Pending Department Manager'
        day=st.date_input(tr('Travel date'),today(),key='admin_scope')
        params['travel_date']='eq.'+str(day)
    else:st.stop()
    return pd.DataFrame(pages('gate_passes',**params),columns=FIELDS)

def update_request(request_id,updates):
    ss=st.session_state
    data={k:str(v) for k,v in updates.items() if k in FIELDS or k=='change_note'}
    data.setdefault('change_note','')
    data.update(changed_as=ss.role,changed_by=ss.get('_employee_identity') or ss.username)
    if not db('gate_passes','PATCH',{'request_id':'eq.'+request_id},data):
        st.error('The request changed. Refresh and try again.')
        st.stop()

def save_submission(row,retry):
    units=get_departments()
    matches=units[(units.department==row['department']) & (units.manager_username==row['manager_username'])]
    if matches.empty:raise ValueError('Department assignment changed. Please start a new request.')
    email=matches.iloc[0]['email']
    if retry:
        old=db('gate_passes',params={'request_id':'eq.'+row['request_id'],'select':'requisitioner_email'})
        if old:
            if old[0]['requisitioner_email']!=row['requisitioner_email']:raise ValueError('Tracking ID conflict.')
            return email
    values={k:str(v) for k,v in row.items() if k in FIELDS}
    values.update(changed_by=st.session_state.requisitioner_email,changed_as='Requisitioner')
    db('gate_passes','POST',data=values,raise_error=True)
    return email

def safe_export(frame):
    return frame.apply(lambda col:col.map(lambda x:"'"+x if isinstance(x,str) and x.lstrip().startswith(('=','+','-','@')) else x))

def save(table,key,record,existing):
    if not record[key]:
        st.error('A record identifier is required.')
        return
    result=db(table,'PATCH' if existing else 'POST',{key:'eq.'+record[key]} if existing else None,record)
    if result:st.rerun()
    st.error('No record changed.')

def management():
    role=employee_role(st.session_state['_employee_identity'])
    if role not in ('Administrator','Vehicle Allocator'):st.stop()
    admin=role=='Administrator'
    if admin:
        with st.expander(tr('Departments')):
            units={x['department']:x for x in pages('departments',order='department')}
            st.dataframe(list(units.values()))
            old=st.selectbox('Department record • blank for new',['']+list(units))
            row=units.get(old,{})
            dept=st.text_input(tr('Department'),old,disabled=bool(old),key='dept_'+old).strip()
            users=get_users()
            options=list(users[users.role=='Department Manager'].email)
            if options:
                email=st.selectbox('Assigned manager',options,index=options.index(row['email']) if row.get('email') in options else None,key='mgr_'+old)
                name=st.text_input('Manager name',row.get('manager_name',''),key='name_'+old)
                active=st.checkbox('Department active',row.get('active',True),key='active_'+old)
                if st.button('Save department'):
                    if not email:st.error('Select an authorized manager.')
                    else:save('departments','department',dict(department=dept,email=email,manager_name=name or email,manager_username=email,active=active),old)
            else:st.info('Authorize a Department Manager first.')
        with st.expander(tr('Plants')):
            plants={x['plant']:x for x in pages('plants',order='plant')}
            st.dataframe(list(plants.values()))
            old=st.selectbox('Plant record • blank for new',['']+list(plants))
            plant=st.text_input('Plant name',old,disabled=bool(old),key='plant_'+old).strip()
            active=st.checkbox('Plant active',plants.get(old,{}).get('active',True),key='pa_'+old)
            if st.button('Save plant'):save('plants','plant',dict(plant=plant,active=active),old)
    with st.expander(tr('Driver availability')):
        drivers={d['username']:d for d in pages('driver_accounts',order='username',select='username,driver_name,phone_number,available,is_active')}
        st.dataframe(list(drivers.values()))
        old=st.selectbox('Driver record • blank for new',['']+list(drivers))
        row=drivers.get(old,{})
        login=st.text_input('Driver ID',old,disabled=bool(old),key='du_'+old).strip().lower()
        name=st.text_input('Full name',row.get('driver_name',''),key='dn_'+old).strip()
        phone=st.text_input('Phone',row.get('phone_number') or '',key='ph_'+old)
        available=st.checkbox('Available for new assignments',row.get('available',True),key='av_'+old)
        if not old:st.caption('New profiles require administrator activation and a temporary password.')
        if st.button('Save driver details'):
            if not name or not re.fullmatch('[a-z0-9_.-]{1,64}',login):st.error('Check the driver name and ID.')
            else:
                data=dict(username=login,driver_name=name,phone_number=phone,available=available)
                if not old:data.update(password_hash='DISABLED',is_active=False,must_change_password=True)
                save('driver_accounts','username',data,old)
    with st.expander(tr('Vehicle management')):
        vehicles={v['vehicle_number']:v for v in pages('vehicles',order='vehicle_number')}
        st.dataframe(list(vehicles.values()))
        old=st.selectbox('Vehicle record • blank for new',['']+list(vehicles))
        row=vehicles.get(old,{})
        number=st.text_input('Registration number',old,disabled=bool(old),key='vn_'+old).strip().upper()
        category=st.text_input('Vehicle type',row.get('vehicle_type',''),key='vt_'+old)
        options=[k for k,v in drivers.items() if v['is_active'] and v['available']]
        driver=st.selectbox('Assigned driver',options,index=options.index(row['driver_username']) if row.get('driver_username') in options else None,key='vd_'+old)
        active=st.checkbox('Vehicle in service',row.get('active',True),key='va_'+old)
        if st.button('Save vehicle'):
            if not category or (active and not driver):st.error('Check vehicle type and driver availability.')
            else:save('vehicles','vehicle_number',dict(vehicle_number=number,vehicle_type=category,driver_username=driver or row.get('driver_username',''),active=active),old)
    with st.expander(tr('Weekly reports')):
        history=db('weekly_reports',params={'order':'week_start.desc','limit':20})
        if not history:st.info('No reports yet.')
        for report in history:
            st.write(report['week_start'],report['state'],report.get('detail') or '')
            if report.get('zip_link'):st.link_button('Private photo ZIP · '+report['week_start'],report['zip_link'])
        if admin:
            size=db('rpc/database_bytes','POST',data={})/1e6
            st.metric('Database size (MB)',round(size,2))
            st.progress(min(1.0,size/500),text='Estimated use of 500 MB allowance')
            if size>=350:st.warning('Review storage and transfer in Supabase.')
            week=st.date_input('Report week',today()-timedelta(days=today().weekday()+7))
            start=week-timedelta(days=week.weekday())
            if st.button('Prepare weekly workbook'):
                from weekly import records,workbook
                rows,events=records(lambda table,params:db(table,params=params),start)
                st.download_button('Download Excel',workbook(rows,events,start),f'GatePass-{start}.xlsx')
