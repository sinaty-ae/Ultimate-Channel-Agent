"""Local verification for separately supplied engines. No live profile, source uploads or network downloads."""
import argparse
import base64
import json
from pathlib import Path
import sys
import wave
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import quality,local_models,local_art,base

def benchmark():
    samples={
        "fa":[("آموزش نورپردازی","روش تنظیم نور برای عکاسی","دستور پخت آش"),
              ("چطور بلوف بزنم","Bluffing in poker","Beginner tournament strategy"),
              ("آوت ها را چطور بشمارم","Counting poker outs","Should I fold?"),
              ("صدای میکروفون","میکروفون و صدا","نورپردازی دوربین"),
              ("آموزش مدیریت سرمایه","Poker bankroll management","پایان یک داستان"),
              ("چطور دوربین را تنظیم کنم","Camera settings for portraits","طراحی سایت"),
              ("آموزش شنا","Swimming for beginners","Learn a language"),
              ("حل مشکل نویز صدا","Audio noise reduction","Strategy for learning English")],
        "en":[("How to handle stress at work","Managing workplace anxiety","Running a bakery"),
              ("How to fix blurry pictures","Photography focus problems","Should you buy a new camera?"),
              ("How can I grow tomatoes?","Planting tomatoes in a small garden","Changing a flat tire"),
              ("A beginner's guide to budgeting","Personal finance basics","Professional photography"),
              ("Playing chess with a friend","An introduction to chess","Piano practice for kids"),
              ("What to pack for a mountain hike","Trekking gear checklist","How to make fresh bread"),
              ("What gives an acoustic guitar its sound?","Guitar tone and resonance","American football tactics"),
              ("Effects of rising rent","The cost of housing","Managing light for portraits")]}
    encoded=local_models.vectors(local_models.engines.BGE,[s for rows in samples.values() for case in rows for s in case])
    def similarity(q,t):return sum(x*y for x,y in zip(q,t))
    stream=iter(encoded)
    result={}
    for language,rows in samples.items():
        scores=[(similarity(q,pos),similarity(q,neg)) for q,pos,neg in
            ((next(stream),next(stream),next(stream)) for _ in rows)]
        result[language]=dict(total=len(rows),rankedFirst=sum(a>b for a,b in scores),
              accepted=sum(a>=.72 for a,b in scores),wrongThreshold=sum(b>=.72 for a,b in scores))
    return result


def check(options):
    result={}
    if options.benchmark:result['benchmark']=benchmark()
    if options.text:
        response=local_models.chat(options.text,"Answer briefly in English. Name the subject of these words.",dict(words=["camera","photograph"]))
        result["text"]=dict(returned=bool(response.strip()),length=len(response))
    if options.embeddings:
        a,b,c=local_models.vectors(options.embeddings,["آموزش نورپردازی","روش تنظیم نور برای عکاسی","دستور پخت آش"])
        dot=lambda x,y:sum(m*n for m,n in zip(x,y))
        result["embeddings"]=dict(dimensions=len(a),ranksRelatedFirst=dot(a,b)>dot(a,c))
    if options.cover or options.comfy:
        r=local_art.background(dict(engine='comfy' if options.comfy else 'diffusers',prompt="Close-up tabletop detail, one glazed blue teacup, soft window light, no type"))
        raw=base64.b64decode(r["png"],validate=True)
        result["cover"]=dict(dimensions=[int.from_bytes(raw[i:i+4],"big") for i in (16,20)])
    if options.voice:
        if not options.expected:raise ValueError("Supply the expected spoken phrase")
        with wave.open(str(options.voice),"rb") as f:
            if (f.getframerate(),f.getsampwidth(),f.getnchannels())!=(16000,2,1) or not 1600<=f.getnframes()<=1920000:
                raise ValueError("Use a mono 16 kHz 16-bit WAV, 0.1–120 seconds")
            data=base64.b64encode(f.readframes(f.getnframes())).decode()
        r=quality.whisper(dict(lang=options.lang),dict(pcm=data))
        actual=" ".join(x[2] for x in r["segments"])
        result["voice"]=dict(segments=len(r["segments"]),matches=base.key(options.expected) in base.key(actual))
    return result


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--benchmark',action='store_true')
    parser.add_argument("--text")
    parser.add_argument("--embeddings")
    parser.add_argument("--voice",type=Path)
    parser.add_argument("--expected")
    parser.add_argument("--lang",choices=("fa","en"),default="fa")
    parser.add_argument("--cover",action="store_true")
    parser.add_argument("--comfy",action="store_true")
    args=parser.parse_args()
    state=dict(voice=quality.speech_capabilities(),cover=local_art.capabilities(),
               bge=bool(local_models.engines.bge_folder()),qwen=bool(local_models.loopback_text.paths()),
               comfy=bool(local_models.engines.image_paths()),ollama=local_models.models())
    print(json.dumps({"available":state},ensure_ascii=False))
    result=check(args)
    if result:
        print(json.dumps(result,ensure_ascii=False))
        if any(s["rankedFirst"]!=s["total"] or s["wrongThreshold"] for s in result.get("benchmark",{}).values()):
            raise SystemExit(1)
        if (result.get("voice",{}).get("matches") is False or result.get("embeddings",{}).get("ranksRelatedFirst") is False
             or result.get("cover",{}).get("dimensions",[768,448])!=[768,448]):
            raise SystemExit(1)
    else:print("Availability only. No inference requested.")
