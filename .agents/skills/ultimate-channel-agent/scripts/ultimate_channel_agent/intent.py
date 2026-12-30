"""Offline bilingual title intent. Rule evidence is explanatory, never a transcript claim."""
import re
from collections import Counter
from . import base

def pattern(terms):
    return re.compile(r"(?<!\w)(?:" + terms + r")(?!\w)")

ADS = pattern(r"تبلیغ\w*|کد تخفیف|بونوس|ثبت نام در سایت|لینک ثبت نام|کد معرف|معرفی بهترین سایت\w*|promo code|use code|sign up now|deposit bonus|sponsored ad|affiliate link|discount code")
FUN = pattern(r"طنز|خنده\w*|شوخی|جوک|میم|سرگرمی|کمدی|اسکچ|دوربین مخفی|comedy|skits?|sketch(?:es)?|memes?|poker(?:meme|skit)s?|funny\w*|parody|prank|bloopers?")
STORY = pattern(r"داستان\w*|سرگذشت|ماجرای|روایت\w*|مستند|زندگی نامه|بیوگرافی|چه شد که|داستان واقعی|stor(?:y|ies|ytime)|documentary|biography|history of|rise and fall")
QUIZ = pattern(r"challenge\w*|quiz\w*|trivia|guess (?:the|my)|چالش\w*|حدس بزن\w*|مسابقه حدس")
SPORT = pattern(r"فینال تیبل|میز نهایی|فاینال تیبل|رقابت\w*|مسابق\w*|تورن(?:م|ام)نت\w*|جام جهانی|هایلایت|گزارش زنده|پخش زنده|final table|tournament\w*|main event|wsop|wpt|highlights?|championship|world cup|livestream|live stream|replay|heads up final|match day")
LESSON = pattern(r"amoozeshe|amuzeshe|amozeshe|tahlile dast|amoozesh|amozesh|amuzesh|tahlil|yad begir|آموزش\w*|اموزش\w*|مبتدی\w*|یاد بگیر\w*|درس(?:ها|های)?|چطور\w*|چگونه|چیست|چیه|به زبان ساده|قدم به قدم|گام به گام|راهنما\w*|اشتباه\w*|توضیح|تفاوت|تحلیل|تمرین\w*|قوانین|قانون|ترفند\w*|نکته\w*|صفر تا صد|محاسبه|روش های|how (?:to|do|does|can)|what (?:is|are)|when (?:to|should)|tutorials?|explained|breakdown|teaching|coaching|beginner\w*|lessons?|guide|rules|strategies|mistakes?|tips?|learn\w*|practice|step by step|analysis|fundamentals?")
DECISION = pattern(r"کال یا (?:فولد|ریز|تری بت)|فولد یا کال|call or (?:fold|raise)|fold or call|should (?:i|you)|کدام دست|کدوم دست|چقدر حق داری|چند کارت|کدام کارت|شرایط مختلف|انواع|مقایسه|چه زمانی|چه موقع|از کجا|چرا|چه فرقی|تاثیر|تأثیر|نحوه|انتخاب|بهترین روش|which (?:hand|one)|different (?:positions?|scenarios?|situations?)|when to|why")
CONCEPT = pattern(r"پوزیشن\w*|موقعیت\w*|بلایند\w*|آوت|اوت|اکوییتی|رنج|چارت|شرط|دست\w*|کارت\w*|فولد|ریز|بت|فلاپ|ریور|بلوف|آل این|پات|کال|کیکر|مدیریت سرمایه|بلاکر|جای نشستنت|احتمال|هولدم|پوکر|positions?|odds|bluff\w*|hands?|gto|mdf|bankroll|fold|flop|poker|equity|betting|ranges?|river|preflop|vpip|pfr|3bet|cbet")
TERMS = pattern(r"پات (?:ادز|آدس|اودز|آدز)|ساید پات|پری ?فلاپ|پات لیمیت|کانتینیوشن بت|سی بت|تری بت|فور بت|چک ریز|بلایند بزرگ|بیگ بلایند|شمارش اوت|پوکر باز\w*|mdf|pot odds|vpip|pfr|gto solver|bet sizing|جدول رنج|چارت پوکر|شمارش آوت|مدیریت سرمایه|خواندن دست|hand reading|bankroll management|انتخاب دست شروع")
CARD = pattern(r"[akqjt2-9][akqjt2-9](?:s|o)|[akqjt2-9][akqjt2-9] (?:off ?su(?:i)?ted|suited)")
HASHTAG = re.compile(r"#[\w\u200c]+", re.UNICODE)

