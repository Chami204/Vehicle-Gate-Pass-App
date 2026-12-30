"""Scheduled report. Configure the secrets listed in .github/workflows/weekly.yml."""
import argparse,io,json,os,re,smtplib,ssl,tempfile,zipfile
from collections import Counter
from datetime import date,datetime,timedelta,timezone
from email.message import EmailMessage
from zoneinfo import ZoneInfo
import requests
from openpyxl import Workbook
from openpyxl.styles import PatternFill,Font
from openpyxl.utils import get_column_letter
from columns import FIELDS,AUDIT

PENDING='Pending Department Manager'

def records(fetch,start):
    end=start+timedelta(days=7)
    def load(table,field,order,cols,extra):
        out=[]
        while True:
            batch=fetch(table,{'and':f'({field}.gte.{start},{field}.lt.{end})','limit':400,
                               'offset':len(out),'order':order,'select':','.join(cols),**extra})
            out.extend(batch)
            if len(batch)<400:return out
    rows=load('gate_passes','travel_date','request_id',FIELDS,{'status':'neq.'+PENDING})
    ids={r['request_id'] for r in rows if r['status']!=PENDING}
    events=load('approval_audit','timestamp','timestamp,id',AUDIT,{})
    return [r for r in rows if r['request_id'] in ids],[a for a in events if a['request_id'] in ids]

def workbook(rows,events,start):
    wb=Workbook()
    wb.remove(wb.active)
    def sheet(title,headers,data):
        ws=wb.create_sheet(title)
        ws.append(headers)
        for values in data:
            ws.append(list(values))
            for c in ws[ws.max_row]:
                if isinstance(c.value,str):c.data_type='s'
        for c in ws[1]:
            c.fill=PatternFill('solid',fgColor='103E60')
            c.font=Font(bold=True,color='FFFFFF')
        ws.row_dimensions[1].height=24
        ws.freeze_panes='B2'
        ws.auto_filter.ref=ws.dimensions
        for i,h in enumerate(headers,1):
            ws.column_dimensions[get_column_letter(i)].width=min(46,max(18,len(h)+5,max(len(str(c.value or '')) for c in ws[get_column_letter(i)])+2))
    def km(r):
        try:return float(r.get('distance_km') or 0)
        except ValueError:return 0
    sheet('Weekly Summary',['Alumex • Travel week','Value'],[
        ['Monday',str(start)],['Sunday',str(start+timedelta(days=6))],['Included requests',len(rows)],
        ['Distance (km)',sum(map(km,rows))],['Scope','Excludes pending department approvals'],
        *sorted(Counter(r['status'] for r in rows).items())])
    def details(name,items,fields=FIELDS):
        sheet(name,fields,([r.get(k,'') for k in fields] for r in items))
    details('Gate Passes',rows)
    for title,key in [('Vehicle','vehicle_number'),('Driver','driver_username'),('Department','department'),('Plant','plant')]:
        totals={}
        for r in rows:
            v=totals.setdefault(r.get(key) or 'Unassigned',[0,0,0])
            v[0]+=1;v[1]+=r['status']=='Completed';v[2]+=km(r)
        sheet(title+' Summary',[title,'Requests','Completed','Distance (km)'],([k,*v] for k,v in sorted(totals.items())))
    details('Rejected Requests',[r for r in rows if r['status'].startswith('Rejected')])
    details('Pending Requests',[r for r in rows if r['status'].startswith('Pending')])
    details('Approval Audit',events,AUDIT)
    sheet('Odometer Records',['Request ID','Vehicle','Start','End','Distance (km)','Start photo','End photo'],
          ([r.get(k,'') for k in ['request_id','vehicle_number','start_mileage','end_mileage','distance_km']]+
           ['https://drive.google.com/open?id='+r[k] if r.get(k) else '' for k in ('start_photo_id','end_photo_id')] for r in rows))
    buf=io.BytesIO();wb.save(buf);return buf.getvalue()

def photos(rows,download,output):
    count=0;missing=[]
    with zipfile.ZipFile(output,'w',allowZip64=True) as z:
        for i,r in enumerate(rows,1):
            rid=re.sub('[^A-Za-z0-9_-]','_',r['request_id'])
            for stage in ('start','end'):
                fid=r.get(stage+'_photo_id')
                if not fid:
                    if r.get(stage+'_mileage') or r['status']=='Completed':missing.append(rid+' '+stage)
                    continue
                if not re.fullmatch('[A-Za-z0-9_-]+',fid):raise ValueError('Invalid photo reference')
                blob=download(fid)
                if not blob.startswith(b'\xff\xd8'):raise ValueError('Expected JPEG')
                z.writestr(f'{i:04d}-{rid}/{stage}.jpg',blob);count+=1
        z.writestr('manifest.txt',f'{count} JPEG files. Missing references: {len(missing)}\n'+'\n'.join(missing))
    return count,len(missing)

def api(table,params=None,method='GET',data=None):
    key=os.environ['SUPABASE_SERVICE_KEY']
    headers={'apikey':key,'Prefer':'return=representation'}
    if not key.startswith('sb_secret_'):headers['Authorization']='Bearer '+key
    response=requests.request(method,os.environ['SUPABASE_URL'].rstrip('/')+'/rest/v1/'+table,
                              params=params,json=data,headers=headers,timeout=45)
    response.raise_for_status()
    return response.json()

