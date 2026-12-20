"""Build a landscape presentation from actual Playwright screenshot captures."""
from pathlib import Path
import json
import sys
import textwrap

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.tools' / 'python'))
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, Color
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

W, H = 1600, 900
PURPLE, DARK, TEXT, MUTED, BORDER, WARM, GOLD = map(HexColor, ['#5B21B6','#4C1D95','#282235','#675F73','#DDD5E8','#FAF8F5','#C9A45C'])
WHITE = HexColor('#FFFFFF')
for name, file in [('Studio', 'segoeui.ttf'), ('StudioBold', 'segoeuib.ttf')]:
    font = Path('C:/Windows/Fonts') / file
    if font.exists(): pdfmetrics.registerFont(TTFont(name, str(font)))
    else: raise RuntimeError('Install Segoe UI or change the font path in this script.')

manifest = json.loads((ROOT/'docs/screenshots/manifest.json').read_text(encoding='utf-8'))
screens = {s['file'].split('.')[0]: s for s in manifest}
output = ROOT/'docs/Digital-Tailor-Frontend-Walkthrough.pdf'
c = canvas.Canvas(str(output), pagesize=(W,H), pageCompression=1)
c.setTitle('The Good Fit | Digital Tailor Front-End Walkthrough')
c.setAuthor('The Good Fit Senior Project')
coverage = {}
page = 0

def clean(value):
    return str(value).replace('\u2014', '-').replace('\u2013', '-').replace('\u00d7','x')

def text(value, x, y, size=18, color=TEXT, bold=False):
    c.setFont('StudioBold' if bold else 'Studio', size)
    c.setFillColor(color)
    c.drawString(x,y,clean(value))

def paragraph(value, x, y, width, size=19, color=MUTED, leading=None, bold=False):
    leading = leading or size*1.65
    font = 'StudioBold' if bold else 'Studio'
    lines=[]
    for raw in clean(value).split('\n'):
        line=''
        for word in raw.split():
            trial=(line+' '+word).strip()
            if pdfmetrics.stringWidth(trial,font,size)>width and line:
                lines.append(line); line=word
            else: line=trial
        lines.append(line)
    for line in lines:
        text(line,x,y,size,color,bold); y-=leading
    return y

def start(title, label='FRONT-END WALKTHROUGH', subtitle=None):
    global page
    page+=1
    c.setFillColor(WARM);c.rect(0,0,W,H,fill=1,stroke=0)
    c.setFillColor(PURPLE);c.rect(0,H-8,W,8,fill=1,stroke=0)
    text('THE GOOD FIT / '+label,64,849,12,PURPLE,True)
    text(title,64,789,38,TEXT,True)
    if subtitle: text(subtitle,64,751,16,MUTED)
    c.setStrokeColor(BORDER);c.line(64,48,W-64,48)
    text('THE GOOD FIT  /  DIGITAL TAILOR MANAGEMENT',64,27,10,MUTED)
    text(f'{page:02d}',W-88,27,12,PURPLE,True)
    c.bookmarkPage(f'p{page}');c.addOutlineEntry(title,f'p{page}',level=0,closed=False)

def image(file,x,y,w,h,frame=True):
    p=ROOT/'docs/screenshots'/file
    ir=ImageReader(str(p));iw,ih=ir.getSize();scale=min(w/iw,h/ih);dw,dh=iw*scale,ih*scale
    if frame:
        c.setFillColor(WHITE);c.setStrokeColor(BORDER);c.roundRect(x-1,y-1,w+2,h+2,10,fill=1,stroke=1)
    c.drawImage(ir,x+(w-dw)/2,y+(h-dh)/2,width=dw,height=dh,mask='auto')

def record(key):
    s=screens[key];coverage.setdefault(s['route'],[]).append(page);return s

def single(title,key,points):
    s=record(key)
    start(title,subtitle=f"{s['role']}  /  {s['route']}")
    # Record after starting the page so route index uses the visible page number.
    coverage[s['route']][-1]=page
    image(s['file'],64,79,1035,650)
    text('MAIN ACTION',1140,702,12,PURPLE,True)
    y=paragraph(s['action'],1140,664,380,23,TEXT,34,True)-28
    for number,point in enumerate(points,1):
        text(f'{number:02d}',1140,y,12,GOLD,True)
        y=paragraph(point,1180,y,330,18,MUTED,29)-27
    text(s['title'],1140,104,12,PURPLE,True)
    c.showPage()

def pair(title,keys,notes=None):
    start(title,subtitle='Actual application captures. Page names, roles, and routes are shown below each screen.')
    for i,key in enumerate(keys):
        s=record(key);x=64+i*754
        image(s['file'],x,238,718,478)
        text(s['title'],x,201,22,TEXT,True)
        text(s['role'],x,170,13,PURPLE,True)
        text(s['route'],x,145,13,MUTED)
        paragraph((notes or {}).get(key,s['action']),x,113,705,16,MUTED,24)
    c.showPage()

