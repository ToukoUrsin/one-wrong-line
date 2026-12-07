"""vo.py: narration lines for the film with ElevenLabs text to speech (with timestamps).
usage: vo.py film/vo.json OUTDIR   (needs ELEVENLABS_API_KEY in the environment)"""
import sys, json, base64, urllib.request, os
cfg = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
key = os.environ['ELEVENLABS_API_KEY']
for k, text in cfg['lines'].items():
    mp3 = f'{out}/{k}.mp3'
    if os.path.exists(mp3): continue
    body = json.dumps({'text': text, 'model_id': cfg['model_id'], 'voice_settings': cfg['voice_settings']}).encode()
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{cfg['voice_id']}/with-timestamps?output_format=mp3_44100_128", data=body, headers={'xi-api-key': key, 'content-type': 'application/json'})
    r = json.load(urllib.request.urlopen(req))
    open(mp3, 'wb').write(base64.b64decode(r['audio_base64']))
    a = r['alignment']; json.dump({'text': text, 'chars': a['characters'], 'start': a['character_start_times_seconds'], 'end': a['character_end_times_seconds']}, open(f'{out}/{k}.json', 'w'))
    print(k, round(a['character_end_times_seconds'][-1], 2))
