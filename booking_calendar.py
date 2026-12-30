"""Read-only scheduled trips for the vehicle allocator and administrator."""
from collections import defaultdict
from datetime import time, timedelta
from html import escape
from io import BytesIO

import streamlit as st
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from operations import pages, today
from role_access import employee_role

STATES = {
    "Pending HR": ("hold", "Awaiting HR", "HR අනුමැතිය"),
    "Pending Security": ("book", "Booked", "වෙන් කර ඇත"),
    "Vehicle Released": ("trip", "Released", "නිදහස් කර ඇත"),
    "Pending Security Start Mileage Verification": ("trip","Start check","ආරම්භක පරීක්ෂාව"),
    "Trip In Progress": ("trip","On trip","ගමනේ"),
    "Pending Security Verification": ("trip","Return check","අවසන් පරීක්ෂාව"),
    "Completed": ("done","Completed","අවසන්"),
}
COLORS = {"hold":"FFF1CF", "book":"DDEDFB", "trip":"C8F1E7", "done":"E8ECF1",
          "off":"F1F3F6", "clash":"FFD6D3", "empty":"FFFFFF", "busy":"F2EBFF"}

def minute(value):
    if value == '24:00':
        return 1440
    t = time.fromisoformat(value)
    return t.hour*60+t.minute

def clock(m):
    return f"{m//60:02d}:{m%60:02d}"

def load(start, end):
    drivers = {d["username"]:d for d in pages("driver_accounts",
        select="username,driver_name,is_active,available", order="username")}
    fleet = list(pages("vehicles", select="vehicle_number,driver_username,active", order="vehicle_number"))
    rows = list(pages("gate_passes",
        select="request_id,travel_date,vehicle_number,driver_username,driver_name,start_time,end_time,status,destination",
        order="travel_date,start_time,request_id", status="in.("+",".join(STATES)+")",
        **{"and":f"(travel_date.gte.{start},travel_date.lte.{end})"}))
    return drivers, fleet, [r for r in rows if r["status"] in STATES and r["vehicle_number"]]

def lanes(drivers, fleet, rows, si):
    # Keep past assignments visible even when the fleet has been reassigned.
    result = {}
    for vehicle in fleet:
        uid = vehicle["driver_username"]
        driver = drivers.get(uid,{})
        name = driver.get("driver_name") or uid or ("රියදුරෙකු නැත" if si else "Unassigned")
        ready = vehicle["active"] and driver.get("is_active") and driver.get("available")
        result[uid,vehicle["vehicle_number"]] = (name, bool(ready))
    for r in rows:
        key = r["driver_username"], r["vehicle_number"]
        result.setdefault(key,(r["driver_name"] or key[0] or "—",False))
    return sorted(result.items(),key=lambda pair:(pair[1][0].casefold(),pair[0][1]))