# Cover
start('The Good Fit',label='SENIOR PROJECT / REACT FRONT-END')
image('01-home.png',680,94,854,620)
text('Digital Tailor',64,650,57,DARK,True)
text('Management',64,581,57,DARK,True)
text('Front-End Walkthrough',68,510,28,PURPLE)
paragraph('LIU, Al Khyara - West Bekaa. Follow a request from intake to collection with the customer and both tailors.',68,434,510,24,TEXT,39)
paragraph('Portable Offline Demo Included\nReact + Vite / Express + MySQL\nActual Desktop And Mobile Screenshots\nLandscape Presentation / December 2026',68,278,530,17,MUTED,32)
text('FROM FIRST IDEA TO FINAL COLLECTION',68,117,11,PURPLE,True)
coverage['/']=[page];c.showPage()

start('A Place For Everyone.',label='ROLES & DEMO ACCESS',subtitle='Starter accounts for the offline demo and the seeded MySQL application.')
roles=[('Public & Customer','Browse designs and fabrics. Submit requests, purchase by the metre, and follow only your own orders.','customer@thegoodfit.demo'),('Sulaiman Hawwa / Helper Tailor','Record shop intakes, measurements, garment arrivals, permitted progress, and fitting feedback.','sulaiman.hawwa@thegoodfit.demo'),('Mahmoud A.G. / Senior Tailor','Approve work and manually agree dates. Manage payments, final release, inventory, reports, and staff.','mahmoud.ag@thegoodfit.demo')]
for i,(title,body,email) in enumerate(roles):
    y=666-i*183
    text(f'0{i+1}',64,y,14,GOLD,True);text(title,110,y,23,PURPLE,True)
    paragraph(body,110,y-40,620,18,MUTED,29)
    text(email,110,y-115,15,TEXT)
image('07-login.png',805,126,730,562)
text('Login / Public / /login / Choose A Demo Account',805,105,13,MUTED)
text('Starter password for all roles   Tailor123!',805,78,15,PURPLE,True)
coverage['/login']=[page];c.showPage()

single('A Thoughtful Welcome.','01-home',['Choose a service from the first screen.','Public navigation connects the studio, catalogs, requests, and private tracking.','The same visual identity carries into the staff workspace.'])
pair('A Service And A Starting Point.',['02-services','03-designs'])
pair('Choose The Cloth. Keep The Details.',['04-fabrics','05-cart'])
pair('A Fabric Order, Confirmed.',['09-checkout','10-fabric-confirmation'],{'10-fabric-confirmation':'2.5 m is reserved. The price is $60 at $24/m. Pay and collect at the studio.'})
pair('A Personal Account, A Clear Entry.',['06-checkout-login','08-register'])
pair('My Account For Every Role.',['15a-customer-account','16a-staff-account'],{'15a-customer-account':'Choose your initials or mobile menu to change your name, phone, email or photo.','16a-staff-account':'Open My Account in the sidebar. Confirm your current password to change your email or password.'})
pair('Tell Us What You Have In Mind.',['11-tailoring-request','15-repair-request'])
pair('Your Order Has A Home.',['12-my-orders','13-customer-order'])
single('A Workbench For The Helper.','16-helper-dashboard',['Only assigned jobs and authorized intakes are listed.','Senior management destinations are absent from helper navigation.','The same service checks apply even when a direct URL is entered.'])
single('Find A Customer.','36a-customer-search',['Search by name, phone digits or email. Check the contact details to distinguish similar names.','Select a customer to load measurements from orders you can access.','Change Customer clears copied measurements before you select a different contact.'])
single('A Shop Visit, Without A Login.','17-helper-intake',['Choose an existing customer or create a contact in the intake form.','The helper saves a Draft. No account or password is created for the contact.','An agreed price and expected date remain pending for senior review.'])
single('The Studio, At A Glance.','19-senior-dashboard',['Active orders, fittings, balances, overdue jobs, and stock warnings come from stored records.','Attention cards link to the relevant order or fabric.','No workload indicator calculates a completion date.'])
single('Every Piece, In One Place.','20-staff-orders',['Search order references, customers, and garments.','Filter by status, service type, source, assigned tailor, and expected date.','Helper results are scoped independently by the mock service.'])
single('Senior Review And Approval.','21-senior-approval',['The senior sets the date and price. Approval assigns the tailor and reserves fabric.','Mailed garments must arrive before approval.','Holds, cancellations and agreement changes require a reason. Resume returns to the previous stage.'])
pair('Save The Work. Share The Progress.',['22-helper-progress','23-private-tracking'])
single('A Private Link To Your Piece.','38-tracking-entry',['Enter the private code provided by the studio or paste the full tracking URL.','No account is required to use a valid link.','The linked summary shows progress, an agreed date when available, fittings, and the next action.'])
pair('Know The Person Behind The Piece.',['29-customers','30-customer-detail'])
single('Measurements That Keep Their History.','24-measurements',['Values are stored in centimetres against this order.','Saving a revision preserves earlier values and their responsible account.','Changing measurements for a later order never overwrites a previous job.'])
pair('Fittings And Alterations.',['31-fittings','25-fitting-adjustments'],{'31-fittings':'Open the order to record a visit. After a no-show, schedule another fitting without moving the job forward.'})
pair('Refine, Approve, And Settle.',['26-fitting-approved','27-payment'])
single('The Last Step Deserves Care.','28-collection-receipt',['A simple repair can take the shorter approved production path.','The senior settles the balance before final handover.','The confirmation can be printed. Payment and production histories remain distinct.'])
pair('Every Metre Has A Record.',['33-inventory','34-stock-history'],{'34-stock-history':'Opening stock +18 m, reservation +3 m, then physical -3 m and reservation -3 m when fabric is cut. Collection never deducts it twice.'})
single('Keep The Collection Considered.','32-design-management',['Add and edit designs with local image paths and descriptions.','Publish to the customer catalog or archive after confirmation.','Historical orders keep their design references. Archived designs can be restored.'])
single('The Studio Report.','35-reports',['Order counts use intake dates. Receipts use payment dates and subtract refunds.','Open an overdue job, fitting, pickup or low-stock fabric to review its record.','Reset Demo Data restores the starting records after senior confirmation.'])
pair('A Team And A Shared Stockroom.',['36-staff-management','37-counter-sale'])

