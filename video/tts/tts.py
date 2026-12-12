"""Kokoro-82M TTS: python tts.py lines.json out_dir [voice] [speed]
lines.json = [{"id": "...", "text": "..."}]. Writes <id>.wav and durations.json, then exits (frees the model)."""
import json, sys, os
import soundfile as sf
from kokoro_onnx import Kokoro

here = os.path.dirname(os.path.abspath(__file__))
lines = json.load(open(sys.argv[1]))
out = sys.argv[2]
voice = sys.argv[3] if len(sys.argv) > 3 else "af_heart"
speed = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
os.makedirs(out, exist_ok=True)
k = Kokoro(os.path.join(here, "models/kokoro-v1.0.onnx"), os.path.join(here, "models/voices-v1.0.bin"))
durs = {}
for l in lines:
    samples, sr = k.create(l["text"], voice=voice, speed=speed, lang="en-us")
    sf.write(os.path.join(out, l["id"] + ".wav"), samples, sr)
    durs[l["id"]] = round(len(samples) / sr, 3)
json.dump(durs, open(os.path.join(out, "durations.json"), "w"), indent=1)
print(f"{len(lines)} clips, voice {voice}, total {sum(durs.values()):.1f}s")
