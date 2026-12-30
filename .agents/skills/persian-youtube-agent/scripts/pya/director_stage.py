"""Turn a checked shot list into editable studio layers, in either aspect ratio."""


CARDS={"hearts","cards","outs"}
SHOES={"shoe","lacesCross","lacesBar","lacesBoth"}
TALK={"conversation","listen","reply","pause"}


def theme_of(shots):
    kinds={s["visual"] for s in shots}
    return "cards" if kinds & CARDS else "shoe" if kinds & SHOES else "dialog" if kinds & TALK else "studio"


class Layout:
    # Compose in a 720 x 1280 reference stage. Captions and branding keep their own safe areas.
    def __init__(self,shot,wide):
        self.layers=[]
        self.s=shot
        self.wide=wide
        self.factor=.85 if wide else 1
        self.w,self.h=(1280,720) if wide else (720,1280)

    def xy(self,x,y):
        if self.wide:x,y=351+(x-360)*self.factor,364+(y-448)*self.factor
        return dict(x=round(x*100/self.w,3),y=round(y*100/self.h,3))

    def put(self,kind,x,y,w,h,at=0,effect="none",**kw):
        item=dict(kind=kind,**self.xy(x,y),w=round(w*100*self.factor/self.w,3),
                  h=round(h*100*self.factor/self.h,3),start=at,effect=effect,**kw)
        self.layers.append(item)
        return item

    def pic(self,asset,x,y,w,h,at=0,effect=None,**kw):
        return self.put("image",x,y,w,h,at,effect or self.s["move"],asset=asset,**kw)

    def label(self,text,x,y,w,at=0,**kw):
        return self.put("label",x,y,w,54,at,"pop",value=text,color=kw.pop("color","accent"),**kw)

    def wave(self,y,width=475):
        for i,k in enumerate([20,34,65,112,81,42,98,149,74,45,103,84,38,61,23]):
            t=i*1.35
            self.put("bar",360+(i-7)*width/15,y,15,k,t,"rise",color="gold" if i%4==0 else "accent",
                     keys=[dict(t=t+j*13,scale=val) for j,val in enumerate([40,107,57,90,35,102,62])])

    def hand(self,flop):
        for i,(name,x) in enumerate([("cardK",282),("card9",434)]):
            angle=(-1 if i==0 else 1)*8
            self.pic(name,x,357 if flop else 444,145 if flop else 208,200 if flop else 288,i*7,"flip",
                     angle=angle,speed=.64,keys=[dict(t=32,angle=angle*.75),dict(t=98,angle=angle)])
        if flop:
            for i,name in enumerate(("card2","card7","cardJ")):
                self.pic(name,218+i*142,560,130,182,24+i*7,"glide",angle=i-1,speed=.51)
        else:
            self.pic("chip",474,554,116,116,23,"spin",angle=-14,keys=[dict(t=95,angle=21)])

    def count(self,fa):
        for i in range(13):
            row=i//7
            x=360+((i%7)-(3 if not row else 2.5))*82
            t=1+i*1.48
            args={} if i>=4 or self.s["visual"]=="stat" else dict(keys=[dict(t=34,opacity=100),dict(t=53,opacity=14)])
            self.pic("heart",x,346+row*94,73,73,t,"rise",sound="none",**args)
        if self.s["visual"]=="outs":
            for j in range(4):
                self.put("cross",114+82*j,346,56,56,34+j*3,"draw",speed=.23,color="paper",sound="strike" if j==0 else "none")
            # Equations stay left to right even with a Persian paragraph direction.
            for j,v in enumerate("۱۳ − ۴ = ۹".split() if fa else "13 − 4 = 9".split()):
                self.put("text",168+j*96,564,99,104,23+j*9,"pop",value=v,
                         color="gold" if j==4 else "paper",sound="check" if j==4 else "none")
        else:
            self.put("number",360,565,248,122,16,"rise",value="13",color="gold",speed=.94)

    def sneaker(self,last):
        self.put("panel",360,598,425,9,0,"fade",opacity=45,color="ink")
        k=-1 if last else 1
        self.pic("shoe",360,439,633,305,1,self.s["move"],angle=-13*k,speed=.6,
                 keys=[dict(t=21,angle=-12*k,scale=96),dict(t=53,angle=-7*k,scale=103,**self.xy(354,414)),
                       dict(t=100,angle=-11*k,scale=97,**self.xy(360,437))])
        for j in range(3):
            self.put("bar",102+25*j,303-17*j,84-9*j,5,12+j*4,"draw",color="accent",angle=-22)
        for j in range(3):
            self.put("ring",607-j*33,578,22,22,28+j*4,"draw",color=["gold","accent","paper"][j])
        if last:self.put("check",360,615,58,50,45,"draw",color="accent")

    def laces(self,x,cross,delay,both):
        # Each strand has its own reveal. Registration matches the eyelets of the base drawing.
        h=359 if both else 421
        cy=417 if both else 437
        scale=h/800
        self.pic("top",x,cy,400*scale,h,delay,self.s["move"],speed=.48)
        for j in range(6):
            center_y=cy+scale*(-400+24+.927*(231+j*48)+27)
            self.pic(("x" if cross else "b")+str(j),x,center_y,400*scale,70*scale,delay+17+j*7,"fade",
                     sound="tap" if j in (0,5) and not both else "none",speed=.24)
        if not both:
            for j in range(5):
                self.put("bar",x+183,364+37*j,114,10,20+j*7,"draw",angle=19 if cross else 0,color="accent")
                if cross:self.put("bar",x+183,364+37*j,114,10,21+j*7,"draw",angle=-19,color="gold")
            self.put("ring",x-177,436,118,118,25,"draw",color="accent")
            self.put("check",x-177,436,77,68,61,"draw",color="accent")

    def people(self,reply=False):
        for j,key in enumerate(("left","right")):
            speaking=(j==1)==reply
            a=273 if speaking else 241
            self.pic(key,208+j*307,472,a,a+6,j*6,self.s["move"],angle=-3 if j==0 else 3,
                     keys=[dict(t=28,scale=101),dict(t=56,scale=106 if speaking else 97),
                           dict(t=88,scale=100)],sound="none")
        self.pic("bubble",405 if reply else 318,311,188,113,18,"pop",sound="pop",
                 keys=[dict(t=40,angle=-6),dict(t=79,angle=4)])

    def build(self,theme,language,i,n,photo):
        s=self.s
        fa=language=="fa"
        v=s["visual"]
        detail=s["detail"] or s["tag"] or s["line"]
        template="stage"
        if theme=="cards":
            self.pic("chip",8,260,116,116,0,"none",angle=6,opacity=64,depth=1.6,
                     keys=[dict(t=97,angle=48,y=self.xy(8,270)["y"])])
            self.pic("chip",685,597,99,99,0,"none",angle=-31,opacity=74,depth=1.2,
                     keys=[dict(t=100,angle=6)])
        if v=="photo" and photo:
            template="focus"
        elif v in ("cards","hearts"):
            self.hand(v=="hearts" or any(word in s["line"].lower() for word in ("فلاپ","روی میز","flop","board")))
        elif v=="outs" or (theme=="cards" and v=="stat" and ("13" in detail or "۱۳" in detail)):
            self.count(fa)
        elif v=="shoe":self.sneaker(i==n-1)
        elif v in ("lacesBar","lacesCross"):self.laces(360,v=="lacesCross",0,False)
        elif v=="lacesBoth":
            labels=("ضربدری","صاف") if fa else ("Crisscross","Straight") if language=="en" else ("Korsade","Raka")
            for j in (0,1):
                x=216+291*j
                self.laces(x,j==0,j*6,True)
                self.label(labels[j],x,622,176,35+5*j,color="gold" if j==0 else "accent")
        elif v in ("conversation","reply"):self.people(v=="reply")
        elif v=="listen":
            self.pic("ear",361,421,290,290,0,s["move"],sound="none",
                     keys=[dict(t=25,scale=103),dict(t=48,scale=96),dict(t=76,scale=105)])
            self.wave(610,350)
        elif v=="timer":
            for j in range(2):
                self.put("ring",360,435,330+44*j,330+44*j,0,"draw",speed=.75+.2*j,color="accent",
                         opacity=35-j*14,keys=[dict(t=85,scale=111,opacity=12)])
            self.put("timer",360,435,277,277,100-300/s["seconds"],"pop",value="3",color="gold",speed=.24)
        elif v=="pause":
            self.put("ring",360,435,280,280,0,"draw",color="accent")
            for x in (318,402):self.put("panel",x,435,46,124,9,"pop",color="paper")
        elif v=="wave":self.wave(433)
        elif v=="question":
            self.put("ring",360,426,302,302,0,"draw",color="accent")
            self.put("text",360,424,250,249,4,"pop",value="؟" if fa else "?",color="gold",angle=-9,
                     keys=[dict(t=30,angle=5),dict(t=71,angle=-4,scale=106)])
            for j in (-1,1):
                self.put("ring",360+j*221,420+j*28,31,31,15,"draw",color="gold")
        elif v in ("quote","compare","steps","stat"):
            template=v
        else:
            template="focus"
        return dict(template=template,title=s["tag"],details=detail,camera=s["camera"],
                    transition="cut" if not i else s["cut"],layers=self.layers)


def storyboard(brief,shots,image):
    theme=theme_of(shots)
    wide=brief["format"]=="wide"
    parts={"wide" if wide else "felt","poster"}
    scenes=[]
    for i,shot in enumerate(shots):
        art=Layout(shot,wide).build(theme,brief["language"],i,len(shots),image)
        parts.update(l["asset"] for l in art["layers"] if l["kind"]=="image")
        scenes.append(dict(text=shot["line"],caption=shot["line"],cue=shot["detail"],seconds=shot["seconds"],
                           image=image if shot["visual"]=="photo" else "",motion=art,mood=shot["mood"],
                           cueSound=shot["sound"],cueTime=0))
    return theme,parts,scenes
