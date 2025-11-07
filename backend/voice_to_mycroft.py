# voice_listener.py
import json
import queue
import threading
import pyaudio
from vosk import Model, KaldiRecognizer
import requests

BACKEND_URL = "http://localhost:5002/voice/process"

def listen_and_send():
    model = Model("model")  # Path to your downloaded Vosk model folder
    rec = KaldiRecognizer(model, 16000)
    mic = pyaudio.PyAudio()
    stream = mic.open(format=pyaudio.paInt16, channels=1, rate=16000,
                      input=True, frames_per_buffer=8192)
    stream.start_stream()

    print("🎙️ Listening... say something like 'set alarm for 8:30' or 'stop alarm'")

    while True:
        data = stream.read(4096, exception_on_overflow=False)
        if rec.AcceptWaveform(data):
            result = json.loads(rec.Result())
            text = result.get("text", "").strip().lower()
            if text:
                print(f"Heard: {text}")
                try:
                    res = requests.post(BACKEND_URL, json={"text": text})
                    print("AI:", res.json().get("response"))
                except Exception as e:
                    print("⚠️ Error sending to backend:", e)
