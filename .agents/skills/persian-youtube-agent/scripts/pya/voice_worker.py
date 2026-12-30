"""Isolated Piper runtime. Read a bounded set of lines, return raw PCM and local word times."""
import json
from pathlib import Path
import re
import sys

# length scale, pitch ratio, expression noise, rhythm noise, sentence gap, release
STYLES = {
    "lesson": (1.14, 1.0, .39, .21, .29, .45),
    "ad": (1.045, 1.022, .43, .28, .18, .32),
    "energy": (1.00, 1.038, .47, .34, .15, .28),
    "story": (1.17, .987, .42, .27, .38, .56),
}
READ = {"۰":"صفر", "۱":"یک", "۲":"دو", "۳":"سه", "۴":"چهار", "۵":"پنج", "۶":"شش",
        "۷":"هفت", "۸":"هشت", "۹":"نُه", "۱۰":"ده", "۱۱":"یازده", "۱۲":"دوازده", "۱۳":"سیزده",
        "دل":"دِل","گشنیز":"گِشنیز","ضربدری":"ضَربدَری"}

# Correct common Persian clitics, loanwords and ezafe only when the context matches.
SOUNDS = {"آوت":"ˈɑʔuːt","کتانی":"katˈuni","دستت":"dastˈet","تاش":"tˈɑʃ","می‌خوای":"mixˈɑj",
          "گشنیز":"ɡeʃnˈiz","ضربدری":"zarbədˈari","ببند":"bebˈand"}
LINKS = {("رنگ","دل"):"rˈanɡe",("تکمیل","رنگ"):"takmˈile",("کل","دسته"):"kˈolle",
         ("تضمین","برد"):"tazmˈine",("کتانی","سفید"):"katˈunije",("تو","جلسه"):"tˈu"}


def pronounce(voice,group,lang,name=""):
    phrase=" ".join(w for _,w in group)
    if lang!="fa":
        return phrase
    seq=voice.phonemize(phrase)
    if len(seq)!=1:
        return phrase
    sounds="".join(seq[0]).split()
    if len(sounds)!=len(group):
        return phrase
    words=[a.strip("؟،.؛!?«»") for a,_ in group]+[""]
    for i,phone in enumerate(sounds):
        fix=LINKS.get((words[i],words[i+1]),SOUNDS.get(words[i]))
        if name=="reza":
            fix={"آوت":"ˈɑut","می‌مونه":"miːmˈuːne","تاش":"tˈɑʃ"}.get(words[i],fix)
        if fix and not any(c in group[i][0] for c in "َُِ"):
            sounds[i]=fix+phone[len(phone.rstrip(",.?!;")):]
    return "[["+" ".join(sounds)+"]]"


def tokens(text, lang):
    pairs = []
    for token in text.split():
        if not any(c.isalnum() for c in token):
            if pairs:
                pairs[-1][0] += " " + token
                pairs[-1][1] += "," if token in ("–","—","-") else ""
            continue
        spoken = token.translate(str.maketrans({"“":"", "”":"", "«":"", "»":"", "’":"'", "…":".", "[":"", "]":""}))
        if lang == "fa":
            spoken = re.sub(r"[\w\u200c]+", lambda m: READ.get(m[0],m[0]), spoken)
            spoken = spoken.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹،؟", "0123456789,?"))
        pairs.append([token, spoken])
    if not pairs:
        raise ValueError("Check narration text")
    return pairs


def word_spans(alignments, pairs, n):
    """Match original words to the model's actual phoneme intervals, including merged words."""
    spans = []
    cursor = 0
    start = end = None
    for a in alignments:
        at = cursor
        cursor += int(a.num_samples)
        if a.phoneme in (" ", "$", "^", "_"):
            if start is not None:
                spans.append((start,end))
                start = end = None
        elif a.phoneme not in ",.!?;:،؟" and cursor > at:
            if start is None:
                start = at
            end = cursor
    if start is not None:
        spans.append((start,end))
    if not spans:
        spans = [(0,n)]
    if len(spans) == len(pairs):
        return spans, True
    # eSpeak can join clitics or expand a number. Interpolate only inside spoken intervals.
    sizes = [max(1,sum(c.isalnum() for c in w)) for _,w in pairs]
    scale = sum(b-a for a,b in spans)/sum(sizes)
    def edge(units, left):
        x = round(units*scale)
        for a,b in spans:
            if x < b-a or (x == b-a and not left):
                return a+x
            x -= b-a
        return spans[-1][1]
    result = []
    offset = 0
    for size in sizes:
        result.append((edge(offset,True),edge(offset+size,False)))
        offset += size
    return result, False


