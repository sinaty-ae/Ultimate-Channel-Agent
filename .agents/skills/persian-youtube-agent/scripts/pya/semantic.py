"""Conservative bilingual vocabulary bridge for an English-only encoder."""
from . import base

_TERMS="""
lighting نور نورپردازی روشنایی
exposure نوردهی
photography عکس عکاسی فتوگرافی
portrait پرتره چهره
camera دوربین
lens لنز
focus فوکوس وضوح
blurry تار مات
background پسزمینه بکگراند
shadows سایه سایهها
studio استودیو آتلیه
microphone میکروفون میکرفون
audio صدا صوت صداگذاری
noise نویز خشخش
editing تدوین ویرایش ادیت
subtitle زیرنویس کپشن
music موسیقی موزیک
recipe آشپزی پخت بپزم پختن غذا خوراک
soup آش سوپ
bread نان نون
cake کیک شیرینی
nutrition تغذیه رژیم
exercise ورزش تمرین تمرینات
running دویدن دوومیدانی
football فوتبال
swimming شنا
programming کدنویسی برنامه نویسی
python پایتون
website وبسایت سایت
travel گردشگری مسافرت سفر
language زبان
english انگلیسی
history تاریخ
politics سیاست سیاسی
election انتخابات
housing مسکن
inflation تورم
chess شطرنج
chessboard شطرنجی
poker پوکر پوکرباز پوکربازان
holdem هولدم
texas تگزاس
omaha اوماها
bluff بلوف بلاف
outs آوت آوتس اوت اوتس
odds احتمال شانس احتمالات
pot پات
cards ورق کارت کارتها
flush فلاش فلش
straight استریت
raise ریز
fold فولد
river ریور
flop فلاپ
preflop پریفلآپ پریفلپ پریفلاپ
tournament مسابقه تورنمنت
bankroll سرمایه بانکرول بودجه
risk ریسک
management مدیریت
psychology روانشناسی ذهنیت
tilt تیلت
kicker کیکر کیکرها
position پوزیشن
button باتن
cutoff کاتآف کاتاف
blind بلایند بلایندها
pairs جفت پاکت
aces آس آسها
suited همخال
range رنج
turn ترن
showdown شودان شوداون
split تقسیمپات
decision تصمیم تصمیمگیری
chasing جبرانباخت
opponent حریف
call کال
allin آلاین الاین
mistakes اشتباه خطا اشتباهات
strategy تکنیک استراتژی تاکتیک
story داستان ماجرا
winning برد برنده پیروزی
losing باخت شکست باختن باختها
analysis تحلیل آنالیز بررسی
"""
_LOOKUP={base.norm(word):line.split()[0] for line in _TERMS.splitlines() if line for word in line.split()[1:]}
_GENERIC=set(base.words("what why when where who how for to are is do does a an as on of in the at my i you your we can could please all with and this that about should make learn beginner beginners basics tutorial explain more video videos help which most highest views watch hours ctr subscribers"))
_SKIP=set(base.words("چطور چگونه چجوری چرا چه چیه کدوم کدام برای از رو و در میشه با به را این که یه من لطفا کنید دارم میخوام اگر چی تنظیم تنظیمات روش آموزش آموزشی یادگیری ویدیو فیلم کلیپ ویدئو مبتدی مقدماتی بهترین نشان بدید بگید بسازید بیشترین بازدید ساعت تماشا مشترک جذب سابسکرایب سابسکرایبر نرخ کلیک"))


def project(text):
    """Project supported topics only. Unsupported text stays lexical, never an UNK cosine."""
    words=base.words(text)
    if not any(not x.isascii() for x in words):
        return text[:500] if any(len(x)>1 and x.isalpha() and x not in _GENERIC for x in words) else ""
    tokens=[]
    unknown=0
    for word in words:
        if word in _SKIP or word in _GENERIC or word.isdecimal() or len(word)<2:continue
        if word.isascii():
            if word.isalpha():tokens.append(word)
            continue
        term=_LOOKUP.get(word)
        if not term:
            for suffix in ("هایم","های","ها","م","ش"):
                if word.endswith(suffix):
                    term=_LOOKUP.get(word[:-len(suffix)])
                    if term:break
        if term:tokens.append(term)
        else:unknown+=1
    if not tokens or unknown>2*len(tokens)+1:return ""
    return " ".join(dict.fromkeys(tokens))[:500]
