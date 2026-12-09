#!/usr/bin/env python3
"""Build a scene-anchored local Russian voice/SFX mix. Run with piper-tts installed."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess as sp
import tempfile
import wave
import numpy as np
from scipy import signal
from piper import PiperVoice

PARSER=argparse.ArgumentParser(description=__doc__)
PARSER.add_argument("--model",required=True,type=Path)
PARSER.add_argument("--out",type=Path,default=Path("out/gpu-rebuilt/sound"))
ARGS=PARSER.parse_args()
ROOT=ARGS.out.resolve()
ROOT.mkdir(parents=True,exist_ok=True)
FS = 48_000
RUN = 51.0
# Speech can stop early; leave a short air-gap at the next cue.
VO = [
    (.18,4.12,"Откуда видеокарта знает, каким цветом сделать каждый пиксель?"),
    (4.26,6.65,"Процессор отдаёт команду на отрисовку."),
    (6.70,9.00,"Она доходит до видеокарты через разъём."),
    (9.18,12.60,"Под системой охлаждения — графический чип."),
    (13.25,16.40,"Он берёт форму и текстуры из видеопамяти."),
    (16.56,18.75,"Вот один треугольник."),
    (20.78,22.03,"Сдвинем его вправо."),
    (22.11,24.15,"Центр попал внутрь — клетка включилась."),
    (24.17,25.79,"Вышел за край — погасла."),
    (26.10,29.24,"Место пикселя уже известно. Теперь нужен цвет."),
    (29.32,34.00,"Повернём ту же поверхность к свету: её пиксели станут светлее."),
    (34.20,37.31,"Графический чип считает сразу много пикселей."),
    (37.36,40.48,"Как несколько рабочих мест, которые заполняют один кадр."),
    (40.68,44.10,"Готовые цвета записываются в буфер кадра."),
    (44.27,47.60,"Затем этот же кадр появляется на экране."),
    (47.77,50.96,"Камера сдвинулась? Видеокарта строит новый кадр."),
]
def ff(args):
    return sp.check_output(["ffmpeg","-hide_banner","-v","error",*args],stderr=sp.PIPE)
def write(path,a,scale=1.):
    b = np.int16(np.rint(np.clip(a*scale, -.999,.999)*32767))
    with wave.open(str(path),'wb') as w:
        w.setparams((b.shape[1] if b.ndim==2 else 1,2,FS,0,'NONE','not compressed'))
        w.writeframes(b.astype('<i2').tobytes())

m=str(ARGS.model.resolve())
voice=PiperVoice.load(m)
voice_bus=np.zeros(int(FS*RUN),dtype=np.float64)
vo_cues=[]
for i,(start,end,phrase) in enumerate(VO,1):
    raw=ROOT/f"take-{i:02}.wav"
    with wave.open(str(raw),"wb") as w:
        voice.synthesize_wav(phrase,w)
    a=np.frombuffer(ff(["-i",str(raw),"-af","highpass=f=70","-ar",str(FS),"-ac","1","-f","f32le","-"]),"<f4").astype(float)
    # Detect speech at -54 dBFS; preserve a 30ms consonant margin on both sides.
    nz=np.flatnonzero(abs(a)>.002)
    if len(nz): a=a[max(nz[0]-1440,0):min(nz[-1]+1440,len(a))]
    dur=len(a)/FS
    space=end-start
    tempo=max(.94,dur/max(.1,space-.055))
    if tempo>1.28:
        raise RuntimeError(f'{i} too fast ({tempo:.3f}): {phrase}')
    b=np.frombuffer(sp.check_output(["ffmpeg","-hide_banner","-v","error","-ar",str(FS),"-ac","1","-f","f32le","-i","-","-af",f"atempo={tempo:.5f},acompressor=threshold=-19dB:ratio=2:attack=10:release=100","-f","f32le","-"],input=a.astype("<f4").tobytes()),"<f4").astype(float)
    if len(b)>int(space*FS):
        raise RuntimeError(f"{i} overflows ({len(b)/FS:.3f}>{space:.3f}): {phrase}")
    fade=288
    b[:fade]*=np.linspace(0,1,fade)
    b[-fade:]*=np.linspace(1,0,fade)
    # tame phrase-to-phrase level without compressing pauses
    win=max(.003,np.sqrt(np.mean(b[b*b>1e-6]**2)))
    b*=min(.113/win,.70/max(.01,np.max(abs(b))))
    p=round(start*FS)
    voice_bus[p:p+len(b)]+=b
    vo_cues.append(dict(from_seconds=start,to_seconds=round(start+len(b)/FS,4),spoken=phrase,speed=round(tempo,3)))
    print(f'{i:02} {start:05.2f} {start+len(b)/FS:05.2f} {tempo:.3f} {phrase}',flush=True)

# Subtle sound motifs, using synthesized filtered noise/sines only.
sfx=np.zeros((len(voice_bus),2))
rng=np.random.default_rng(41388)
def effect(sec,length,kind,amplitude,pan=0):
    t=np.arange(round(FS*length))/FS
    n=rng.normal(size=len(t))
    x=signal.sosfilt(signal.butter(2,[280,3700],btype="bandpass",fs=FS,output="sos"),n)
    if kind=='arrival':
        a=(.7*np.sin(2*np.pi*734*t)+.21*np.sin(2*np.pi*1077*t)+.09*x)*np.exp(-t/0.036)*np.minimum(t/.007,1)
    elif kind=='slide':
        a=x*.62*(np.sin(np.pi*t/length)**2)+.18*np.sin(2*np.pi*(192*t+71*t*t))*np.sin(np.pi*t/length)**4
    elif kind=='close':
        a=(.54*np.sin(2*np.pi*247*t)+.28*np.sin(2*np.pi*371*t)+.12*x)*np.exp(-t/.065)*np.minimum(t/.01,1)
    else:
        a=(.65*np.sin(2*np.pi*(440*t+55*t*t))+.22*np.sin(2*np.pi*(660*t+35*t*t))+.04*x)*np.exp(-t/.1)*np.minimum(t/.014,1)
    a*=amplitude/max(.10,max(abs(a)))
    a[-480:]*=np.linspace(1,0,480)
    i=round(sec*FS)
    sfx[i:i+len(t),:]+=a[:,None]*np.sqrt(1+np.array([-pan,pan]))[None,:]
for args in [
    (1.11,.22,'slide',.022,0),
    (6.95,.16,'arrival',.030,.22),
    (11.42,.28,'slide',.029,-.22),
    (14.76,.14,'arrival',.027,-.12),
    (15.92,.14,'arrival',.024,.12),
    (21.08,.22,'close',.039,0),
    (21.74,.65,'slide',.026,-.10),
    (22.43,.17,'arrival',.025,.20),
    (24.10,.30,'close',.019,-.12),
    (28.2,.43,'slide',.019,.10),
    (32.35,.41,'screen',.026,0),
    (35.7,.12,'arrival',.018,-.22),
    (35.84,.12,'arrival',.018,0),
    (35.96,.14,'arrival',.016,.22),
    (42.12,.15,'close',.025,0),
    (45.10,.49,'screen',.033,0),
    (48.68,.37,'slide',.019,.1),
]: effect(*args)
write(ROOT/'gpu-voice.wav',voice_bus)
write(ROOT/'gpu-effects.wav',sfx)

with tempfile.TemporaryDirectory() as d:
    raw=Path(d)/'sum.wav'
    mix=voice_bus[:,None]+sfx
    write(raw,mix)
    # Two-pass EBU normalization, preserving alignment and limiting to -1.5 dBTP.
    cmd=["ffmpeg","-hide_banner","-nostats","-i",str(raw),"-af"]
    p=sp.run([*cmd,"loudnorm=I=-16:LRA=9:TP=-1.5:print_format=json","-f","null","-"],capture_output=True,check=True)
    s=p.stderr.decode()
    stats=json.loads(s[s.rfind('{'):s.rfind('}')+1])
    filt=f'loudnorm=I=-16:LRA=9:TP=-1.5:measured_I={stats["input_i"]}:measured_LRA={stats["input_lra"]}:measured_TP={stats["input_tp"]}:measured_thresh={stats["input_thresh"]}:offset={stats["target_offset"]}:linear=true'
    out=ROOT/'gpu-voice-and-effects.wav'
    ff(["-y","-i",str(raw),"-af",f"{filt},aresample=48000,apad,atrim=duration={RUN:.3f}","-ar",str(FS),"-ac","2","-c:a","pcm_s16le",str(out)])
    with wave.open(str(out),"rb") as w:
        assert (w.getframerate(),w.getnchannels(),w.getnframes())==(FS,2,round(FS*RUN))
    (ROOT/'gpu-sound-cues.json').write_text(json.dumps({"duration":RUN,"rate":FS,"voice":"Piper ru_RU-dmitri-medium, local","normalized":stats,"sha256":hashlib.sha256(out.read_bytes()).hexdigest(),"cues":vo_cues},ensure_ascii=False,indent=2)+'\n')
