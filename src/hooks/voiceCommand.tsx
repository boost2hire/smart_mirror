import { useRef, useEffect, useCallback } from "react";

interface VoiceCommandOptions {
  onCameraControl?: (action: "on" | "off" | "photo") => void;
  onMusicControl?: (action: string, query?: string) => void;
  mode?: string;
}

export const useVoiceCommands = ({
  onCameraControl,
  onMusicControl,
  mode,
}: VoiceCommandOptions) => {
  const recognitionRef = useRef<any>(null);
  const restartTimeout = useRef<NodeJS.Timeout | null>(null);
  const isRestarting = useRef(false);
  const isListening = useRef(false);
  const isSpeaking = useRef(false);
  const hasUserStarted = useRef(false);

  // === Safe Restart Logic ===
  const restartRecognition = useCallback(() => {
    if (!hasUserStarted.current || isRestarting.current) return;
    if (isSpeaking.current) return; // don't restart while speaking

    isRestarting.current = true;
    if (restartTimeout.current) clearTimeout(restartTimeout.current);

    restartTimeout.current = setTimeout(() => {
      try {
        const rec = recognitionRef.current;
        if (rec && !isListening.current) {
          rec.start();
          isListening.current = true;
          console.log("✅ Recognition restarted safely");
        } else {
          console.log("⚠️ Recognition already active, skip restart");
        }
      } catch (err) {
        console.warn("⚠️ Restart failed:", err);
      } finally {
        isRestarting.current = false;
      }
    }, 1000);
  }, []);

  // === Speech Output Helper ===
  const speak = useCallback(
    (text: string) => {
      if (!text) return;

      const rec = recognitionRef.current;
      // Pause recognition before speaking
      if (rec && isListening.current) {
        try {
          rec.stop();
          isListening.current = false;
          console.log("🛑 Recognition paused while speaking...");
        } catch (err) {
          console.warn("⚠️ Failed to stop recognition before speaking:", err);
        }
      }

      isSpeaking.current = true;
      speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-IN";
      utter.onend = () => {
        isSpeaking.current = false;
        console.log("🔈 Done speaking — restarting recognition...");
        restartRecognition();
      };

      try {
        speechSynthesis.speak(utter);
      } catch (err) {
        console.error("🗣️ Speech synthesis failed:", err);
        isSpeaking.current = false;
        restartRecognition();
      }
    },
    [restartRecognition]
  );

  // === Command Handler ===
  const handleVoiceCommand = useCallback(
    async (input: string) => {
      let text = input.toLowerCase().trim();
      console.log("🎙️ Command received:", text);

      if (!text.startsWith("diva")) return; // wake word
      text = text.replace(/^diva[,\s]*/, "").trim();

      // === CAMERA COMMANDS ===
      if (text.includes("camera") || text.includes("photo") || text.includes("picture")) {
        if (text.includes("turn on") || text.includes("open")) {
          onCameraControl?.("on");
          speak("Camera turned on");
          return;
        }
        if (text.includes("turn off") || text.includes("close")) {
          onCameraControl?.("off");
          speak("Camera turned off");
          return;
        }
        if (text.includes("take") || text.includes("capture")) {
          onCameraControl?.("photo");
          speak("Photo captured");
          return;
        }
      }

      // === MUSIC COMMANDS ===
      if (text.startsWith("play ")) {
        const song = text.replace("play ", "").trim();
        onMusicControl?.("play", song);
        speak(`Playing ${song}`);
        return;
      }
      if (text.includes("pause")) {
        onMusicControl?.("pause");
        speak("Music paused");
        return;
      }
      if (text.includes("resume") || text.includes("continue")) {
        onMusicControl?.("resume");
        speak("Resuming music");
        return;
      }
      if (text.includes("volume up") || text.includes("increase volume")) {
        onMusicControl?.("volumeUp");
        speak("Volume increased");
        return;
      }
      if (text.includes("volume down") || text.includes("decrease volume")) {
        onMusicControl?.("volumeDown");
        speak("Volume decreased");
        return;
      }
      if (
        text.includes("stop music") ||
        text.includes("close music") ||
        text.includes("stop song")
      ) {
        onMusicControl?.("stop");
        speak("Music stopped");
        return;
      }

      console.log("⚠️ Unrecognized Diva command:", text);
    },
    [onCameraControl, onMusicControl, speak]
  );

  // === Speech Recognition Setup ===
  useEffect(() => {
    if (!("webkitSpeechRecognition" in window)) {
      console.error("❌ Speech recognition not supported in this browser.");
      return;
    }

    const SpeechRecognition = (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening.current = true;
      console.log("🎧 Listening for 'Diva'...");
    };

    recognition.onend = () => {
      isListening.current = false;
      console.log("🛑 Recognition ended — scheduling restart...");
      restartRecognition();
    };

    recognition.onerror = (e: any) => {
      console.warn("🎙️ Voice error:", e.error);

      if (["not-allowed", "service-not-allowed"].includes(e.error)) {
        speak("Microphone access denied. Please allow mic permission.");
        return;
      }

      // Restart for transient errors only
      if (["no-speech", "aborted", "network"].includes(e.error)) {
        console.log("🔁 Restarting after transient error...");
        restartRecognition();
      }
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[event.results.length - 1][0].transcript.trim();
      console.log("🎧 Heard:", transcript);
      handleVoiceCommand(transcript);
    };

    recognitionRef.current = recognition;
    console.log("🎤 Voice system initialized — waiting for manual start");

    return () => {
      if (restartTimeout.current) clearTimeout(restartTimeout.current);
      try {
        recognition.stop();
      } catch {}
    };
  }, [handleVoiceCommand, restartRecognition, speak]);

  // === Manual Start ===
  const startListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;

    try {
      if (isListening.current) {
        console.log("⚠️ Recognition already running");
        return;
      }

      rec.start();
      hasUserStarted.current = true;
      console.log("🎧 Voice manually started (wake word: 'Diva')");
    } catch (err) {
      console.error("⚠️ Manual start failed:", err);
    }
  }, []);

  return { recognitionRef, handleVoiceCommand, startListening };
};
