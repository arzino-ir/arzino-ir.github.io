# builds the three search landing pages and the privacy page into the site folder
import os, json
root='/home/claude/arzino-ir.github.io'
BASE='https://arzino-ir.github.io'
css='''*{box-sizing:border-box}body{margin:0;font-family:Vazirmatn,Tahoma,sans-serif;background:#f3f4f8;color:#14213d;line-height:1.9}
main{max-width:640px;margin:auto;padding:16px}header a{font-weight:800;font-size:1.3rem;color:#14213d;text-decoration:none}h1{font-size:1.6rem;margin:18px 0 6px}h2{font-size:1.15rem;margin:28px 0 8px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:16px;overflow:hidden}td{padding:14px;border-bottom:1px solid #e6e8f0}td:last-child{text-align:left;white-space:nowrap}b{font-weight:800}
small{display:block}.up{color:#0b7a43}.down{color:#bb2d29}.muted{color:#5a6480;font-size:.92rem}.cta{display:block;text-align:center;background:#14213d;color:#fff;border-radius:14px;padding:14px;margin:20px 0;text-decoration:none;font-weight:800}
nav{display:flex;gap:8px;flex-wrap:wrap;margin-top:24px}nav a{background:#fff;border-radius:12px;padding:8px 14px;color:#14213d;text-decoration:none}'''
js='''const ROWS=%s,f=n=>Math.round(n).toLocaleString("fa-IR");
async function load(){try{
const j=await (await fetch("https://api.arzino.workers.dev/live")).json();
if(!j.at)throw 0;
document.getElementById("rows").innerHTML=ROWS.map(([c,n])=>{const v=j.p[c+"-IRT"],o=j.y&&j.y[c+"-IRT"];if(!v)return"";const d=o?(v/o-1)*100:null;
return "<tr><td>"+n+"</td><td><b>"+f(v)+"</b> تومان"+(d===null?"":"<small class='"+(d>0?"up":d<0?"down":"muted")+"'>"+(d>0?"▲ ":d<0?"▼ ":"")+Math.abs(d).toLocaleString("fa-IR",{maximumFractionDigits:1})+"٪ از دیروز</small>")+"</td></tr>"}).join("");
document.getElementById("at").textContent="آخرین به‌روزرسانی: "+new Date(j.at).toLocaleString("fa-IR",{timeZone:"Asia/Tehran",dateStyle:"long",timeStyle:"short"});
}catch(e){document.getElementById("at").textContent="قیمت دریافت نشد. صفحه رو دوباره باز کن."}}
load();setInterval(load,60000);'''
NAV=[('dollar','قیمت دلار'),('gold','قیمت طلا'),('coin','قیمت سکه')]
def page(slug,title,desc,body,script=''):
    nav=''.join(f'<a href="/{s}/">{t}</a>' for s,t in NAV if s!=slug)
    os.makedirs(f'{root}/{slug}',exist_ok=True)
    open(f'{root}/{slug}/index.html','w').write(f'''<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{desc}"><link rel="canonical" href="{BASE}/{slug}/">
<link rel="icon" href="{BASE}/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="96x96" href="{BASE}/favicon-96.png">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:image" content="{BASE}/og.png"><style>{css}</style></head>
<body><main><header><a href="/">ارزینو</a></header>{body}<nav><a href="/">صفحه‌ی اصلی</a>{nav}</nav></main>{script}</body></html>''')
def prices(slug,title,h1,desc,rows,text):
    page(slug,title,desc,f'<h1>{h1}</h1><p class="muted" id="at">در حال دریافت قیمت…</p><table><tbody id="rows"></tbody></table><a class="cta" href="/">نمودار، ماشین زمان و بازی حدس قیمت در ارزینو</a>{text}<p class="muted">قیمت‌ها از منبع غیررسمی gheymat.online و فقط برای اطلاع‌رسانیه، نه توصیه‌ی خرید و فروش.</p>',
         '<script>'+js%json.dumps(rows,ensure_ascii=False)+'</script>')