def main():
    import numpy as np
    from piper_tts import PiperVoice, SynthesisConfig
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from voice_models import BANK
    sys.path.pop(0)
    cfg = json.load(sys.stdin)
    length,pitch,noise,rhythm,gap,tail = STYLES[cfg["tone"]]
    models, results = {}, []
    total = 0
    for i, scene in enumerate(cfg["lines"]):
        lang,model,speaker = BANK[scene["voice"]]
        if model not in models:
            models[model] = PiperVoice.load(Path(sys.prefix)/(model+".onnx"), include_alignments=True)
        voice = models[model]
        rate = round(voice.config.sample_rate*pitch)
        # Balance each model's native reading pace before applying the user's pace.
        pacing={"reza":.84,"piper":1.05,"mana":1.06}.get(scene["voice"],1.0)
        options = SynthesisConfig(speaker_id=speaker, length_scale=pacing*length*100/cfg["speed"],
                                  noise_scale=noise, noise_w_scale=rhythm)
        groups = [[]]
        for pair in tokens(scene["text"],lang):
            groups[-1].append(pair)
            if pair[1].endswith((".","!","?","؛",";")):
                groups.append([])
        groups = [g for g in groups if g]
        words, parts = [], []
        pos = 0
        def silence(sec):
            nonlocal pos
            samples = round(sec*rate)
            parts.append(np.zeros(samples,dtype=np.float32))
            pos += samples
        silence(.18)
        wait = None
        for j,group in enumerate(groups):
            phrase = pronounce(voice,group,lang,scene["voice"])
            # A leading prosodic boundary keeps the initial consonant out of the silent lead-in.
            if scene["voice"]=="piper" and phrase.startswith("[["):
                phrase="[[, "+phrase[2:]
            # Very short isolated replies can collapse to noise with the Mana voice.
            # Supply a prosodic lead-in and discard it at its phoneme boundary.
            lead_in=scene["voice"]=="mana" and len(group)<=2 and phrase.startswith("[[")
            if lead_in:
                phrase="[[hˈɑlɑ, "+phrase[2:]
            audio, aligns = [], []
            for chunk in voice.synthesize(phrase,options,include_alignments=True):
                audio.append(chunk.audio_float_array.reshape(-1))
                if not chunk.phoneme_alignments:
                    raise RuntimeError("Alignment support is required")
                aligns.extend(chunk.phoneme_alignments)
            if not audio:
                raise ValueError("Empty line")
            samples = np.concatenate(audio)
            if lead_in:
                split=next(i+1 for i,a in enumerate(aligns) if a.phoneme==" ")
                skip=sum(int(a.num_samples) for a in aligns[:split])
                samples=samples[skip:]
                aligns=aligns[split:]
            if len(samples) < 400 or not np.isfinite(samples).all():
                raise ValueError("Invalid voice")
            spans, exact = word_spans(aligns,group,len(samples))
            above = np.flatnonzero(np.abs(samples) > .009)
            if not len(above):
                raise ValueError("Silent phrase")
            lo = max(0,int(above[0]) - round(.047*rate),spans[0][0]-round(.032*rate))
            if exact:
                # Isolated short noises can precede a long first phoneme.
                inside=above[(above>=lo)&(above<spans[0][1])]
                gaps=np.where(np.diff(inside)>rate*.145)[0]
                if len(gaps):
                    lo=max(lo,int(inside[gaps[-1]+1])-round(.055*rate))
            hi = min(len(samples),int(above[-1]) + round(.09*rate),spans[-1][1]+round(.05*rate))
            samples = samples[lo:hi].copy()
            ramp = min(len(samples)//2,round(rate*.009))
            samples[:ramp] *= np.linspace(0,1,ramp)
            samples[-ramp:] *= np.linspace(1,0,ramp)
            for (a,b),(word,_) in zip(spans,group):
                start = pos+max(0,min(a-lo,len(samples)-1))
                stop = pos+min(len(samples),max(start-pos+1,b-lo))
                words.append(dict(word=word,start=round(start/rate,4),end=round(stop/rate,4),
                                  aligned=exact))
            pos += len(samples)
            parts.append(samples)
            if j == 0 and scene["wait"]:
                wait = round(pos/rate,4)
                silence(scene["wait"])
            elif j+1 < len(groups):
                silence(gap)
            if total+pos/rate > 300:
                raise ValueError("Narration too long")
        silence(tail)
        wave = np.concatenate(parts)
        active = wave[np.abs(wave) > .015]
        if not len(active):
            raise ValueError("Speech level")
        gain = min(.86/np.max(np.abs(wave)), .16/np.sqrt(np.mean(active**2)))
        pcm = np.rint(wave*gain*32767).astype("<i2")
        pcm.tofile(f"take-{i}.raw")
        total += len(pcm)/rate
        results.append(dict(words=words,rate=rate,wait=wait))
    print(json.dumps(results))


if __name__ == "__main__":
    main()
