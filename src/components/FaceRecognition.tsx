/* eslint-disable @typescript-eslint/no-explicit-any */
export {};

/*************************************
 * FaceRecognition.tsx (Vite / TSX)
 * Always-listening with wake word "Diva"
 * - Stable SpeechRecognition loop (no InvalidStateError)
 * - Wake window ~7s after hearing wake word
 * - Commands: camera on/off, enable/exit full camera, take photo, music controls
 * - YouTube queue + next/prev; no double-play
 * - TTS safe (cancels previous, logs) and recognition resumes after TTS
 * - Console logs for listening status + photo success
 *************************************/

// ---- One-time safe YT helpers on window ----
if (!(window as any)._ytReadyCallback) {
  (window as any)._ytReadyCallback = null as null | (() => void);
}

;(window as any).getYT = () => (window as any).YT;
;(window as any).setYTReadyCallback = (callback: () => void) => {
  (window as any)._ytReadyCallback = callback;
  (window as any).onYouTubeIframeAPIReady = () => {
    if ((window as any)._ytReadyCallback) (window as any)._ytReadyCallback();
  };
};


import {outfitRecognition}  from "../components/outfitRecognition";

import React, {
  useRef,
  useState,
  useEffect,
  useCallback,
  forwardRef,
} from "react";
import Webcam from "react-webcam";
import ColorThief from "color-thief-browser";
import {
  Eye,
  EyeOff,
  Camera as CameraIcon,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  SkipForward,
  SkipBack,
} from "lucide-react";

// Local shims
const getYT = (): any => (globalThis as any).YT;
const setYTReadyCallback = (fn: () => void) => {
  (globalThis as any).onYouTubeIframeAPIReady = fn;
};

