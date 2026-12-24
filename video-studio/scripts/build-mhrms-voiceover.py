#!/usr/bin/env python3
"""
MasterHRMS Standard v1.0 Scene-Locked 48kHz Voiceover & Sentence-Unit Caption Builder.
Supports multiple episodes via --script and --episode (e.g. mhrms-v1, mhrms-emp).
"""
import argparse
import asyncio
import json
import re
import subprocess
from pathlib import Path
import edge_tts


async def synth_segment(text: str, voice: str, rate: str, out_mp3: Path):
    candidates = [voice, "en-US-AndrewNeural", "en-GB-RyanNeural", "en-US-AriaNeural"]
    last_err = None
    for v in dict.fromkeys(candidates):
        for _ in range(2):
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
                await asyncio.sleep(0.4)
    raise RuntimeError(f"TTS failed: {last_err}")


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
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error",
        "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono",
        "-t", f"{dur_s:.3f}",
        "-c:a", "pcm_s16le", str(out_wav),
    ])


def build_sentence_captions(full_text: str, words: list, lead_ms: int, seg_dur_ms: int, max_chars: int = 86):
    raw_sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", full_text.strip()) if s.strip()]
    units = []
    for sent in raw_sentences:
        if len(sent) <= max_chars:
            units.append(sent)
        else:
            parts = [p.strip() for p in re.split(r"(?<=,)\s+", sent) if p.strip()]
            buf = ""
            for p in parts:
                if not buf:
                    buf = p
                elif len(buf) + 1 + len(p) <= max_chars:
                    buf = f"{buf} {p}"
                else:
                    units.append(buf)
                    buf = p
            if buf:
                units.append(buf)

    word_cursor = 0
    total_words = len(words)
    captions = []
    for u_idx, unit in enumerate(units):
        token_count = max(1, len(re.findall(r"[A-Za-z0-9]+", unit)))
        start_w = min(word_cursor, max(0, total_words - 1))
        end_w = min(total_words - 1, word_cursor + token_count - 1)
        if u_idx == len(units) - 1:
            end_w = max(start_w, total_words - 1)

        if total_words > 0:
            s_ms = lead_ms + words[start_w]["startMs"]
            e_ms = lead_ms + words[end_w]["endMs"] + 180
        else:
            s_ms = lead_ms
            e_ms = lead_ms + seg_dur_ms

        captions.append({
            "text": unit,
            "startMs": s_ms,
            "endMs": min(lead_ms + seg_dur_ms + 220, e_ms),
        })
        word_cursor = end_w + 1

    for i in range(len(captions) - 1):
        if captions[i]["endMs"] > captions[i + 1]["startMs"]:
            captions[i]["endMs"] = captions[i + 1]["startMs"] - 30

    return captions