start('Private Links Have Clear Boundaries.',label='TRACKING STATES',subtitle='Public visitors see a limited summary. Invalid, expired, and revoked links show distinct explanations.')
for i,key in enumerate(['39-invalid-demo','39-expired-demo','39-revoked-demo']):
    s=record(key);x=64+i*502
    image(s['file'],x,300,468,312)
    text(s['title'],x,255,23,TEXT,True)
    text(s['role']+' / '+s['route'],x,223,13,PURPLE)
    paragraph(s['action'],x,184,450,18,MUTED,29)
text('TRACKING ENTRY',64,686,12,PURPLE,True)
paragraph('Open /track to enter a code or paste a private link. Contact information, measurements, payment data, and internal work notes are never included in the public response.',64,652,1450,19,MUTED,30)
coverage.setdefault('/track',[]).append(page);c.showPage()

start('The Right Access, At Every Door.',label='ACCESS & RECOVERY',subtitle='The server checks role and order access on each request. The offline demo applies the same rules in the browser.')
for i,key in enumerate(['18-helper-route-denied','14-cross-customer-denied','40-not-found']):
    s=record(key);x=64+i*502
    image(s['file'],x,291,468,312)
    text(s['title'],x,244,21,TEXT,True)
    text(s['role'],x,213,13,PURPLE)
    text(s['route'],x,187,13,MUTED)
    paragraph(s['action'],x,145,450,18,MUTED,29)
coverage.setdefault('/access-denied',[]).append(page);c.showPage()

start('The Studio Goes With You.',label='MOBILE / 390 X 844',subtitle='Responsive public browsing, a staff drawer, and tables that scroll within their own container.')
for i,key in enumerate(['41-mobile-home','42-mobile-dashboard','43-mobile-navigation','44-mobile-orders']):
    s=record(key);x=64+i*377
    image(s['file'],x,160,329,558)
    text(s['title'],x,125,17,TEXT,True)
    text(s['role'],x,99,11,PURPLE)
    text(s['route'],x,76,11,MUTED)
c.showPage()

start('One File, Ready To Go.',label='PORTABLE OFFLINE PRESENTATION',subtitle='Home / Public / Digital-Tailor-Demo.html#/ / Open The Saved File In A Browser')
image('../portable-demo/browser-storage-home.png',64,123,930,600)
text('Generate The Demo',1050,675,24,TEXT,True)
text('npm run build:demo',1050,630,22,PURPLE,True)
text('Move One File',1050,553,24,TEXT,True)
paragraph('Open the presentation folder. Copy Digital-Tailor-Demo.html to the other PC and double-click it. Only a browser is needed.',1050,509,475,19,MUTED,30)
text('Present Without Internet',1050,374,24,TEXT,True)
paragraph('All pages, demo roles, images, fonts, and mock workflows are embedded. Tracking links use the local file and hash routes.',1050,331,475,19,MUTED,30)
text('Storage And Reset',1050,203,24,TEXT,True)
paragraph('Check the storage banner. Temporary changes last until refresh. A senior can reset demo data in Reports.',1050,160,475,18,MUTED,28)
text('Verified Through file:// With Internet Disabled / Browser Storage And Memory Fallback',64,81,13,PURPLE,True)
coverage['/'].append(page)
c.showPage()