prices('dollar','قیمت دلار امروز به تومان | ارزینو','قیمت دلار امروز','قیمت لحظه‌ای دلار، یورو، درهم، لیر و پوند به تومان با تغییر نسبت به دیروز.',
 [["USD","دلار آمریکا"],["EUR","یورو"],["AED","درهم امارات"],["TRY","لیر ترکیه"],["GBP","پوند انگلیس"],["CAD","دلار کانادا"],["IQD","دینار عراق"]],
 '<h2>قیمت دلار آزاد چیه؟</h2><p>قیمتی که دلار در بازار آزاد معامله می‌شه و معمولاً با نرخ رسمی فرق داره. قیمت خرید و فروش صرافی‌ها هم کمی با هم تفاوت داره.</p><h2>قیمت قبلاً چقدر بود؟</h2><p>تو «ماشین زمان» ارزینو تاریخ رو انتخاب کن و ببین با پولت اون روز چقدر دلار می‌شد خرید.</p>')
prices('gold','قیمت طلای ۱۸ عیار امروز | ارزینو','قیمت طلا امروز','قیمت لحظه‌ای هر گرم طلای ۱۸ عیار به تومان، همراه فرمول محاسبه‌ی اجرت، سود و مالیات.',
 [["GOLD18","طلای ۱۸ عیار (هر گرم)"],["SEKE","سکه امامی"],["USD","دلار آمریکا"]],
 '<h2>قیمت طلای زینتی چطور حساب می‌شه؟</h2><p>قیمت طلا (وزن × قیمت هر گرم) + اجرت ساخت + سود فروشنده (تا ۷٪) + مالیات. مالیات فقط روی اجرت و سود حساب می‌شه، نه روی خود طلا.</p><p>تو ارزینو، بخش «ابزار»، <b>ماشین‌حساب طلا</b> همین رو برات حساب می‌کنه.</p>')
prices('coin','قیمت سکه امروز: امامی، نیم و ربع | ارزینو','قیمت سکه امروز','قیمت لحظه‌ای سکه امامی، بهار آزادی، نیم‌سکه، ربع‌سکه و سکه گرمی به تومان.',
 [["SEKE","سکه امامی"],["SEKB","سکه بهار آزادی"],["SEKEN","نیم‌سکه"],["SEKER","ربع‌سکه"],["SEKG","سکه گرمی"]],
 '<h2>فرق سکه امامی و بهار آزادی</h2><p>هر دو طلای ۲۲ عیار و حدود ۸٫۱۳ گرم هستن؛ طرحشون فرق داره و تو بازار معمولاً سکه امامی گرون‌تر معامله می‌شه.</p><h2>حباب سکه</h2><p>فرق قیمت بازار سکه با ارزش طلایی که داخلشه. صفحه‌ی اصلی ارزینو حباب‌ها رو نشون می‌ده.</p>')
page('privacy','حریم خصوصی | ارزینو','ارزینو چه اطلاعاتی نگه می‌داره.','''<h1>حریم خصوصی</h1>
<p>قیمت‌ها و ابزارهای ارزینو بدون ثبت‌نام کار می‌کنن.</p>
<h2>چی ثبت می‌شه</h2><p>برای آمار سایت: زمان بازدید، نوع دستگاه و مرورگر، کشور و سایتی که ازش اومدی، تا ۳۰ روز. آدرس IP کنار آمار ذخیره نمی‌شه. اگه وارد حساب باشی، این‌ها کنار اسمت ثبت می‌شن و مدیر سایت می‌بینه.</p>
<p>اگه ثبت‌نام کنی: اسم، شماره موبایل، سؤال‌های بازیابی (جواب‌ها به‌صورت رمز‌شده)، علاقه‌مندی‌ها و پیام‌هات تا وقتی حساب داری نگه داشته می‌شن. خود رمز ذخیره نمی‌شه.</p>
<p>بازی، «هدف من» و مبلغ‌هایی که می‌نویسی روی گوشی خودت می‌مونن.</p>
<h2>حذف اطلاعات</h2><p>برای حذف حساب، از بخش پشتیبانی داخل حساب پیام بده.</p>''')
urls=''.join(f'<url><loc>{BASE}/{s}</loc><changefreq>daily</changefreq></url>' for s in ['','dollar/','gold/','coin/'])
open(f'{root}/sitemap.xml','w').write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n')
