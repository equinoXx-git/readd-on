/**
 * Cloudflare Pages Function: GET /stream/:id
 * Resolves the highest genuine lossy audio stream from YouTube Music
 * and returns ReChord AddonStream JSON with verified codec, bitrate, and sample rate.
 */

const INNERTUBE_PLAYER_URL = "https://music.youtube.com/youtubei/v1/player?prettyPrint=false";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function parseMime(mimeType = "") {
  const lower = mimeType.toLowerCase();
  let container = null;
  if (lower.includes("webm")) container = "webm";
  else if (lower.includes("mp4") || lower.includes("m4a")) container = "m4a";

  let codec = null;
  if (lower.includes("opus")) codec = "opus";
  else if (lower.includes("mp4a") || lower.includes("aac")) codec = "aac";

  return { codec, container };
}

function selectBestAudioFormat(formats, qualityPref) {
  const audioFormats = (formats || []).filter(
    (f) => typeof f?.url === "string" && f.url.length > 0 && String(f?.mimeType || "").startsWith("audio/")
  );
  if (audioFormats.length === 0) return null;

  const byBitrateDesc = (a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0);

  if (qualityPref === "opus_160") {
    const opus = audioFormats.filter((f) => String(f.mimeType).toLowerCase().includes("opus")).sort(byBitrateDesc);
    if (opus.length > 0) return opus[0];
  }

  if (qualityPref === "aac_256") {
    const aac = audioFormats.filter((f) => String(f.mimeType).toLowerCase().includes("mp4a")).sort(byBitrateDesc);
    if (aac.length > 0) return aac[0];
  }

  // Default ("best_lossy"): highest bitrate overall; prefer Opus on near-ties (within 10%).
  const sorted = [...audioFormats].sort(byBitrateDesc);
  const top = sorted[0];
  const topBitrate = Number(top.bitrate) || 0;
  const bestOpus = sorted.find((f) => String(f.mimeType).toLowerCase().includes("opus"));
  if (bestOpus && (Number(bestOpus.bitrate) || 0) >= topBitrate * 0.9) {
    return bestOpus;
  }
  return top;
}

export async function onRequestGet({ request, params }) {
  const videoId = (params?.id || "").trim();
  if (!videoId) {
    return jsonResponse({ error: "Missing track id" }, 400);
  }

  const url = new URL(request.url);
  const qualityPref = (url.searchParams.get("quality") || "best_lossy").trim().toLowerCase();

  try {
    const res = await fetch(INNERTUBE_PLAYER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.apps.youtube.vr.oculus/1.56.21 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
        "Origin": "https://music.youtube.com",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "ANDROID_VR",
            clientVersion: "1.56.21",
            androidSdkVersion: 32,
            hl: "en",
            gl: "US",
          },
        },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });

    if (!res.ok) {
      return jsonResponse({ error: `Upstream player returned HTTP ${res.status}` });
    }

    const data = await res.json();
    const status = data?.playabilityStatus?.status;
    if (status && status !== "OK") {
      return jsonResponse({ error: data?.playabilityStatus?.reason || `Unplayable (${status})` });
    }

    const chosen = selectBestAudioFormat(data?.streamingData?.adaptiveFormats, qualityPref);
    if (!chosen) {
      return jsonResponse({ error: "No direct audio stream available for this track" });
    }

    const { codec, container } = parseMime(chosen.mimeType);
    const bitrate = Number(chosen.bitrate);
    const sampleRate = Number(chosen.audioSampleRate);
    const kbps = Number.isFinite(bitrate) && bitrate > 0 ? Math.round(bitrate / 1000) : null;
    const khz = Number.isFinite(sampleRate) && sampleRate > 0 ? +(sampleRate / 1000).toFixed(1) : null;

    const labelParts = [
      codec ? codec.toUpperCase() : "Audio",
      kbps ? `${kbps} kbps` : null,
      khz ? `${khz} kHz` : null,
    ].filter(Boolean);

    return jsonResponse({
      url: chosen.url,
      ...(codec ? { format: codec, codec } : {}),
      ...(container ? { container } : {}),
      quality: `${labelParts.join(" · ")} (Lossy)`,
      audioQuality: "HIGH",
      manifest: "none",
      encrypted: false,
      ...(Number.isFinite(bitrate) && bitrate > 0 ? { bitrate } : {}),
      ...(Number.isFinite(sampleRate) && sampleRate > 0 ? { sampleRate } : {}),
      audioMode: "STEREO",
    });
  } catch (err) {
    return jsonResponse({ error: err?.message || "Failed to resolve stream" });
  }
}
