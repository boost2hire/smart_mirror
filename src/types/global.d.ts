export {};

declare global {
  interface Window {
    webkitSpeechRecognition?: any;
    SpeechRecognition?: any;
    YT?: any;
    onYouTubeIframeAPIReady?: (() => void) | null;
    _ytReadyCallback?: (() => void) | null;
    getYT?: () => any;
    setYTReadyCallback?: (callback: () => void) => void;
  }
}
