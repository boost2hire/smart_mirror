/* eslint-disable @typescript-eslint/no-explicit-any */

import React, { useEffect, useState, useRef, memo } from "react";
import {
  ChevronDown,
  Shirt,
  MessageSquare,
  Briefcase,
  Camera,
  Heart,
  Music,
} from "lucide-react";
import { useVoiceCommands } from "../hooks/voiceCommand"; // your hook (should return { recognitionRef, handleVoiceCommand, startListening })

// === Types ===
type Mode = {
  id: string;
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
};

type SongInfo = {
  title: string;
  thumbnail: string;
  videoId: string;
};

// === YouTube Player ===
const YouTubePlayer = memo(
  ({
    videoId,
    onReady,
  }: {
    videoId: string;
    onReady: (player: any) => void;
  }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<any>(null);
    const idRef = useRef(`yt-player-${Math.random().toString(36).slice(2, 9)}`);

    useEffect(() => {
      // ensure container has an id (YT Player accepts DOM element or id string)
      if (containerRef.current && !containerRef.current.id) {
        containerRef.current.id = idRef.current;
      }

      if (!window.YT) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(tag);
      }

      const createPlayer = () => {
        if (!playerRef.current && containerRef.current) {
          playerRef.current = new window.YT.Player(containerRef.current.id, {
            videoId,
            playerVars: { autoplay: 1, controls: 1, rel: 0 },
            events: {
              onReady: (e: any) => {
                onReady(e.target);
              },
              onError: (err: any) => {
                console.error("YouTubePlayer error:", err);
              },
            },
          });
        } else if (playerRef.current && videoId) {
          try {
            playerRef.current.loadVideoById(videoId);
          } catch (err) {
            console.warn("YT loadVideoById failed, recreating player", err);
            try {
              playerRef.current.destroy();
            } catch {}
            playerRef.current = null;
            createPlayer();
          }
        }
      };

      if (window.YT && window.YT.Player) createPlayer();
      else window.onYouTubeIframeAPIReady = createPlayer;

      return () => {
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch (err) {
            console.warn("YT destroy failed:", err);
          } finally {
            playerRef.current = null;
          }
        }
      };
    }, [videoId, onReady]);

    // hidden element for YT player
    return (
      <div
        ref={containerRef}
        id={idRef.current}
        className="w-0 h-0 opacity-0 pointer-events-none absolute"
      />
    );
  }
);
YouTubePlayer.displayName = "YouTubePlayer";

