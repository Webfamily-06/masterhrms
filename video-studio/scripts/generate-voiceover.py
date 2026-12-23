#!/usr/bin/env python3
"""
Free Pro Neural Voiceover + Exact Word-Level Captions Generator (edge-tts).

Generates studio-grade voiceover MP3 + Remotion-compatible Caption[] JSON with exact
word-boundary timestamps so animated karaoke captions & chapter timings stay 100% locked.

Recommended Voices (all 100% free, zero API keys):
  - en-IN-PrabhatNeural             (Indian English Male - Crisp SaaS Narrator, default)
  - en-IN-NeerjaExpressiveNeural    (Indian English Female - Expressive)
  - en-US-AndrewMultilingualNeural  (US English Male - Warm Studio)
  - ta-IN-ValluvarNeural            (Tamil Male)
  - ta-IN-PallaviNeural             (Tamil Female)

Usage:
  py -3 video-studio/scripts/generate-voiceover.py \
    --script video-studio/scripts/s1-e1-script.json \
    --out-dir video-studio/remotion-studio/public/episodes/s1-e1 \
    --voice en-IN-PrabhatNeural
"""
import argparse
import asyncio
import json
import os
import subprocess
from pathlib import Path
import edge_tts


async def synth_segment(text: str, voice: str, rate: str, out_mp3: Path):
    candidates = [voice, "en-US-AndrewNeural", "en-US-AriaNeural", "en-GB-RyanNeural"]
    last_err = None
    for v in dict.fromkeys(candidates):
        for attempt in range(2):
            try:
                comm = edge_tts.Communicate(text, voice=v, rate=rate, boundary="WordBoundary")
                words = []
                audio_bytes = 0
                with open(out_mp3, "wb") as f:
                    async for chunk in comm.stream():
                        if chunk["type"] == "audio":
                            f.write(chunk["data"])
                            audio_bytes += len(chunk["data"])
                        elif chunk["type"] == "WordBoundary":
                            start_ms = round(chunk["offset"] / 10_000)
                            dur_ms = round(chunk["duration"] / 10_000)
                            words.append({
                                "text": chunk["text"],
                                "startMs": start_ms,
                                "endMs": start_ms + dur_ms,
                            })
                if audio_bytes > 500:
                    return words
            except Exception as exc:
                last_err = exc
                await asyncio.sleep(0.5)
    raise RuntimeError(f"TTS failed across candidate voices: {last_err}")


def probe_duration_ms(media_path: Path) -> int:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ],
        text=True,
    ).strip()
    return round(float(out) * 1000)


def make_silence(dur_ms: int, out_wav: Path):
    dur_s = max(0.05, dur_ms / 1000.0)
    subprocess.check_call(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono",
            "-t", f"{dur_s:.3f}",
            "-c:a", "pcm_s16le", str(out_wav),
        ]
    )


async def build_track(segments, voice: str, rate: str, out_dir: Path, prefix: str):
    tmp_dir = out_dir / f"_tmp_{prefix}"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    concat_files = []
    captions = []
    beat_timings = []
    cursor_ms = 0

    for idx, seg in enumerate(segments):
        lead_ms = int(seg.get("leadPauseMs", 0))
        if lead_ms > 0:
            sil = tmp_dir / f"sil_pre_{idx:02d}.wav"
            make_silence(lead_ms, sil)
            concat_files.append(sil)
            cursor_ms += lead_ms

        seg_mp3 = tmp_dir / f"seg_{idx:02d}.mp3"
        seg_wav = tmp_dir / f"seg_{idx:02d}.wav"
        words = await synth_segment(seg["text"], voice=voice, rate=rate, out_mp3=seg_mp3)

        # Normalize to 48kHz mono PCM WAV for sample-accurate concatenation
        subprocess.check_call(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(seg_mp3),
                "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le",
                str(seg_wav),
            ]
        )
        seg_dur_ms = probe_duration_ms(seg_wav)
        concat_files.append(seg_wav)

        beat_start_ms = cursor_ms
        for w_i, w in enumerate(words):
            captions.append({
                "text": (" " if (captions or w_i > 0) else "") + w["text"],
                "startMs": beat_start_ms + w["startMs"],
                "endMs": beat_start_ms + w["endMs"],
                "timestampMs": beat_start_ms + w["startMs"],
                "confidence": 1.0,
                "beatId": seg["id"],
            })

        cursor_ms += seg_dur_ms
        beat_timings.append({
            "id": seg["id"],
            "chapter": seg.get("chapter", ""),
            "headline": seg.get("headline", ""),
            "startMs": beat_start_ms,
            "endMs": cursor_ms,
            "durationMs": seg_dur_ms,
        })

        pause_ms = int(seg.get("pauseAfterMs", 450))
        if pause_ms > 0:
            sil = tmp_dir / f"sil_post_{idx:02d}.wav"
            make_silence(pause_ms, sil)
            concat_files.append(sil)
            cursor_ms += pause_ms

    list_txt = tmp_dir / "concat.txt"
    with open(list_txt, "w", encoding="utf-8") as f:
        for p in concat_files:
            escaped = str(p.resolve()).replace("\\", "/").replace("'", "'\\''")
            f.write(f"file '{escaped}'\n")

    final_wav = out_dir / f"{prefix}_voiceover.wav"
    subprocess.check_call(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "concat", "-safe", "0", "-i", str(list_txt),
            "-af", "highpass=f=75,acompressor=threshold=-18dB:ratio=2.5:attack=8:release=120,loudnorm=I=-16:TP=-1.5:LRA=8",
            "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le",
            str(final_wav),
        ]
    )

    total_ms = probe_duration_ms(final_wav)
    (out_dir / f"{prefix}_captions.json").write_text(
        json.dumps(captions, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (out_dir / f"{prefix}_timings.json").write_text(
        json.dumps({"voice": voice, "totalDurationMs": total_ms, "beats": beat_timings}, indent=2),
        encoding="utf-8",
    )

    # Clean temp folder
    for p in tmp_dir.glob("*"):
        p.unlink(missing_ok=True)
    tmp_dir.rmdir()

    print(f"Generated {prefix} voiceover: {final_wav.name} ({total_ms/1000:.2f}s, {len(captions)} words)")


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--script", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--voice", default="en-US-AndrewNeural")
    parser.add_argument("--rate", default="+4%")
    parser.add_argument("--reel-rate", default="+10%")
    args = parser.parse_args()

    # Refresh PATH so winget ffmpeg/ffprobe is found
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    data = json.loads(Path(args.script).read_text(encoding="utf-8"))

    if "youtube" in data:
        await build_track(data["youtube"], args.voice, args.rate, out_dir, "youtube")
    if "reel" in data:
        await build_track(data["reel"], args.voice, args.reel_rate, out_dir, "reel")


if __name__ == "__main__":
    asyncio.run(main())