// --- Component ---
const FaceRecognition = forwardRef((_props, _ref) => {
  // Refs
  const webcamRef = useRef<Webcam | null>(null);
  const outfitData = outfitRecognition(() => webcamRef.current?.getScreenshot() || null);

  const playerRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const colorThief = useRef(new ColorThief());

  // UI state
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentSong, setCurrentSong] = useState<string | null>(null);
  const [musicThumbnail, setMusicThumbnail] = useState<string | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [bgGradient, setBgGradient] = useState(
    "linear-gradient(180deg, rgba(6,10,14,0.9), rgba(6,10,14,0.6))"
  );
  const [volume, setVolume] = useState<number>(80);

  // Playback / queue
  const queueRef = useRef<string[]>([]);
  const currentIndexRef = useRef<number>(-1);

  // Recognition control flags
  const isRecognitionActiveRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const commandLockRef = useRef(false);
  const ytReadyRef = useRef(false);
  const loadingVideoRef = useRef(false); // prevent duplicate loadVideoById bursts

  // 🔒 Prevent auto-resume after "stop music"
  const stopLockRef = useRef(false);

  /* ------------------ TTS ------------------ */
 const speak = useCallback(
  (text: any, onEnd?: () => void) => {
    // ✅ Force to string so no more [object Object]
    if (typeof text !== "string") {
      try {
        text = JSON.stringify(text);
      } catch {
        text = String(text);
      }
    }

    text = String(text || "").trim();
    if (!text.length) {
      onEnd?.();
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch {}

    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-IN";
    u.rate = 1;
    isSpeakingRef.current = true;

    try {
      playerRef.current?.pauseVideo?.();
    } catch {}

    if (!musicPlaying) {
      try {
        recognitionRef.current?.stop?.();
        isRecognitionActiveRef.current = false;
      } catch {}
    }

    u.onstart = () => console.log("🔈 TTS:", text);

    u.onend = () => {
      isSpeakingRef.current = false;
      console.log("🗣️ TTS finished. Resuming recognition...");
      try {
        if (!isRecognitionActiveRef.current) {
          recognitionRef.current?.start?.();
          isRecognitionActiveRef.current = true;
        }
      } catch (err) {
        console.warn("⚠️ Recognition restart after TTS failed:", err);
      }

      if (!stopLockRef.current && musicPlaying) {
        try {
          playerRef.current?.playVideo?.();
        } catch {}
      }
      onEnd?.();
    };

    u.onerror = (err) => {
      console.warn("TTS error:", err);
      isSpeakingRef.current = false;
      if (!isRecognitionActiveRef.current) {
        try {
          recognitionRef.current?.start?.();
          isRecognitionActiveRef.current = true;
        } catch {}
      }
      onEnd?.();
    };

    try {
      window.speechSynthesis.speak(u);
    } catch (err) {
      console.warn("TTS speak error", err);
      isSpeakingRef.current = false;
      onEnd?.();
    }
  },
  [musicPlaying]
);


  /* -------------- YouTube Iframe API -------------- */
  const waitForYT = useCallback((): Promise<void> => {
    return new Promise<void>((resolve) => {
      const YT = getYT();
      if (YT && YT.Player) {
        ytReadyRef.current = true;
        return resolve();
      }

      setYTReadyCallback(() => {
        ytReadyRef.current = true;
        resolve();
      });

      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(s);
      }

      const interval = window.setInterval(() => {
        const YTCheck = getYT();
        if (YTCheck && YTCheck.Player) {
          window.clearInterval(interval);
          ytReadyRef.current = true;
          resolve();
        }
      }, 300);
    });
  }, []);

  /* ---------------- Background from image ---------------- */
  const setBgFromImage = useCallback((imgUrl: string) => {
    if (!imgUrl) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imgUrl;
    img.onload = () => {
      try {
        const rgb = colorThief.current.getColor(img);
        const [r, g, b] = rgb;
        const colorA = `rgba(${r}, ${g}, ${b}, 0.45)`;
        const colorB = `rgba(${Math.max(0, r - 40)}, ${Math.max(0, g - 40)}, ${Math.max(0, b - 40)}, 0.6)`;
        setBgGradient(`linear-gradient(180deg, ${colorA}, ${colorB})`);
      } catch (e) {
        console.warn("ColorThief failed, fallback gradient", e);
        setBgGradient("linear-gradient(180deg, rgba(6,10,14,0.9), rgba(6,10,14,0.6))");
      }
    };
  }, []);

  /* ---------------- Camera ---------------- */
  const takePhoto = useCallback(() => {
    const data = webcamRef.current?.getScreenshot();
    if (!data) {
      console.warn("📸 No image data captured.");
      speak("No image captured.");
      return;
    }
    fetch("http://127.0.0.1:5002/camera/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: data }),
    })
      .then(() => {
        console.log("📸 Photo taken successfully.");
        speak("Photo captured successfully.");
      })
      .catch(() => {
        console.error("❌ Failed to capture photo.");
        speak("Failed to capture photo.");
      });
  }, [speak]);

  /* ---------------- YT volume ---------------- */
  const setPlayerVolume = useCallback((v: number) => {
    const vol = Math.max(0, Math.min(100, Math.round(v)));
    try {
      playerRef.current?.setVolume?.(vol);
    } catch {}
    setVolume(vol);
  }, []);

  /* ---------------- Play specific video ---------------- */
  const playVideoById = useCallback(
    (videoId: string, index = -1) => {
      if (!videoId) return;
      if (loadingVideoRef.current) return; // guard against rapid double-calls
      loadingVideoRef.current = true;

      (async () => {
        await waitForYT();
        if (!ytContainerRef.current) {
          const div = document.createElement("div");
          div.id = "yt-player-instance";
          div.style.display = "none";
          document.body.appendChild(div);
          ytContainerRef.current = div;
        }

        if (!playerRef.current) {
          playerRef.current = new (window as any).YT.Player(ytContainerRef.current, {
            videoId,
            playerVars: { autoplay: 1 },
            events: {
              onReady: (e: any) => {
                try {
                  e.target.setVolume(volume);
                  e.target.playVideo();
                } catch {}
              },
              onStateChange: (ev: any) => {
                try {
                  // 1 = playing, 2 = paused, 0 = ended
                  if (ev.data === 1) {
                    // ✅ reset stop-lock when playback starts
                    stopLockRef.current = false;

                    setMusicPlaying(true);
                    // ✅ Keep recognition active during playback
                    try {
                      if (!isRecognitionActiveRef.current && !isSpeakingRef.current) {
                        recognitionRef.current?.start?.();
                        isRecognitionActiveRef.current = true;
                        console.log("🎙️ Recognition resumed while music playing...");
                      }
                    } catch (err) {
                      console.warn("🎧 Resume recognition failed:", err);
                    }

                    // update title/thumb from player
                    const data = playerRef.current?.getVideoData?.() || {};
                    const vid = (data as any)?.video_id || (data as any)?.videoId;
                    const title = (data as any)?.title || currentSong || "";
                    if (title) setCurrentSong(title);
                    if (vid) {
                      const thumb = `https://img.youtube.com/vi/${vid}/hqdefault.jpg`;
                      setMusicThumbnail(thumb);
                      setBgFromImage(thumb);
                    }
                  }
                  if (ev.data === 2) setMusicPlaying(false);

                  if (ev.data === 0) {
                    const idx = currentIndexRef.current;
                    if (queueRef.current.length > idx + 1) {
                      currentIndexRef.current = idx + 1;
                      const nextId = queueRef.current[currentIndexRef.current];
                      const thumb = `https://img.youtube.com/vi/${nextId}/hqdefault.jpg`;
                      setMusicThumbnail(thumb);
                      setBgFromImage(thumb);
                      setCurrentSong("Playing next track...");
                      playVideoById(nextId, currentIndexRef.current);
                    } else {
                      setMusicPlaying(false);
                      setCurrentSong(null);
                      setMusicThumbnail(null);
                    }
                  }
                } catch (err) {
                  console.warn("YT onStateChange error", err);
                }
              },
            },
          });
        } else {
          try {
            // Just load the video; do not call playVideo twice
            playerRef.current.loadVideoById(videoId);
          } catch (err) {
            console.warn("player load/play error", err);
          }
        }
      })()
        .finally(() => {
          loadingVideoRef.current = false;
        });

      if (index >= 0) currentIndexRef.current = index;
    },
    [waitForYT, volume, setBgFromImage, currentSong]
  );

  /* ---------------- Search + play (YouTube Data API v3) ---------------- */
  const playMusic = useCallback(
    async (query: string) => {
      if (!query) return;
      const apiKey = import.meta.env.VITE_YOUTUBE_API_KEY;
      if (!apiKey) return speak("YouTube API key missing.");

      // verbal confirmation
      speak(`Playing ${query}`);

      try {
        const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=medium&videoCategoryId=10&maxResults=5&q=${encodeURIComponent(
          query + " song"
        )}&key=${apiKey}`;

        const res = await fetch(url);
        if (!res.ok) {
          const txt = await res.text();
          console.error("YouTube API fetch failed:", res.status, txt);
          speak("YouTube API fetch failed. Check API key and restrictions.");
          return;
        }

        const data = await res.json();
        if ((data as any)?.error) {
          console.error("YouTube API error:", (data as any).error);
          speak("YouTube API returned an error. Check API key.");
          return;
        }

        const items: any[] = (data as any)?.items || [];
        if (!items.length) {
          speak("No results found.");
          return;
        }

        queueRef.current = items.map((i: any) => i.id?.videoId).filter(Boolean);
        if (!queueRef.current.length) {
          speak("No playable videos found.");
          return;
        }

        currentIndexRef.current = 0;
        const firstId = queueRef.current[0];
        const thumb =
          items[0].snippet.thumbnails?.high?.url ||
          `https://img.youtube.com/vi/${firstId}/hqdefault.jpg`;

        setCurrentSong(items[0].snippet.title);
        setMusicThumbnail(thumb);
        setBgFromImage(thumb);
        setMusicPlaying(true);
        playVideoById(firstId, 0);
      } catch (err) {
        console.error(err);
        speak("Sorry, I couldn't play that.");
      }
    },
    [playVideoById, speak, setBgFromImage]
  );

  /* ---------------- Track navigation ---------------- */
  const nextTrack = useCallback(() => {
    const idx = currentIndexRef.current;
    if (queueRef.current.length > idx + 1) {
      currentIndexRef.current++;
      const id = queueRef.current[currentIndexRef.current];
      const thumb = `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
      setMusicThumbnail(thumb);
      playVideoById(id, currentIndexRef.current);
      setBgFromImage(thumb);
      speak("Next track.");
    } else speak("No next track.");
  }, [playVideoById, speak, setBgFromImage]);

  const prevTrack = useCallback(() => {
    const idx = currentIndexRef.current;
    if (idx > 0) {
      currentIndexRef.current--;
      const id = queueRef.current[currentIndexRef.current];
      const thumb = `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
      setMusicThumbnail(thumb);
      playVideoById(id, currentIndexRef.current);
      setBgFromImage(thumb);
      speak("Previous track.");
    } else speak("No previous track.");
  }, [playVideoById, speak, setBgFromImage]);

  /* ---------------- Transport ---------------- */
  const pauseMusic = useCallback(() => {
    playerRef.current?.pauseVideo?.();
    setMusicPlaying(false);
    speak("Music paused.");
  }, [speak]);

  const resumeMusic = useCallback(() => {
    stopLockRef.current = false; // allow resume
    playerRef.current?.playVideo?.();
    setMusicPlaying(true);
    speak("Resuming music.");
  }, [speak]);

  const stopMusic = useCallback(() => {
    stopLockRef.current = true; // 🔒 block any auto-resume after TTS/onStateChange
    playerRef.current?.stopVideo?.();
    setMusicPlaying(false);
    setCurrentSong(null);
    setMusicThumbnail(null);
    queueRef.current = [];
    currentIndexRef.current = -1;
    speak("Music stopped.");
  }, [speak]);

  /* ---------------- GPT action passthrough ---------------- */
  const sendToGPT = useCallback(
    async (text: string) => {
      try {
        const res = await fetch("/api/gpt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: text }),
        });
        const data = await res.json();
        const reply = (data as any)?.response || "Okay.";
        speak(reply);
        if ((data as any)?.action === "play_music" && (data as any)?.suggestion) {
          playMusic((data as any).suggestion);
        }
      } catch (err) {
        console.warn(err);
        speak("Couldn't reach AI backend.");
      }
    },
    [speak, playMusic]
  );

  // Helper to make outfit text more descriptive
           // 🧠 Smart Outfit Refinement (color + suggestions + style)