FINGLISH = pattern(r"amoozeshe|amoozesh|amuzeshe|amozeshe|bazi poker|tahlile dast|baziye poker|amozesh|amuzesh|tahlil|mobtadi|tamrin|yad begir|be zabane farsi|baraye|chetor|chera|daste poker|poker farsi|farsi poker|poker be farsi")


def clean(text):
    return " ".join(base.words(text.replace("\u200c"," ")))

# Require a named card combination or a set combined with a poker action.
# Single words such as "ست" and "چک" have unrelated meanings in Persian.
FA_HAND = pattern(r"پاکت (?:آس|ایس|جک|شاه|سرباز|بی بی|کینگ|کوئین)|پیر (?:آس|ایس|جک|شاه|کینگ|کوئین)|(?:آس|اس|ایس) ?(?:کینگ|کوئین|کویین|جک)|(?:کینگ|کوئین|کویین) ?جک|ست (?:داشت|خورد|شد|زد)(?: و)? (?:چک کرد|ریز کرد|فولد کرد|آل این زد)")
def hand(title):
    text=clean(title)
    return bool(CARD.search(text) or FA_HAND.search(text))

# An exercise is a second signal. A question alone cannot establish instruction.
ASK = pattern(r"would (?:you|he|she|they|\w+)|should (?:you|we|i)|do you|did you|can you|will you|how (?:big|much|do|can|often|many)|is it (?:worth|profitable)|who (?:wins|do|should)|what (?:do|would|is)|which|when (?:do|should)|تو|شما|اگه|اگر|کدوم|کدام|چیکار|چه کار|چی کار|کجا|چه موقع|چطور|چقدر|چند|کدومو|درصد|میکنی|می کنی|میدی|می دی|میزنی|می زنی|میری|می ری|باید|یا")
ACTION = pattern(r"call(?:ing)?|fold(?:ing|s)?|check(?:ing)?|rais(?:e|ing)|bet(?:ting)?|[234] ?bets?|shove[sd]?|shoving|push|slow ?play|go all in|jam|bluff(?:ing)?|کال|فولد|ریز|چک|بت|تری بت|بلوف|آل این|ال این|پوش|شوو|شرط")
SIZING = pattern(r"how (?:do i|can i) get (?:his|her|their) (?:last )?[0-9]+ ?bb|how much (?:to|should i) bet|چقدر بت (?:کنم|بزنم)")
CARDS = pattern(r"(?:ایس|آس) ?(?:کینگ|کوئین|جک)|ساید پات|(?:ace|king|queen|jack|ten|nine|eight|seven|six|five|four|three|two) (?:ace|king|queen|jack|ten|nine|eight|seven|six|five|four|three|two)|aces|kings|queens|tens|jacks|pocket (?:aces|kings|queens|jacks|tens|nines|eights|sevens|sixes|fives|fours|threes|twos|pair|[akqjt2-9]{2})|(?:second|top|bottom|two|middle|over) pair|flush(?: draw)?|straight|full house|all in|kicker|limpers?|callers?|blinds?|big blind|flop|river|flopped set|(?:a|your|smaller|bigger|middle|bottom|top) set|one outer|two outer|(?:a|smaller|bigger|pocket) pair|3 bet|pot odds|stack|[0-9]+ ?bb|preflop|showdown|پوکر|جفت|دو آس|دو اس|پاکت|فلاش|دراو رنگ|استریت|فول هاوس|فلاپ|ریور|بلایند\w*|آوت|اوت|پات|پوزیشن\w*|هولدم|باتن|دست شروع|کیکر|آس کینگ|آس شاه|آس بی بی|آس سرباز")
ODDS = pattern(r"how (?:often|many|likely)|what (?:are|is) the (?:odds|chance|probability)|odds of|چند (?:بار|درصد|کارت|تا|آوت|اوت)|احتمال\w*|چقدر شانس|چقدر احتمال|شانس\w*")
SHOWDOWN = pattern(r"who wins|which (?:one|hand)|who has|one caller or four|can\w* beat|چه کسی|کی می بره|کی میبره|کی برنده|کی جلوئه|کی جلوتره|کدوم (?:دست|کارت)|کدام (?:دست|کارت)|کدومش|کدوم می بره|کدوم میبره|کدوم قوی تره")
NON_POKER = pattern(r"roulette|blackjack|baccarat|slots?|soccer|football|ربات شرط بندی|بلک جک|رولت|فوتبال|حکم|شلم|tennis|call a taxi|call (?:my|your) (?:mom|dad)|fold (?:a |the )?(?:shirt|paper)|لباس|تاکسی")
DUAL = pattern(r"(?:call|fold|shove|raise|bet|check|push|jam) or (?:call|fold|shove|raise|bet|check|push|jam)|(?:کال|فولد|ریز|بت|چک|آل این|ال این) یا (?:کال|فولد|ریز|بت|چک|آل این|ال این|تری بت)|(?:کال|فولد|ریز|چک|call|fold|raise|check) (?:یا|or) (?:call|fold|raise|check|کال|فولد|ریز|چک)")
GUIDED = pattern(r"آموزش\w*|راهنما\w*|توضیح|تحلیل|درس|حل تشریحی|پاسخ|به زبان ساده|explain\w*|tutorial\w*|analysis|guide|breakdown|lesson\w*|step by step")
INVITE = pattern(r"pick one|which one|choose one|your turn|what would you do|what would you choose|which would you choose|which is (?:correct|better|right)|نوبت تو|یکی رو انتخاب کن|کدام گزینه|کدوم گزینه|تو کدام|تو کدوم|شما کدام|انتخاب تو|کدومو انتخاب")

