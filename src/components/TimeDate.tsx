import { useEffect, useState } from "react";
import { Calendar } from "lucide-react";

const TimeDate = () => {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  };

  return (
    <div className="glass-panel p-6 rounded-2xl animate-fade-slide-down">
      <div className="flex items-center gap-3 mb-2">
        <Calendar className="w-5 h-5 text-primary" />
        <p className="text-sm text-muted-foreground font-light tracking-wide">
          {formatDate(currentTime)}
        </p>
      </div>
      <div className="text-5xl font-extralight glow-text tracking-tight">
        {formatTime(currentTime)}
      </div>
    </div>
  );
};

export default TimeDate;