const refineOutfitDescription = (outfit: any): string => {
  if (!outfit) return "";
  if (typeof outfit !== "string") outfit = String(outfit || "");
  const text = outfit.toLowerCase();

  let baseDesc = "";
  let color = "";
  let matchColor = "";
  let shoe = "";
  let accessories = "";

  const colors = ["red", "blue", "black", "white", "green", "yellow", "brown", "gray", "beige", "pink", "purple", "orange"];
  const foundColor = colors.find((c) => text.includes(c));
  if (foundColor) color = foundColor;

  if (text.includes("shirt")) {
    baseDesc = `a ${color ? color + " " : ""}shirt`;
    matchColor = color === "red" ? "black or beige pants" :
                 color === "blue" ? "white or gray chinos" :
                 color === "black" ? "light jeans or khaki trousers" :
                 color === "white" ? "navy or olive pants" :
                 color === "green" ? "cream or black pants" :
                 color === "yellow" ? "navy or dark denim" :
                 color === "pink" ? "gray or white trousers" : "neutral pants";
    shoe = "brown or white sneakers";
    accessories = "a matching watch or light bracelet";
  } else if (text.includes("kurta") || text.includes("ethnic") || text.includes("traditional")) {
    baseDesc = `a ${color ? color + " " : ""}traditional kurta`;
    matchColor = "white or cream churidar";
    shoe = "ethnic juttis or sandals";
    accessories = "a classy watch or bracelet";
  } else if (text.includes("tshirt") || text.includes("t-shirt")) {
    baseDesc = `a ${color ? color + " " : ""}t-shirt`;
    matchColor = "jeans or cargo pants";
    shoe = "casual sneakers or loafers";
    accessories = "a simple bracelet or sporty watch";
  } else if (text.includes("suit") || text.includes("formal")) {
    baseDesc = `a ${color ? color + " " : ""}formal suit`;
    matchColor = "black or navy trousers";
    shoe = "polished black shoes";
    accessories = "a tie and wristwatch";
  } else if (text.includes("dress") || text.includes("gown")) {
    baseDesc = `a ${color ? color + " " : ""}dress`;
    matchColor = "neutral heels or flats";
    shoe = "matching shoes";
    accessories = "a delicate necklace or earrings";
  } else {
    baseDesc = `an outfit`;
    matchColor = "neutral matching pieces";
    shoe = "comfortable shoes";
    accessories = "a small accessory";
  }

  return `You're wearing ${baseDesc}. Try pairing it with ${matchColor} and ${shoe}. ${accessories} would complete the look.`;
};

  /* ---------------- Speech Recognition (always-on + wake word) ---------------- */
  useEffect(() => {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) {
      console.warn("SpeechRecognition not supported");
      return;
    }

    let rec: any;
    let wakeActive = false;
    let wakeTimeout: number | undefined;
    let restartTimer: number | undefined;

    const clearWake = () => {
      wakeActive = false;
      if (wakeTimeout) window.clearTimeout(wakeTimeout);
    };

    const activateWake = () => {
      wakeActive = true;
      if (wakeTimeout) window.clearTimeout(wakeTimeout);

      console.log("👂 Wake mode activated — playing listening tone...");

      // 🎵 Play your custom tone from /public/sounds/beep.mp3
      try {
        const audio = new Audio("/sounds/beep.mp3");
        audio.volume = 0.6; // adjust 0.3–0.8 for your preferred loudness
        audio.play().catch((err) => console.warn("Audio autoplay blocked:", err));
      } catch (err) {
        console.warn("⚠️ Tone playback failed:", err);
      }

      // Keep wake mode active for 12s
      wakeTimeout = window.setTimeout(() => {
        wakeActive = false;
        console.log("💤 Wake mode timed out (no command heard).");
      }, 12000);
    };

    const startRec = () => {
      if (!rec) return;
      if (isRecognitionActiveRef.current) return; // already started
      try {
        rec.start();
        isRecognitionActiveRef.current = true;
        console.log("🎙️ Listening...");
      } catch (err) {
        // InvalidStateError when already started; ignore
        console.warn("startRec error (ignored if active):", err as any);
      }
    };

    const stopRec = () => {
      if (!rec) return;
      if (!isRecognitionActiveRef.current) return;
      try {
        rec.stop();
      } catch {}
      isRecognitionActiveRef.current = false;
      console.log("🛑 Listening stopped.");
    };

    // Initialize recognition fresh to avoid handler duplication
    const initRecognition = () => {
      if (rec) {
        try {
          rec.onresult = null;
          rec.onend = null;
          rec.onerror = null;
          rec.onstart = null;
          rec.abort?.();
        } catch {}
      }
      rec = new Recognition();
      rec.lang = "en-IN";
      rec.continuous = true;
      rec.interimResults = false;
      recognitionRef.current = rec;

      rec.onstart = () => {
        isRecognitionActiveRef.current = true;
        console.log("🎙️ Always-listening engine running...");
      };

      rec.onend = () => {
        isRecognitionActiveRef.current = false;
        // restart after a short delay if not speaking
        if (restartTimer) window.clearTimeout(restartTimer);
        restartTimer = window.setTimeout(() => {
          if (!isSpeakingRef.current) startRec();
        }, 800);
      };

      rec.onerror = (e: any) => {
        console.warn("🎧 Speech error:", e?.error);
        isRecognitionActiveRef.current = false;
        if (restartTimer) window.clearTimeout(restartTimer);
        restartTimer = window.setTimeout(() => {
          if (!isSpeakingRef.current) startRec();
        }, 1000);
      };

      // Debounce for repeated partials
      let lastHandledAt = 0;
      const MIN_GAP = 1500; // ms

      rec.onresult = async (ev: any) => {
        const transcript = ev.results[ev.results.length - 1][0].transcript
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9\s]/gi, ""); // remove stray punctuation

        const now = Date.now();
        if (now - lastHandledAt < MIN_GAP) return;
        lastHandledAt = now;

        console.log("🗣️ Heard:", transcript);

        // --- Wake word variants: diva/deva/deeva ---
        const divaMatch = transcript.match(/\b(d|di|de)va\b/);

        if (divaMatch) {
          // Check if user said only the wake word or added a command
          const afterWake = transcript
            .replace(/\b(d|di|de)va\b/, "")
            .replace(/\b(hey|please|okay|ok)\b/g, "")
            .trim();

          // If nothing meaningful after wake word
          if (!afterWake || afterWake === "." || afterWake.length < 2) {
            console.log("👂 Wake word only detected — activating wake mode");
            activateWake();
            return;
          }

          // If something follows Diva (like "play music"), treat as direct command
          console.log("🎤 Direct Diva command:", afterWake);
          const directCommand = afterWake;

          if (commandLockRef.current) return;
          commandLockRef.current = true;

          try {
            // === CAMERA ===
            if (/turn on.*camera/.test(directCommand)) {
              setCameraEnabled(true);
              speak("Turning on the camera.");
            } else if (/turn off.*camera/.test(directCommand)) {
              setCameraEnabled(false);
              speak("Turning off the camera.");
            } else if (
              /enable.*full.*camera|full\s*screen\s*camera|fullscreen\s*camera|maximi(s|z)e.*camera/.test(
                directCommand
              )
            ) {
              setIsFullscreen(true);
              speak("Enabling full camera mode.");
            } else if (
              /exit.*full.*camera|minimi(s|z)e.*camera|normal.*camera/.test(directCommand)
            ) {
              setIsFullscreen(false);
              speak("Exiting full camera mode.");
            } else if (/take.*photo|capture.*photo|click.*photo/.test(directCommand)) {
              speak("Capturing photo.", () => takePhoto());
            }

            // === MUSIC ===
            else if (/^play\s+(.+)/.test(directCommand)) {
              stopLockRef.current = false; // new intent to play
              const song = directCommand.match(/^play\s+(.+)/)?.[1];
              if (song) playMusic(song);
              else speak("Please tell me what to play.");
            } else if (/pause(\s+music)?/.test(directCommand)) {
              pauseMusic();
            } else if (/(resume|continue|play\s+again)(\s+music)?/.test(directCommand)) {
              resumeMusic();
            } else if (/stop(\s+music)?/.test(directCommand)) {
              stopMusic();
            } else if (/next/.test(directCommand)) {
              nextTrack();
            } else if (/(previous|back)/.test(directCommand)) {
              prevTrack();
            } else if (
              /(volume.*up|increase.*volume|turn.*up.*volume|louder|raise.*volume)/.test(
                directCommand
              )
            ) {
              setPlayerVolume(volume + 10);
              speak("Volume increased.");
            } else if (
              /(volume.*down|decrease.*volume|turn.*down.*volume|quieter|lower.*volume)/.test(
                directCommand
              )
            ) {
              setPlayerVolume(volume - 10);
              speak("Volume decreased.");
            } // === OUTFIT ===
           // === OUTFIT ===
 // === OUTFIT SUGGESTIONS ===
else if (
  /(suggest.*outfit|outfit.*suggestion|give.*me.*outfit|recommend.*outfit)/.test(directCommand)
) {
  let attempts = 0;

  const trySuggest = () => {
    if (outfitData.outfit) {
      const refined = String(refineOutfitDescription(outfitData.outfit));
      const colorText = outfitData.colorName
        ? `It looks like you’re wearing something in ${outfitData.colorName}. `
        : "";
      const pairingSuggestions: Record<string, string> = {
        red: "Black or white pants would balance the bold tone nicely.",
        blue: "Light beige or white would look great with that.",
        black: "Try pairing it with denim or light grey for contrast.",
        white: "You could add some color — maybe navy or olive pants.",
        green: "Tan or brown shades would complement that well.",
        yellow: "Go for darker jeans or navy blue to tone it down stylishly.",
        brown: "Khaki or white contrasts beautifully with brown.",
        pink: "Grey or white would make your outfit pop subtly.",
        purple: "Pair with black or denim for a classy vibe.",
        orange: "Try it with beige or off-white for a clean, warm tone.",
        gray: "Almost anything pairs well — maybe navy blue or burgundy.",
        beige: "Try dark brown or black for a sophisticated contrast.",
      };

      const matchSuggestion =
        outfitData.colorName && pairingSuggestions[outfitData.colorName]
          ? pairingSuggestions[outfitData.colorName]
          : "You look great — keep your confidence high!";

      const message = `${colorText}${refined}. ${matchSuggestion}`;
      speak(message);
    } else if (attempts < 3) {
      attempts++;
      console.log(`🕒 Waiting for outfit data... attempt ${attempts}`);
      setTimeout(trySuggest, 1500);
    } else {
      speak("I'm still analyzing your outfit. Please hold still for a moment.");
    }
  };

  trySuggest();
}

// === OUTFIT RATING ===
else if (
  /(rate.*outfit|how.*do.*i.*look|how.*is.*my.*outfit|judge.*my.*outfit|opinion.*on.*outfit|rate.*clothes)/.test(
    directCommand
  )
) {
  let attempts = 0;

  const tryRate = () => {
    if (outfitData.outfit) {
      const refined = String(refineOutfitDescription(outfitData.outfit));
      const colorText = outfitData.colorName
        ? `That ${outfitData.colorName} tone looks ${
            ["red", "black", "blue"].includes(outfitData.colorName)
              ? "striking and confident"
              : "fresh and elegant"
          }. `
        : "";

      const rating = Math.floor(Math.random() * 3) + 8; // 8–10 range
      const tone =
        rating > 9
          ? "absolutely stylish and well-coordinated"
          : rating === 9
          ? "really well put together"
          : "pretty good and fashionable";

      const message = `${colorText}${refined}. Overall, I'd rate your outfit a ${rating} out of 10 — ${tone}!`;
      speak(message);
    } else if (attempts < 3) {
      attempts++;
      console.log(`🕒 Waiting for outfit detection before rating... attempt ${attempts}`);
      setTimeout(tryRate, 1500);
    } else {
      speak("I haven’t fully analyzed your outfit yet, please wait a few seconds.");
    }
  };

  tryRate();
}



            // === FALLBACK ===
            else {
              await sendToGPT(directCommand);
            }
          } catch (err) {
            console.error(err);
            speak("Something went wrong.");
          } finally {
            commandLockRef.current = false;
          }

          return;
        }

        // If not starting with Diva, only process if wake mode is active
        if (!wakeActive) return;

        // Got a command while awake
        clearWake();
        if (commandLockRef.current) return;
        commandLockRef.current = true;
        console.log("🎤 Command (wake mode):", transcript);

        try {
          // CAMERA
          if (/turn on.*camera/.test(transcript)) {
            setCameraEnabled(true);
            speak("Turning on the camera.");
          } else if (/turn off.*camera/.test(transcript)) {
            setCameraEnabled(false);
            speak("Turning off the camera.");
          } else if (
            /enable.*full.*camera|full\s*screen\s*camera|fullscreen\s*camera|maximi(s|z)e.*camera/.test(
              transcript
            )
          ) {
            setIsFullscreen(true);
            speak("Enabling full camera mode.");
          } else if (
            /exit.*full.*camera|minimi(s|z)e.*camera|normal.*camera/.test(transcript)
          ) {
            setIsFullscreen(false);
            speak("Exiting full camera mode.");
          } else if (/take.*photo|capture.*photo|click.*photo/.test(transcript)) {
            speak("Capturing photo.", () => takePhoto());
          }

          // MUSIC
          else if (/^play\s+(.+)/.test(transcript)) {
            stopLockRef.current = false;
            const song = transcript.match(/^play\s+(.+)/)?.[1];
            if (song) playMusic(song);
            else speak("Please tell me what to play.");
          } else if (/pause(\s+music)?/.test(transcript)) {
            pauseMusic();
          } else if (/(resume|continue|play\s+again)(\s+music)?/.test(transcript)) {
            resumeMusic();
          } else if (/stop(\s+music)?/.test(transcript)) {
            stopMusic();
          } else if (/next/.test(transcript)) {
            nextTrack();
          } else if (/(previous|back)/.test(transcript)) {
            prevTrack();
          } else if (
            /(volume.*up|increase.*volume|turn.*up.*volume|louder|raise.*volume)/.test(
              transcript
            )
          ) {
            setPlayerVolume(volume + 10);
            speak("Volume increased.");
          } else if (
            /(volume.*down|decrease.*volume|turn.*down.*volume|quieter|lower.*volume)/.test(
              transcript
            )
          ) {
            setPlayerVolume(volume - 10);
            speak("Volume decreased.");
          }

          // FALLBACK
          else {
            await sendToGPT(transcript);
          }
        } catch (err) {
          console.error(err);
          speak("Something went wrong.");
        } finally {
          commandLockRef.current = false;
        }
      };

      startRec();
    };

    initRecognition();

    return () => {
      try {
        if (restartTimer) window.clearTimeout(restartTimer);
        if (wakeTimeout) window.clearTimeout(wakeTimeout);
        if (rec) {
          rec.onresult = null;
          rec.onend = null;
          rec.onerror = null;
          rec.onstart = null;
          rec.stop?.();
          rec.abort?.();
        }
      } catch {}
    };
  }, [
    takePhoto,
    playMusic,
    pauseMusic,
    resumeMusic,
    stopMusic,
    sendToGPT,
    speak,
    nextTrack,
    prevTrack,
    setPlayerVolume,
    volume,
  ]);

  /* ---------------- Cleanup YT container on unmount ---------------- */
  useEffect(() => {
    return () => {
      try { playerRef.current?.destroy?.(); } catch {}
      try { ytContainerRef.current?.remove?.(); } catch {}
    };
  }, []);

  /* ---------------- UI ---------------- */
  return (
    <>
      {/* small floating FaceRecognition card (bottom-left) */}
      <div
        className={`fixed ${
          isFullscreen ? "top-0 left-0 w-screen h-screen p-6" : "bottom-6 left-6 w-[340px] p-4"
        } rounded-2xl shadow-lg transition-all flex flex-col z-40`}
        style={{ background: bgGradient, backdropFilter: "blur(8px)" }}
      >
        <h3 className="font-semibold mb-2 text-white">Smart Mirror AI</h3>

        <div
          className={`relative ${
            isFullscreen ? "fixed top-0 left-0 h-screen w-screen z-40" : "h-[160px]"
          } rounded-lg overflow-hidden border border-white/10`}
        >
          {cameraEnabled ? (
            <Webcam
              ref={webcamRef}
              audio={false}
              screenshotFormat="image/jpeg"
              className="object-cover w-full h-full"
            />
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-white gap-2">
              <EyeOff size={40} />
              <span className="text-sm">Camera is Off</span>
            </div>
          )}

          {/* 👕 Outfit recognition overlay */}
{outfitData.outfit && (
  <div className="absolute bottom-3 left-3 bg-black/50 backdrop-blur-sm text-white text-xs p-2 rounded-lg border border-white/10 max-w-[80%]">
    <div>👕 Detected: <b>{outfitData.outfit}</b></div>
    <div className="text-white/70">{outfitData.suggestion}</div>
    {outfitData.debugImage && (
      <img
        src={outfitData.debugImage}
        alt="Outfit Debug"
        className="mt-2 rounded-md border border-white/20"
      />
    )}
  </div>
)}


          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2 z-50">
            <button
              onClick={() => setCameraEnabled((p) => !p)}
              className="bg-black/50 hover:bg-black/70 p-2 rounded-lg text-white"
            >
              {cameraEnabled ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            {cameraEnabled && (
              <button
                onClick={takePhoto}
                className="bg-black/50 hover:bg-black/70 p-2 rounded-lg text-white"
              >
                <CameraIcon size={16} />
              </button>
            )}
            <button
              onClick={() => {
                setIsFullscreen((p) => !p);
                console.log(!isFullscreen ? "🖥️ Full camera mode enabled." : "↩️ Exited full camera mode.");
              }}
              className="bg-black/50 hover:bg-black/70 p-2 rounded-lg text-white"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        </div>

        <div className="text-xs text-white/60 mt-4">
          🎙️ Say <b>"Diva"</b> followed by a command
          <br />
          (e.g. “Diva play music”, “Diva take photo”, “Diva enable full camera mode”)
        </div>
      </div>

      {/* Centered music player (floating album art + controls) */}
      {currentSong && musicThumbnail && (
        <div
          className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 
                     flex flex-col items-center justify-center text-white text-center 
                     z-30 transition-opacity duration-500"
          style={{ pointerEvents: "none" }}
        >
          <div className="relative pointer-events-auto">
            {/* soft radial glow behind album art */}
            <div
              className="absolute -inset-6 rounded-2xl blur-3xl opacity-40"
              style={{
                background: "radial-gradient(circle, rgba(255,12,12,0.16), rgba(6,10,14,0) 50%)",
                zIndex: 0,
              }}
            />
            <img
              src={musicThumbnail}
              alt="thumbnail"
              className="rounded-2xl w-[360px] h-[360px] object-cover mb-2 relative border border-white/10"
              style={{
                boxShadow: "0 10px 60px rgba(0,0,0,0.6), 0 0 80px rgba(255,0,0,0.06)",
                zIndex: 1,
              }}
            />
          </div>

          <p className="text-lg font-semibold mt-4 drop-shadow-md max-w-[420px] line-clamp-2">
            {currentSong}
          </p>

          <div className="flex gap-4 mt-6 pointer-events-auto">
            <button
              onClick={prevTrack}
              className="bg-white/10 hover:bg-white/20 p-3 rounded-full transition"
            >
              <SkipBack size={20} />
            </button>
            {musicPlaying ? (
              <button
                onClick={pauseMusic}
                className="bg-white/10 hover:bg-white/20 p-3 rounded-full transition"
              >
                <Pause size={22} />
              </button>
            ) : (
              <button
                onClick={resumeMusic}
                className="bg-white/10 hover:bg-white/20 p-3 rounded-full transition"
              >
                <Play size={22} />
              </button>
            )}
            <button
              onClick={nextTrack}
              className="bg-white/10 hover:bg-white/20 p-3 rounded-full transition"
            >
              <SkipForward size={20} />
            </button>
          </div>

          <div className="flex items-center gap-3 mt-5 pointer-events-auto">
            <button
              onClick={() => setPlayerVolume(volume - 10)}
              className="bg-white/10 hover:bg-white/20 p-2 rounded-full"
            >
              <VolumeX size={18} />
            </button>
            <div className="text-sm">{volume}%</div>
            <button
              onClick={() => setPlayerVolume(volume + 10)}
              className="bg-white/10 hover:bg-white/20 p-2 rounded-full"
            >
              <Volume2 size={18} />
            </button>
          </div>
        </div>
      )}
    </>
  );
});

FaceRecognition.displayName = "FaceRecognition";
export default FaceRecognition;
