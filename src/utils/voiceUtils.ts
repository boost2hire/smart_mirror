// src/utils/voiceUtils.ts
export interface SongInfo {
  title: string;
  thumbnail: string;
  videoId: string;
}

const SONG_API_URL = "http://127.0.0.1:8000/api/search_song";

export const fetchSongInfo = async (query: string): Promise<SongInfo | null> => {
  try {
    const res = await fetch(`${SONG_API_URL}?query=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (data?.videoId) return data;
    return null;
  } catch (e) {
    console.error("🎵 Song fetch error:", e);
    return null;
  }
};

export const speak = (text: string) => {
  if (!text) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-IN";
  utterance.rate = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
};
