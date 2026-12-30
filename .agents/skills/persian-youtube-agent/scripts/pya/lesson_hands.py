"""Verify fictional two-hand Texas Hold'em showdown examples for the editor."""
from collections import Counter
from itertools import combinations
import re
from . import base

RANKS="23456789TJQKA"
SUITS="CDHS"
SYMBOLS="♣♦♥♠"
TYPES=("high","pair","two","trips","straight","flush","full","quads","straightFlush")
EXAMPLES=(
    ("A♣ 9♦ 6♠ 3♣ 2♥","A♦ K♠","A♥ Q♦"),
    ("A♣ K♦ Q♠ 9♣ 2♥","A♦ 8♠","A♥ 7♦"),
    ("A♣ K♦ Q♠ 4♣ 2♥","A♦ 8♠","A♥ 7♦"),
    ("A♣ 2♦ 3♣ 4♠ K♥","5♥ 9♥","6♠ 5♠"),
    ("T♥ J♥ Q♥ K♥ A♥","2♣ 3♦","7♠ 9♠"),
)


def parse(text,n):
    if not isinstance(text,str) or len(text)>120:raise ValueError("Check cards.")
    text=base.norm(text).upper().replace("\ufe0f","").replace("\ufe0e","")
    text=text.translate(str.maketrans(SYMBOLS,SUITS))
    tokens=re.split(r"[\s,،]+",text.strip())
    if len(tokens)!=n or any(not re.fullmatch(r"(?:[2-9TJQKA]|10)[CDHS]",x) for x in tokens):
        raise ValueError("خال و رتبه را مثل A♠ یا 10H بنویس. کارت‌ها با فاصله جدا شوند. / Use a rank and suit, e.g. AS 10H.")
    return [x.replace("10","T") for x in tokens]


def rank(c):
    return RANKS.index(c[0])+2


def five(cards):
    counts=Counter(map(rank,cards))
    by_count=sorted(((n,r) for r,n in counts.items()),reverse=True)
    order=tuple(r for n,r in by_count)
    pattern=tuple(n for n,r in by_count)
    flush=len({x[1] for x in cards})==1
    straight=len(order)==5 and (order[0]-order[-1]==4 or order==(14,5,4,3,2))
    if straight:
        top=5 if order[-1]==2 and order[0]==14 else order[0]
        return (8 if flush else 4,top)
    if flush:return (5,*order)
    return ({(4,1):7,(3,2):6,(3,1,1):3,(2,2,1):2,(2,1,1,1):1}.get(pattern,0),*order)


def best(board,hand):
    # Prefer the board on equal ranks. Suit never decides a winner.
    score,cards=max(((five(group),group) for group in combinations(board+hand,5)),key=lambda x:x[0])
    order=list(score[1:])
    if score[0] in (4,8):
        order=[x if x>1 else 14 for x in range(score[1],score[1]-5,-1)]
    return dict(cards=list(sorted(cards,key=lambda x:order.index(rank(x)))),rank=list(score[1:]),
                kind=TYPES[score[0]],score=score,used=sum(x in hand for x in cards))


def display(cards):
    return " ".join(c[0].replace("T","10")+SYMBOLS[SUITS.index(c[1])] for c in cards)


def compare(d):
    board=parse(d.get("board"),5)
    a=parse(d.get("first"),2)
    b=parse(d.get("second"),2)
    if len(set(board+a+b))!=9:raise ValueError("یک کارت دوبار آمده. هر ۹ کارت باید متفاوت باشند. / Duplicate card.")
    left,right=best(board,a),best(board,b)
    x,y=left.pop("score"),right.pop("score")
    winner="first" if x>y else "second" if x<y else "tie"
    diff=next((i for i,(l,r) in enumerate(zip(x,y)) if l!=r),None)
    decisive=[RANKS[x[diff]-2],RANKS[y[diff]-2]] if diff else []
    return dict(board=board,first=a,second=b,left=left,right=right,winner=winner,
                reason="tie" if diff is None else "kind" if not diff else "rank",decisive=decisive,
                example=" · ".join(display(c) for c in (board,a,b)))


def examples():
    return [dict(board=r[0],first=r[1],second=r[2]) for r in EXAMPLES]
