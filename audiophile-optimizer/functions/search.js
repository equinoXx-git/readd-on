/**
 * Cloudflare Pages Function: GET /search
 * Queries YouTube Music (InnerTube WEB_REMIX) and returns ReChord AddonSearchResponse JSON.
 */

const INNERTUBE_SEARCH_URL = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
const SONGS_FILTER_PARAM = "EgWKAQIIAWoMEAMQBBAJEAoQBRAV";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}

function parseDurationSeconds(text) {
  if (!text || typeof text !== "string") return null;
  const parts = text.trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function extractText(runs) {
  if (!Array.isArray(runs)) return "";
  return runs.map((r) => r?.text || "").join("").trim();
}

function extractTracks(payload) {
  const tracks = [];
  const tabs = payload?.contents?.tabbedSearchResultsRenderer?.tabs || [];
  for (const tab of tabs) {
    const sections = tab?.tabRenderer?.content?.sectionListRenderer?.contents || [];
    for (const section of sections) {
      const items = section?.musicShelfRenderer?.contents || [];
      for (const item of items) {
        const renderer = item?.musicResponsiveListItemRenderer;
        if (!renderer) continue;

        const videoId =
          renderer?.playlistItemData?.videoId ||
          renderer?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
            ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
          "";
        if (!videoId) continue;

        const cols = renderer.flexColumns || [];
        const title = extractText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs);
        if (!title) continue;

        const metaRuns = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
        const metaParts = metaRuns
          .map((r) => r?.text?.trim())
          .filter((t) => t && t !== "•" && t !== "·");

        const artist = metaParts[0] || "";
        let album = "";
        let duration = null;

        for (let i = 1; i < metaParts.length; i++) {
          const parsedDur = parseDurationSeconds(metaParts[i]);
          if (parsedDur !== null) {
            duration = parsedDur;
          } else if (!album) {
            album = metaParts[i];
          }
        }

        const thumbs = renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        const artworkURL = thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url || null : null;

        tracks.push({
          id: videoId,
          title,
          artist,
          album,
          ...(duration !== null ? { duration } : {}),
          ...(artworkURL ? { artworkURL } : {}),
          format: "opus",
          audioQuality: "HIGH",
          audioMode: "STEREO",
        });
      }
    }
  }
  return tracks;
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const title = (url.searchParams.get("title") || "").trim();
  const artist = (url.searchParams.get("artist") || "").trim();

  const query = q || [title, artist].filter(Boolean).join(" ").trim();
  if (!query) {
    return jsonResponse({ tracks: [] });
  }

  try {
    const res = await fetch(INNERTUBE_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Origin": "https://music.youtube.com",
        "Referer": "https://music.youtube.com/",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB_REMIX",
            clientVersion: "1.20250101.01.00",
            hl: "en",
            gl: "US",
          },
        },
        query,
        params: SONGS_FILTER_PARAM,
      }),
    });

    if (!res.ok) {
      return jsonResponse({ tracks: [] }, 502);
    }

    const data = await res.json();
    return jsonResponse({ tracks: extractTracks(data) });
  } catch {
    return jsonResponse({ tracks: [] }, 502);
  }
}
