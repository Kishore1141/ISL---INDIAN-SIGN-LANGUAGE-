"""Text-to-speech for ISL-Voice.

speak(text, lang="en") returns the path of an audio file:
  * gTTS (Google, needs internet) writes an .mp3 file. This is the primary engine.
  * pyttsx3 (offline, uses the system voice) writes a .wav file. Used if gTTS fails, for example offline.
  * Audio is cached by a SHA-256 hash of (language, accent, text), so the same sentence is never generated twice.
"""
import hashlib
import logging
from pathlib import Path

import config

log = logging.getLogger("isl_voice.tts")


def _cache_path(text: str, lang: str, tld: str, ext: str) -> Path:
    key = hashlib.sha256(f"{lang}|{tld}|{text}".encode("utf-8")).hexdigest()
    return config.CACHE_DIR / f"{key}.{ext}"


def _find_cached(text: str, lang: str, tld: str) -> Path | None:
    for ext in ("mp3", "wav"):
        p = _cache_path(text, lang, tld, ext)
        if p.exists() and p.stat().st_size > 0:
            return p
    return None


def _speak_gtts(text: str, lang: str, tld: str) -> Path:
    from gtts import gTTS
    out = _cache_path(text, lang, tld, "mp3")
    gTTS(text=text, lang=lang, tld=tld).save(str(out))
    if out.stat().st_size == 0:
        out.unlink(missing_ok=True)
        raise RuntimeError("gTTS wrote an empty file")
    return out


def _speak_pyttsx3(text: str, lang: str, tld: str) -> Path:
    import pyttsx3
    out = _cache_path(text, lang, tld, "wav")
    engine = pyttsx3.init()
    engine.setProperty("rate", 160)
    engine.save_to_file(text, str(out))
    engine.runAndWait()
    if not out.exists() or out.stat().st_size == 0:
        out.unlink(missing_ok=True)
        raise RuntimeError("pyttsx3 wrote no audio (is a speech engine such as espeak installed?)")
    return out


def speak(text: str, lang: str = config.TTS_DEFAULT_LANG, tld: str = "com") -> str:
    """Return the path to an audio file for `text`. Raises RuntimeError if no engine works."""
    text = " ".join(text.split())
    if not text:
        raise ValueError("speak() needs non-empty text")
    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)

    cached = _find_cached(text, lang, tld)
    if cached:
        return str(cached)

    try:
        return str(_speak_gtts(text, lang, tld))
    except Exception as exc:                       # no internet, blocked, or gTTS error
        log.warning("gTTS failed (%s); trying pyttsx3", exc)

    try:
        return str(_speak_pyttsx3(text, lang, tld))
    except Exception as exc:
        raise RuntimeError(f"No text-to-speech engine worked: {exc}") from exc


def cache_file_name(path: str) -> str:
    return Path(path).name
