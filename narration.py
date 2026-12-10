from functools import lru_cache
from io import BytesIO
from pathlib import Path
from threading import Lock
import wave

MODELS = Path(__file__).resolve().parent / "models"
VOICES = {"warm": "af_heart", "gentle": "af_bella", "deep": "am_michael"}
LOCK = Lock()


@lru_cache(maxsize=1)
def engine():
    from kokoro_onnx import Kokoro
    from onnxruntime import InferenceSession, SessionOptions

    options = SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    session = InferenceSession(
        str(MODELS / "kokoro-v1.0.int8.onnx"),
        options,
        providers=["CPUExecutionProvider"],
    )
    return Kokoro.from_session(session, str(MODELS / "voices-v1.0.bin"))


def render_narration(text, voice):
    with LOCK:
        audio, sample_rate = engine().create(text, voice=VOICES[voice], speed=0.94, lang="en-us")
    output = BytesIO()
    with wave.open(output, "wb") as recording:
        recording.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
        recording.writeframes((audio.clip(-1, 1) * 32767).astype("<i2").tobytes())
    return output.getvalue()