// === MAIN COMPONENT ===
const ModesMenu: React.FC = () => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [mode, setMode] = useState("outfit");
  const [response, setResponse] = useState("");
  const [manualInput, setManualInput] = useState("");
  const [songInfo, setSongInfo] = useState<SongInfo | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [player, setPlayer] = useState<any>(null);
  const [previousMode, setPreviousMode] = useState("outfit");

  // === Fetch song info from backend ===
  const fetchSongInfo = async (query: string): Promise<SongInfo | null> => {
    try {
      const res = await fetch(
        `http://127.0.0.1:8000/api/search_song?query=${encodeURIComponent(query)}`
      );
      const data = await res.json();
      if (data?.videoId)
        return { title: data.title, thumbnail: data.thumbnail, videoId: data.videoId };
      return null;
    } catch (err) {
      console.error("fetchSongInfo error:", err);
      setResponse("⚠️ Failed to fetch song info. Check backend API.");
      return null;
    }
  };

  // === VOICE COMMAND HANDLER (hook used unconditionally) ===
  const { recognitionRef, handleVoiceCommand, startListening } = useVoiceCommands({
    mode,
    onCameraControl: (action) => {
      if (action === "on") {
        setResponse("📷 Camera turned on");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Camera turned on"));
      } else if (action === "off") {
        setResponse("📷 Camera turned off");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Camera turned off"));
      } else if (action === "photo") {
        setResponse("📸 Photo captured!");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Photo captured"));
      }
    },
    onMusicControl: async (action, query) => {
      if (action === "play" && query) {
        setResponse(`🎶 Searching for "${query}"...`);
        const info = await fetchSongInfo(query);
        if (!info) {
          setResponse("❌ Song not found.");
          speechSynthesis.speak(new SpeechSynthesisUtterance("Song not found"));
          return;
        }

        // cleanup previous player if any
        if (player) {
          try {
            player.stopVideo();
            player.destroy();
          } catch (err) {
            console.warn("Error destroying old player:", err);
          } finally {
            setPlayer(null);
          }
        }

        // set up new song info (YouTubePlayer will create the player)
        setSongInfo(null);
        setTimeout(() => {
          setSongInfo(info);
          setIsPlaying(true);
          speechSynthesis.speak(new SpeechSynthesisUtterance(`Playing ${info.title}`));
        }, 250);
        return;
      }

      if (action === "pause") {
        try {
          player?.pauseVideo();
        } catch {}
        setIsPlaying(false);
        setResponse("⏸️ Music paused");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Music paused"));
      } else if (action === "resume") {
        try {
          player?.playVideo();
        } catch {}
        setIsPlaying(true);
        setResponse("▶️ Music resumed");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Music resumed"));
      } else if (action === "volumeUp") {
        try {
          const vol = Math.min(player.getVolume() + 10, 100);
          player?.setVolume(vol);
        } catch {}
        setResponse("🔊 Volume up");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Volume increased"));
      } else if (action === "volumeDown") {
        try {
          const vol = Math.max(player.getVolume() - 10, 0);
          player?.setVolume(vol);
        } catch {}
        setResponse("🔉 Volume down");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Volume decreased"));
      } else if (action === "stop") {
        try {
          player?.stopVideo();
          player?.destroy();
        } catch {}
        setSongInfo(null);
        setIsPlaying(false);
        setMode(previousMode);
        setResponse("🎵 Music stopped. Returning to normal mode.");
        speechSynthesis.speak(new SpeechSynthesisUtterance("Music stopped"));
      }
    },
  });

  // === Manual input fallback ===
  const handleAction = async () => {
    if (!manualInput.trim()) return;
    // ensure wake word present for the hook's parser
    const normalized = manualInput.trim().toLowerCase().startsWith("diva")
      ? manualInput.trim()
      : `diva ${manualInput.trim()}`;
    await handleVoiceCommand(normalized);
    setManualInput("");
  };

  const handleModeSelect = (modeId: string) => {
    if (modeId === "entertainment") setPreviousMode(mode);
    setMode(modeId);
    setResponse("");
    setManualInput("");
    if (modeId === "entertainment") {
      const msg = "🎵 Entertainment Mode Activated. Say: play [song name]";
      setResponse(msg);
      speechSynthesis.speak(new SpeechSynthesisUtterance(msg));
      // start listening when entering entertainment mode
      try {
        startListening();
      } catch (err) {
        console.warn("startListening error:", err);
      }
    }
  };

  // debug log once
  useEffect(() => {
    console.log("🎧 Voice system object (recognitionRef):", recognitionRef?.current);
    // don't depend on recognitionRef.current to avoid re-renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // === UI ===
  return (
    <>
      {/* === Music Player Overlay === */}
      {songInfo && (
        <div className="fixed inset-0 z-0 overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center blur-3xl opacity-50"
            style={{ backgroundImage: `url(${songInfo.thumbnail})` }}
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <img
              src={songInfo.thumbnail}
              alt={songInfo.title}
              className="w-[300px] h-[300px] rounded-2xl shadow-lg object-cover"
            />
            <h2 className="mt-4 text-lg font-light text-white">{songInfo.title}</h2>
            <div className="flex gap-6 mt-4">
              <button
                onClick={() => handleVoiceCommand("diva pause")}
                className="text-2xl text-white hover:scale-110 transition-transform"
              >
                ⏸
              </button>
              <button
                onClick={() => handleVoiceCommand("diva resume")}
                className="text-2xl text-white hover:scale-110 transition-transform"
              >
                ▶
              </button>
              <button
                onClick={() => handleVoiceCommand("diva stop music")}
                className="text-2xl text-white hover:scale-110 transition-transform"
              >
                ❌
              </button>
            </div>
          </div>

          {/* YouTube iframe/player is created by this component; when ready it calls setPlayer */}
          <YouTubePlayer
            videoId={songInfo.videoId}
            onReady={(p) => {
              // ensure volume is reasonable and start playing
              try {
                p.setVolume(60);
              } catch {}
              setPlayer(p);
              setTimeout(() => {
                try {
                  p.playVideo();
                  setIsPlaying(true);
                } catch {}
              }, 300);
            }}
          />
        </div>
      )}

      {/* === Floating Modes Menu === */}
      <div className="absolute bottom-10 right-10 z-50">
        {isExpanded && (
          <div className="absolute bottom-full right-0 mb-4 w-96 glass-panel rounded-2xl p-4 backdrop-blur-lg bg-secondary/30">
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[
                { id: "outfit", name: "Outfit Mode", icon: Shirt, color: "text-pink-400" },
                { id: "fashion", name: "Fashion Advice", icon: MessageSquare, color: "text-orange-400" },
                { id: "presentation", name: "Presentation Mode", icon: MessageSquare, color: "text-teal-400" },
                { id: "interview", name: "Interview Mode", icon: Briefcase, color: "text-blue-400" },
                { id: "camera", name: "Camera Mode", icon: Camera, color: "text-yellow-400" },
                { id: "wellness", name: "Wellness Mode", icon: Heart, color: "text-red-400" },
                { id: "entertainment", name: "Entertainment Mode", icon: Music, color: "text-purple-400" },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => handleModeSelect(m.id)}
                    className={`flex flex-col items-center gap-2 p-3 rounded-xl bg-secondary/30 hover:bg-secondary/50 border ${
                      mode === m.id ? "ring-1 ring-primary" : ""
                    }`}
                  >
                    <Icon className={`w-6 h-6 ${m.color}`} />
                    <span className="text-[10px] text-foreground">{m.name}</span>
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              placeholder="Type your command..."
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              className="w-full p-2 mb-2 rounded-lg border bg-secondary/20 text-foreground text-xs"
            />
            <button
              onClick={handleAction}
              className="w-full p-2 rounded-lg bg-primary text-white"
            >
              Send Command
            </button>

            {response && (
              <div className="mt-3 text-xs text-foreground bg-secondary/10 p-2 rounded-lg min-h-[40px]">
                {response}
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => setIsExpanded((p) => !p)}
          className="glass-panel px-6 py-4 rounded-2xl flex items-center gap-3"
        >
          <span className="text-lg font-light glow-text">Modes</span>
          <ChevronDown
            className={`w-5 h-5 text-primary transition-transform duration-300 ${
              isExpanded ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>
    </>
  );
};

export default ModesMenu;