async def build_variant(scenes: list, voice: str, rate: str, public_dir: Path, archive_vo_dir: Path, episode_folder: str, module_slug: str, prefix: str, max_chars: int):
    tmp_dir = public_dir / f"_tmp_{prefix}"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    scene_manifests = []
    all_scene_wavs = []

    for idx, sc in enumerate(scenes):
        lead_ms = int(sc.get("leadPauseMs", 300))
        post_ms = int(sc.get("pauseAfterMs", 600))

        sil_pre = tmp_dir / f"pre_{idx:02d}.wav"
        sil_post = tmp_dir / f"post_{idx:02d}.wav"
        raw_mp3 = tmp_dir / f"raw_{idx:02d}.mp3"
        speech_wav = tmp_dir / f"speech_{idx:02d}.wav"

        make_silence(lead_ms, sil_pre)
        make_silence(post_ms, sil_post)
        words = await synth_segment(sc["text"], voice=voice, rate=rate, out_mp3=raw_mp3)

        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error",
            "-i", str(raw_mp3),
            "-af", "highpass=f=75,acompressor=threshold=-19dB:ratio=2.2:attack=10:release=140,loudnorm=I=-16:TP=-1.5:LRA=7",
            "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le",
            str(speech_wav),
        ])
        speech_ms = probe_duration_ms(speech_wav)

        list_file = tmp_dir / f"list_{idx:02d}.txt"
        list_file.write_text(
            "\n".join(f"file '{str(p.resolve()).replace(chr(92), '/')}'" for p in [sil_pre, speech_wav, sil_post]),
            encoding="utf-8",
        )
        scene_wav_name = f"{prefix}_{sc['id']}.wav"
        scene_wav_pub = public_dir / scene_wav_name
        total_scene_s = (lead_ms + speech_ms + post_ms) / 1000.0
        fade_out_st = max(0.05, total_scene_s - 0.04)
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error",
            "-f", "concat", "-safe", "0", "-i", str(list_file),
            "-af", f"afade=t=in:st=0:d=0.025,afade=t=out:st={fade_out_st:.3f}:d=0.030",
            "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le",
            str(scene_wav_pub),
        ])

        actual_scene_ms = probe_duration_ms(scene_wav_pub)
        (archive_vo_dir / scene_wav_name).write_bytes(scene_wav_pub.read_bytes())
        all_scene_wavs.append(scene_wav_pub)

        sentence_caps = build_sentence_captions(sc["text"], words, lead_ms, speech_ms, max_chars=max_chars)
        timed_words = [
            {
                "text": w["text"],
                "startMs": lead_ms + int(w["startMs"]),
                "endMs": lead_ms + max(int(w["endMs"]), int(w["startMs"]) + 80),
            }
            for w in words
        ]

        scene_manifests.append({
            **sc,
            "voiceoverFile": f"{episode_folder}/voiceover/{scene_wav_name}",
            "speechDurationMs": speech_ms,
            "totalSceneDurationMs": actual_scene_ms,
            "recommendedFrames30": max(60, round((actual_scene_ms / 1000.0) * 30)),
            "words": timed_words,
            "captions": sentence_caps,
        })
        print(f"[{prefix}] {sc['id']}: speech={speech_ms/1000:.2f}s total={actual_scene_ms/1000:.2f}s ({round((actual_scene_ms/1000.0)*30)}f @ 30fps)")

    master_list = tmp_dir / "master_list.txt"
    master_list.write_text(
        "\n".join(f"file '{str(p.resolve()).replace(chr(92), '/')}'" for p in all_scene_wavs),
        encoding="utf-8",
    )
    master_wav = archive_vo_dir / f"MHRMS_{prefix.upper()}_{module_slug}_VO_MASTER_48KHZ.wav"
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error",
        "-f", "concat", "-safe", "0", "-i", str(master_list),
        "-c:a", "copy", str(master_wav),
    ])

    for p in tmp_dir.glob("*"):
        p.unlink(missing_ok=True)
    tmp_dir.rmdir()
    return scene_manifests


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--script", default="video-studio/scripts/mhrms-onboarding-script.json")
    parser.add_argument("--episode", default="mhrms-v1")
    parser.add_argument("--voice", default="en-US-AndrewNeural")
    parser.add_argument("--tut-rate", default="+6%")
    parser.add_argument("--reel-rate", default="+10%")
    args = parser.parse_args()

    repo = Path.cwd()
    spec = json.loads((repo / args.script).read_text(encoding="utf-8"))
    module_slug = spec.get("moduleSlug", "TENANT-ONBOARDING")

    pub_vo = repo / "video-studio" / "remotion-studio" / "public" / args.episode / "voiceover"
    arch_vo = repo / "MASTERHRMS_VIDEO_PROJECT" / "02_VOICEOVER" / module_slug
    pub_vo.mkdir(parents=True, exist_ok=True)
    arch_vo.mkdir(parents=True, exist_ok=True)

    tut_manifest = await build_variant(spec["tutorial"], args.voice, args.tut_rate, pub_vo, arch_vo, args.episode, module_slug, "tutorial", max_chars=88)
    reel_manifest = await build_variant(spec["reel"], args.voice, args.reel_rate, pub_vo, arch_vo, args.episode, module_slug, "reel", max_chars=54)

    out_manifest = {
        "projectCode": spec["projectCode"],
        "moduleSlug": module_slug,
        "moduleLabel": spec.get("moduleLabel", "Tenant Onboarding"),
        "date": spec["date"],
        "voice": args.voice,
        "fps": 30,
        "workflowSteps": spec.get("workflowSteps"),
        "recapItems": spec.get("recapItems"),
        "thumbnail": spec.get("thumbnail"),
        "tutorial": tut_manifest,
        "reel": reel_manifest,
    }
    manifest_pub = repo / "video-studio" / "remotion-studio" / "public" / args.episode / "voiceover_manifest.json"
    manifest_pub.write_text(json.dumps(out_manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    (arch_vo / "voiceover_manifest.json").write_text(json.dumps(out_manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [f"# Approved Narration Transcript — {module_slug}\n", "## 16:9 Master Tutorial\n"]
    t_cur = 0.0
    for s in tut_manifest:
        t_end = t_cur + s["totalSceneDurationMs"] / 1000.0
        lines.append(f"- **[{t_cur:05.1f}s – {t_end:05.1f}s] {s['chapter']}:** {s['text']}")
        t_cur = t_end
    lines.append("\n## 9:16 Social Feature Reel\n")
    t_cur = 0.0
    for s in reel_manifest:
        t_end = t_cur + s["totalSceneDurationMs"] / 1000.0
        lines.append(f"- **[{t_cur:05.1f}s – {t_end:05.1f}s] {s['headline']}:** {s['text']}")
        t_cur = t_end
    transcript_md = "\n".join(lines) + "\n"
    (repo / "MASTERHRMS_VIDEO_PROJECT" / "10_ARCHIVE_AND_HANDOFF" / f"transcript_{module_slug}_{spec['date']}.md").write_text(transcript_md, encoding="utf-8")
    print(f"VOICEOVER_MANIFEST_READY ({module_slug})")


if __name__ == "__main__":
    asyncio.run(main())