def exercise(title, poker):
    """Match a concrete learner task before using description or tag hints."""
    text=clean(HASHTAG.sub(" ",title))
    if not text:
        return None
    question=bool(re.search(r"[?؟]",title))
    if not poker:
        if question and (prompt:=INVITE.search(text)):
            return ("choice",prompt.group())
        return None
    if NON_POKER.search(text):
        return None
    situation=bool(CARDS.search(text) or CARD.search(text))
    # Generic questions about the game do not describe an exercise.
    concrete=bool(CARDS.search(re.sub(r"\b(?:پوکر|هولدم)\b","",text)) or CARD.search(text))
    actions=ACTION.findall(text)
    duel=DUAL.search(text)
    # A tag can confirm a concrete betting decision, never supply the entire question.
    marked=bool(re.search(r"#(?:poker|texasholdem|پوکر)\b",title,re.I))
    if not situation and not (marked and actions) and not duel:
        return None
    ask=ASK.search(text)
    if not question and not duel and not (ask and ask.group().startswith(("would ","should ","چند","چقدر"))):
        return None
    if concrete and (prob:=ODDS.search(text)):
        return ("odds",prob.group())
    if concrete and question and (show:=SHOWDOWN.search(text)):
        return ("hand",show.group())
    if situation and question and (size:=SIZING.search(text)):
        return ("decision",size.group())
    if duel or (actions and (ask or question and (len(actions)>=2 or "only one" in text))):
        return ("decision",duel.group() if duel else " / ".join(dict.fromkeys(actions[:3])))
    if question and len(CARDS.findall(text))>=2 and re.search(r"\b(?:or|یا|vs|مقابل|against|beat|beats|fear|favorite over)\b",text):
        return ("hand"," / ".join(CARDS.findall(text)[:2]))
    if concrete and question and (prompt:=INVITE.search(text)):
        return ("choice",prompt.group())
    return None