start('Find Every Page.',label='ROUTE COVERAGE INDEX',subtitle='Page numbers refer to this presentation. Dynamic routes use :parameter notation.')
route_order=['/','/services','/designs','/fabrics','/cart','/checkout','/request-order','/request-order?type=repair','/track','/track/:token','/login','/register','/account','/my-orders','/my-orders/:orderId','/staff','/staff/orders','/staff/orders/new','/staff/orders/:orderId','/staff/customers','/staff/customers/:customerId','/staff/fittings','/staff/designs','/staff/inventory','/staff/inventory/:fabricId','/staff/reports','/staff/users','/staff/account','/access-denied','/*']
for i,route in enumerate(route_order):
    column=i//15;row=i%15;x=64+column*760;y=690-row*39
    pages=coverage.get(route,[])
    if route=='/staff/orders/:orderId':pages+=coverage.get('/staff/orders/AT-1003',[])
    c.setStrokeColor(BORDER);c.line(x,y-14,x+704,y-14)
    text(route,x,y,17,TEXT)
    c.setFont('StudioBold',16);c.setFillColor(PURPLE)
    c.drawRightString(x+704,y,', '.join(str(p) for p in sorted(set(pages))))
    if pages:c.linkRect('',f'p{min(pages)}',(x,y-14,x+704,y+23),relative=0,thickness=0)
c.showPage()

start('Ready For The Next Chapter.',label='VERIFICATION & HANDOVER')
checks=json.loads((ROOT/'docs/browser-verification.json').read_text(encoding='utf-8'))
text('Verified In The Browser',64,677,28,PURPLE,True)
items=['Customer Request And Fractional Fabric Checkout','Shop Contact Intake And Senior Manual Approval','Helper Update And Private Tracking','Fitting Adjustments, Approval, Payment, And Collection','Fabric Consumption And Cancellation Release','Role Routes, Customer Ownership, And Refresh Persistence','Desktop And Mobile Navigation']
for i,item in enumerate(items):
    text(f'{i+1:02d}',64,619-i*48,12,GOLD,True);text(item,110,619-i*48,19,TEXT)
text(f"{len(checks['checks'])} Browser Checks / {checks['screenshots']} Actual Screenshots / No Uncaught Browser Errors",64,228,16,PURPLE,True)
paragraph('The focused domain test suite additionally checks ledger rollback, duplicate payment keys, final senior protection, ownership, measurement history, and date revision reasons.',64,179,704,17,MUTED,28)
c.setFillColor(WHITE);c.setStrokeColor(BORDER);c.roundRect(854,115,682,585,14,fill=1,stroke=1)
text('Run The Project',890,646,27,TEXT,True)
paragraph('npm ci\nnpm run build\nnpm start',890,596,580,22,PURPLE,39,True)
text('First MySQL Setup',890,479,23,TEXT,True)
paragraph('npm run db:setup\nnpm run db:seed',890,439,580,17,PURPLE,30)
paragraph('Before the first build, follow docs/BACKEND.md to configure MySQL and .env. Seed only an empty local demo database. For browser-only development, use npm run dev:mock.',890,350,580,18,MUTED,29)
text('Main Files',890,226,21,TEXT,True)
paragraph('README.md / docs/BACKEND.md / docs/API-CONTRACT.md\nsrc/pages / src/services / server/db\npresentation/Digital-Tailor-Demo.html',890,190,585,16,MUTED,27)
c.showPage();c.save()

# Validate page count/text, then render representative pages for a visual check.
try:
    import pymupdf
    pdf=pymupdf.open(output)
    assert len(pdf)==page
    assert all(p.get_text().strip() for p in pdf)
    assert len(pdf[-2].get_links()) == len(route_order)
    assert all(0 <= link['page'] < page for link in pdf[-2].get_links())
    for sheet in pdf:
        assert sheet.rect.width > sheet.rect.height
        assert all(sheet.rect.contains(pymupdf.Rect(word[:4])) for word in sheet.get_text('words'))
    preview=ROOT/'tmp/pdfs';preview.mkdir(parents=True,exist_ok=True)
    for index in [0,1,7,12,14,21,26,len(pdf)-2,len(pdf)-1]:
        if index<len(pdf):pdf[index].get_pixmap(matrix=pymupdf.Matrix(.7,.7)).save(str(preview/f'page-{index+1:02}.png'))
    print(f'Created and validated {len(pdf)} landscape pages: {output}')
except ImportError:
    print(f'Created {page} pages. Install pymupdf to render validation previews: {output}')