def timetable(columns, rows, si=False):
    points = set(range(0,1441,30))
    valid, invalid = [], []
    for r in rows:
        try:
            a,b = minute(r["start_time"]),minute(r["end_time"])
            if not 0 <= a < b <= 1440:
                raise ValueError
        except (ValueError,TypeError):
            invalid.append(r['request_id'])
            continue
        valid.append((a,b,r))
        points.update((a,b))
    if valid:
        lower=max(0,min(360,min(a for a,b,r in valid)//60*60-30))
        upper=min(1440,max(1200,max(b for a,b,r in valid)+30))
    else:
        lower,upper=360,1200
    # Full 24 hours in the export. The web view also offers a shorter working day.
    points=sorted(points)
    grid=[]
    for a,b in zip(points,points[1:]):
        live=[r for x,y,r in valid if x<b and y>a]
        cells=[]
        for (uid,vehicle),(name,ready) in columns:
            direct=[r for r in live if (r['driver_username'],r['vehicle_number'])==(uid,vehicle)]
            other=[r for r in live if r['status']!='Completed' and r not in direct and
                   ((uid and r['driver_username']==uid) or (vehicle and r['vehicle_number']==vehicle))]
            active=[r for r in direct if r['status']!='Completed']
            if direct:
                code=STATES[(active or direct)[0]['status']][0]
                if len(active)>1 or (other and active):code='clash'
                labels=[]
                for r in direct:
                    label=STATES[r['status']][2 if si else 1]
                    labels.append(f"{label} · {r['start_time']}–{r['end_time']}\n{r['destination']}\n{r['request_id']}")
                if code=='clash':labels.insert(0,'වේලාවන් ගැටේ' if si else 'Overlap')
                if other and not active:
                    code='busy'
                    labels.append('වෙනත් වෙන් කිරීමක්' if si else 'Other assignment')
                cells.append((code,'\n'.join(labels)))
            elif other:
                cells.append(('busy',('වෙනත් වෙන් කිරීමක්' if si else 'Other assignment')+'\n'+other[0]['request_id']))
            elif not ready:
                cells.append(('off','—'))
            else:
                cells.append(('empty',''))
        grid.append((a,b,cells))
    return grid,invalid,lower,upper

def headings(columns,si):
    return [('වේලාව' if si else 'Time')]+[name+'\n'+vehicle for (_,vehicle),(name,_) in columns]

def html_grid(columns,grid,si):
    # Merge only identical booked cells; keep every time label visible.
    out=['<div class="gp-scroll"><table><thead><tr>']
    for label in headings(columns,si):
        out.append('<th>'+escape(label)+'</th>')
    out.append('</tr></thead><tbody>')
    skip=[0]*len(columns)
    for i,(a,b,cells) in enumerate(grid):
        out.append(f'<tr><th>{clock(a)}–{clock(b)}</th>')
        for j,(color,text) in enumerate(cells):
            if i<skip[j]:continue
            end=i+1
            if color not in ('empty','off'):
                while end<len(grid) and grid[end][2][j]==(color,text):
                    end+=1
            skip[j]=end
            out.append(f'<td rowspan="{end-i}" style="background:#{COLORS[color]}">{escape(text)}</td>')
        out.append('</tr>')
    out.append('</tbody></table></div>')
    return ''.join(out)

STYLE="""<style>
.gp-plan{color:#103e60;font-size:14px}
.gp-plan details{margin:10px 0;border:1px solid #cadbe7;border-radius:12px;overflow:hidden;background:white}
.gp-plan summary{cursor:pointer;padding:12px 14px;font-weight:650;background:#eef4f8}
.gp-plan .gp-scroll{overflow:auto;max-height:540px}
.gp-plan table{border-spacing:0;border-collapse:separate;margin:0;width:100%;font-size:13px}
.gp-plan th,.gp-plan td{border:0;border-bottom:1px solid #dbe6ed;border-right:1px solid #dbe6ed;
padding:7px;min-width:155px;text-align:center;white-space:pre-line;overflow-wrap:anywhere;vertical-align:middle}
.gp-plan thead th{position:sticky;top:0;background:#103e60;color:white;z-index:2}
.gp-plan th:first-child{position:sticky;left:0;min-width:106px;white-space:nowrap}
.gp-plan tbody th{background:#eef4f8;color:#103e60;z-index:1}
.gp-plan thead th:first-child{z-index:3}
</style>"""

def excel(columns,days,si):
    book=Workbook()
    book.remove(book.active)
    for day,rows,(grid,bad,_,_) in days:
        ws=book.create_sheet(day.isoformat())
        ws.freeze_panes='B2'
        ws.append(headings(columns,si))
        for i,c in enumerate(ws[1],1):
            c.data_type='s'
            c.font=Font(bold=True,color='FFFFFF')
            c.fill=PatternFill('solid',fgColor='103E60')
            c.alignment=Alignment(wrap_text=True,horizontal='center',vertical='center')
            ws.column_dimensions[get_column_letter(i)].width=18 if i==1 else 32
        ws.row_dimensions[1].height=40
        for a,b,cells in grid:
            ws.append([clock(a)+'–'+clock(b)]+[v for _,v in cells])
            ws.row_dimensions[ws.max_row].height=max([20]+[16*(v.count('\n')+2) for _,v in cells if len(v)>1])
            for c,(color,_) in zip(ws[ws.max_row],[('off','')]+cells):
                c.data_type='s'
                c.fill=PatternFill('solid',fgColor=COLORS[color])
                c.alignment=Alignment(wrap_text=True,vertical='center',horizontal='center')
        if bad:ws.append(['Invalid times',', '.join(bad)])
        ws.sheet_properties.pageSetUpPr.fitToPage=True
        ws.page_setup.orientation='landscape'
        ws.page_setup.fitToWidth=1
        ws.page_setup.fitToHeight=0
        ws.print_title_rows='1:1'
    buf=BytesIO()
    book.save(buf)
    return buf.getvalue()

def booking_calendar():
    si=st.session_state.get('language')=='සිංහල'
    def t(en,sinhala):return sinhala if si else en
    with st.expander(t("📅 Vehicle booking calendar","📅 වාහන වෙන් කිරීම් දින දර්ශනය"),
                     key='fleet_calendar',on_change='rerun') as panel:
        if not panel.open:return
        if employee_role(st.session_state.get('_employee_identity','')) not in ('Vehicle Allocator','Administrator'):
            st.stop()
        with st.form('calendar_controls',border=False):
            chosen=st.date_input(t('Select date','දිනය තෝරන්න'),today(),key='fleet_day')
            weekly=st.radio(t('View','දර්ශනය'),[False,True],horizontal=True,
                format_func=lambda v:t('Week','සතිය') if v else t('Day','දිනය'),key='fleet_range')
            full=st.checkbox(t('Show all 24 hours','පැය 24 ම පෙන්වන්න'),key='fleet_full')
            st.form_submit_button(t('Show / refresh calendar','දින දර්ශනය පෙන්වන්න'),type='primary')
        if not chosen:return
        start=chosen-timedelta(days=chosen.weekday()) if weekly else chosen
        end=start+timedelta(days=6 if weekly else 0)
        drivers,fleet,rows=load(start,end)
        columns=lanes(drivers,fleet,rows,si)
        if not columns:
            st.info(t('No vehicles configured.','වාහන ඇතුළත් කර නැත.'))
            return
        grouped=defaultdict(list)
        for r in rows:grouped[r['travel_date']].append(r)
        st.caption(t('Sri Lanka time · Blank = no scheduled booking · — = unavailable or former assignment. Completed trips show scheduled times.',
                     'ශ්‍රී ලංකා වේලාව · හිස් කොටු = වෙන් කර නැත · — = ලබාගත නොහැක. අවසන් ගමන් සඳහා සැලසුම් කළ වේලාව පෙන්වයි.'))
        days=[]
        out=[STYLE,'<div class="gp-plan">']
        for n in range((end-start).days+1):
            day=start+timedelta(days=n)
            items=grouped[day.isoformat()]
            result=timetable(columns,items,si)
            days.append((day,items,result))
            grid,bad,lower,upper=result
            if bad:st.warning(f"{day} · Invalid times: "+', '.join(bad))
            if not full:grid=[r for r in grid if r[0]<upper and r[1]>lower]
            weekday=['සඳුදා','අඟහරුවාදා','බදාදා','බ්‍රහස්පතින්දා','සිකුරාදා','සෙනසුරාදා','ඉරිදා'][day.weekday()] if si else day.strftime('%A')
            opened=' open' if day==chosen else ''
            out.append(f'<details{opened}><summary>{weekday} · {day} · {len(items)} '+t('bookings','වෙන් කිරීම්')+'</summary>')
            out.append(html_grid(columns,grid,si))
            out.append('</details>')
        st.html(''.join(out)+'</div>')
        st.download_button(t('Download calendar • Excel','දින දර්ශනය බාගන්න • Excel'),excel(columns,days,si),
                           file_name=f'Fleet-{start}-{end}.xlsx',on_click='ignore',key='fleet_export')