def recipients():
    rows=api('authorized_roles',{'is_active':'eq.true','role':'in.(Administrator,Vehicle Allocator)','select':'email,role'})
    if {r['role'] for r in rows}!={'Administrator','Vehicle Allocator'}:raise ValueError('Both recipient roles required')
    result=sorted({r['email'] for r in rows})
    if not all(re.fullmatch(r"[a-z0-9_.+'-]+@alumexgroup[.]com",s) for s in result):raise ValueError('Check report addresses')
    return result

def upload(rows,start,to):
    from google.oauth2.service_account import Credentials
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload
    info=json.loads(os.environ['DRIVE_CREDENTIALS'])
    if info.get('type')=='authorized_user':
        from google.oauth2.credentials import Credentials as User
        cred=User.from_authorized_user_info(info)
    else:cred=Credentials.from_service_account_info(info,scopes=['https://www.googleapis.com/auth/drive'])
    service=build('drive','v3',credentials=cred,cache_discovery=False)
    files=service.files();folder=os.environ['REPORT_FOLDER_ID']
    def check_access(fid):
        acl=service.permissions().list(fileId=fid,supportsAllDrives=True,fields='nextPageToken,permissions(type,emailAddress)',pageSize=100).execute()
        allowed=set(to)|{info.get('client_email',''),os.environ.get('DRIVE_OWNER','')}
        if acl.get('nextPageToken') or any(p['type']!='user' or not p.get('emailAddress') or p['emailAddress'] not in allowed for p in acl['permissions']):
            raise ValueError('Use a dedicated restricted reports folder')
        return {p['emailAddress'] for p in acl['permissions']}
    inherited=check_access(folder)
    def download(fid):
        meta=files.get(fileId=fid,fields='mimeType,size',supportsAllDrives=True).execute()
        if meta['mimeType']!='image/jpeg' or int(meta['size'])>16000000:raise ValueError('Invalid image')
        return files.get_media(fileId=fid,supportsAllDrives=True).execute(num_retries=3)
    with tempfile.TemporaryDirectory() as d:
        path=d+'/Odometers-'+str(start)+'.zip'
        count,missing=photos(rows,download,path)
        if not count:return '',count,missing
        if recipients()!=to:raise ValueError('Recipients changed')
        fid=files.create(body={'name':os.path.basename(path),'parents':[folder]},supportsAllDrives=True,fields='id',
                         media_body=MediaFileUpload(path,mimetype='application/zip',resumable=True)).execute(num_retries=3)['id']
    for address in set(to)-inherited:
        service.permissions().create(fileId=fid,supportsAllDrives=True,sendNotificationEmail=False,
            body={'type':'user','role':'reader','emailAddress':address}).execute()
    if not set(to)<=check_access(fid):raise ValueError('Check Drive account addresses')
    return 'https://drive.google.com/file/d/'+fid+'/view',count,missing

def deliver(start,resend=False):
    stamp=lambda:datetime.now(timezone.utc).isoformat()
    cond={'week_start':'eq.'+str(start)}
    old=api('weekly_reports',cond)
    if old and not resend and old[0]['state']!='failed':
        print('Existing run. Review history before manual resend.');return
    def change(**values):
        if not api('weekly_reports',cond,'PATCH',dict(updated_at=stamp(),**values)):raise RuntimeError('Run changed')
    if old:
        cond['updated_at']='eq.'+old[0]['updated_at']
        change(state='building',detail='',zip_link=None,sent_at=None)
        cond.pop('updated_at')
    else:api('weekly_reports',None,'POST',{'week_start':str(start),'state':'building'})
    sending=False
    try:
        to=recipients()
        rows,events=records(api,start)
        file=workbook(rows,events,start)
        link,count,missing=upload(rows,start,to)
        if recipients()!=to:raise ValueError('Recipients changed')
        size=api('rpc/database_bytes',method='POST',data={})/1e6
        warning=f'Database usage {size:.1f} MB. Review capacity.\n' if size>=350 else ''
        msg=EmailMessage();msg['From']=os.environ['SMTP_USER'];msg['To']=', '.join(to)
        msg['Subject']=f'Alumex | Vehicle report | {start} to {start+timedelta(days=6)}'
        msg.set_content(warning+f'Attached are {len(rows)} travel records. Pending department approvals are excluded.\nPhotos: {count}. Missing references: {missing}.\n'+(f'Download the private ZIP using your authorized account: {link}' if link else 'No photos were available.'))
        msg.add_attachment(file,maintype='application',subtype='vnd.openxmlformats-officedocument.spreadsheetml.sheet',filename=f'GatePass-{start}.xlsx')
        with smtplib.SMTP(os.getenv('SMTP_HOST','smtp.gmail.com'),587,timeout=40) as server:
            server.starttls(context=ssl.create_default_context());server.login(msg['From'],os.environ['SMTP_PASSWORD'])
            change(state='sending',zip_link=link);sending=True
            if server.send_message(msg):raise RuntimeError('Partial delivery')
        change(state='accepted',sent_at=stamp(),detail=f'{len(rows)} records, {count} photos, {missing} missing references')
    except Exception as exc:
        change(state='review' if sending else 'failed',detail=type(exc).__name__)
        raise

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--week',type=date.fromisoformat)
    parser.add_argument('--resend',action='store_true')
    args=parser.parse_args()
    today=datetime.now(ZoneInfo('Asia/Colombo')).date()
    start=args.week or today-timedelta(days=today.weekday()+7)
    if start.weekday()!=0 or start+timedelta(days=7)>today:parser.error('Choose a completed week starting Monday')
    deliver(start,args.resend)
