#!/usr/bin/env python3
"""Build a local FM-free voice track and its exact TTS phrase timing for AnatomyGpuFull."""
import argparse, json, pathlib, subprocess, tempfile, wave
from piper import PiperVoice

root = pathlib.Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser()
parser.add_argument("--model", required=True)
args = parser.parse_args()
story_path = root / "src/samples/gpu-feature/story.json"
story = json.loads(story_path.read_text())
voice = PiperVoice.load(args.model)
rate = 48000
out = bytearray(round(story["duration"]*rate)*2)
captions = []
def cmd(values):
    return subprocess.check_output(values, stderr=subprocess.PIPE)
with tempfile.TemporaryDirectory() as d:
    d = pathlib.Path(d)
    for scene in story["scenes"]:
        phrases = []
        for i,(caption,body) in enumerate(scene["lines"]):
            raw = d/f'{scene["id"]}-{i}.wav'
            with wave.open(str(raw),"wb") as w:
                voice.synthesize_wav(body,w)
            with wave.open(str(raw),"rb") as w:
                phrases.append((caption,body,raw,w.getnframes()/w.getframerate()))
        pos = scene["from"]+.11
        gap = .14
        available = scene["to"]-pos-.23-gap*(len(phrases)-1)
        tempo = max(1.0, sum(p[3] for p in phrases)/available)
        if tempo>1.32:
            raise RuntimeError(f'{scene["id"]}: shorten phrase or change the storyboard ({tempo:.2f}×)')
        for cap,line,raw,dur in phrases:
            audio = cmd(["ffmpeg","-v","error","-i",str(raw),"-af",f"atempo={tempo:.5f},highpass=f=70,acompressor=threshold=-19dB:ratio=2.2:attack=16:release=135,afade=t=in:d=0.012,volume=1.3","-ar",str(rate),"-ac","1","-f","s16le","-"])
            i=round(rate*pos)*2
            end=pos+len(audio)/(2*rate)
            if end>scene["to"]-.035:
                raise RuntimeError(f'line exceeds scene window: {line}, {end:.2f}')
            out[i:i+len(audio)]=audio
            captions.append({"scene":scene["id"],"start":round(pos,4),"end":round(end,4),"text":cap,"spoken":line})
            pos=end+gap
    raw_wave=d/"voice.wav"
    with wave.open(str(raw_wave),"wb") as w:
        w.setparams((1,2,rate,0,"NONE","not compressed"))
        w.writeframes(out)
    public = root/"public/gpu-feature"
    public.mkdir(parents=True,exist_ok=True)
    subprocess.run(["ffmpeg","-y","-v","error","-i",str(raw_wave),"-af","loudnorm=I=-16:LRA=7:TP=-1.7","-ar","48000","-ac","1","-c:a","libmp3lame","-b:a","112k",str(public/"voice.mp3")],check=True)
(story_path.parent/"captions.json").write_text(json.dumps(captions, ensure_ascii=False,indent=2)+"\n")
print(f"{len(captions)} voiced phrases, aligned caption start and end from the encoded chunks")