def classify(v, poker=False):
    """Do not promote a comedy tag or a vague description to a lesson."""
    title = v.get("title","")
    raw = clean(title)
    head = clean(HASHTAG.sub(" ",title))
    specific = LESSON.search(head)
    def hit(kind, evidence):
        return dict(kind=kind, cue=evidence.group() if evidence else "")
    if v.get("promotion") or ADS.search(raw):
        return hit("ad",ADS.search(raw))
    if FUN.search(raw):
        return hit("fun",FUN.search(raw))
    if QUIZ.search(raw) and not re.search(r"آموزش|تحلیل|tutorial|explained|analysis",head):
        return hit("quiz",QUIZ.search(raw))
    if STORY.search(head) and not specific:
        return hit("story",STORY.search(head))
    drill=exercise(title,poker)
    if drill and not v.get("music") and not (SPORT.search(head) and not specific and not ACTION.search(head)):
        mode,why=drill
        guided=GUIDED.search(head)
        # Keep a question with explicit instruction on both axes.
        kind="lesson" if guided or (poker and CONCEPT.search(head) and DECISION.search(head)) else "drill"
        return dict(kind=kind,practice=mode,practiceCue=why,guided=bool(guided),
                    cue=guided.group() if guided else why)
    if specific:
        return hit("lesson",specific)
    if SPORT.search(raw):
        return hit("event",SPORT.search(raw))
    if STORY.search(raw):
        return hit("story",STORY.search(raw))
    if poker and (TERMS.search(head) or (CONCEPT.search(head) and DECISION.search(head))):
        return hit("lesson",TERMS.search(head) or DECISION.search(head))
    # A descriptive tag can support a concrete lesson but never overrule a genre.
    if v.get("teaching") or LESSON.search(raw):
        return dict(kind="lesson",cue="",indirect=True)
    return hit("other",None)

def evidence(v, poker):
    """For competitor scoring, separate unguided exercises from explicit instruction."""
    cache=base.label_cache()
    title=v.get("title","")
    if cache is not None and isinstance(title,str) and len(title)<=500:
        # Keep this key aligned with every field read by classify().
        key=(title,bool(poker),bool(v.get("promotion")),bool(v.get("music")),bool(v.get("teaching")))
        if key in cache:return dict(cache[key])
    else:cache=None
    label = classify(v, poker)
    if label.get("practice") and not label["guided"]:
        label["kind"] = "drill"
    if cache is not None and len(cache)<8000:cache[key]=tuple(label.items())
    return label


def suggestions(uploads, poker, dictionary):
    """Only public upload titles enter phrase mining. No drafts, notes or imported reports."""
    found = {"fa":[], "en":[]}
    def add(lang,phrase,source,n):
        if len(found[lang])>=6 or not 3<=len(phrase)<=90:
            return
        if all(clean(row["text"])!=clean(phrase) for row in found[lang]):
            found[lang].append(dict(text=phrase,source=source,count=n))
    titles=[]
    for title in uploads.values():
        if isinstance(title,str):
            bare=HASHTAG.sub("",re.sub(r"https?://\S+|@\S+", " ", title))
            titles.append(" "+clean(bare)+" ")
    if poker:
        hits=[]
        for fa,en,alias,*_ in dictionary:
            terms={" "+clean(x)+" " for x in [fa,en,*alias.split("|")] if x}
            n=sum(any(t in title for t in terms) for title in titles)
            if n:
                hits.append((n,fa,en))
        for n,fa,en in sorted(hits,key=lambda x:-x[0]):
            add("fa","آموزش "+fa+" در پوکر","topic",n)
            add("en",en+" in poker","topic",n)
    stop=set(base.words("که را با از در یا و یک تا به برای چه چرا چطور می ها درس فصل قسمت آموزش فارسی پوکر تگزاس هولدم the is your how by or what when with you and for to of on in lesson part poker learn shorts"))
    pairs=Counter()
    for title in titles:
        words=title.split()
        candidates=dict.fromkeys((x,y) for x,y in zip(words,words[1:]) if x!=y and x.isalpha() and y.isalpha()
                                  and len(x)>=3 and len(y)>=3 and x not in stop and y not in stop)
        pairs.update(candidates.keys())
    for (x,y),n in pairs.most_common():
        # A small catalog may not yet have any repeated phrases. Show their support as one.
        if n<2 and (poker or len(found["en"])+len(found["fa"])>=3):break
        phrase=x+" "+y
        if re.fullmatch(r"[\u0600-\u06ff ]+",phrase):
            add("fa",("آموزش پوکر " if poker else "آموزش ")+phrase,"phrase",n)
        elif re.fullmatch(r"[a-z ]+",phrase):
            add("en",phrase+" tutorial","phrase",n)
    return found
