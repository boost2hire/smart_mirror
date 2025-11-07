import { useEffect, useState, useRef } from "react";
import { Cloud, CloudRain, Sun, Wind, Snowflake, CloudLightning } from "lucide-react";
import axios from "axios";

interface CurrentWeather {
  temp: number;
  feelsLike: number;
  condition: string;
  location: string;
  icon: string;
  humidity: number;
  windSpeed: number;
}

const Weather = () => {
  const [currentWeather, setCurrentWeather] = useState<CurrentWeather | null>(null);
  const [loading, setLoading] = useState(true);

  const lastUpdateRef = useRef<number>(0);
  const lastCoordsRef = useRef<{ lat: number; lon: number } | null>(null);

  // Default coordinates for fallback
  const DEFAULT_LOCATION = { lat: 19.0728, lon: 72.8826, city: "Mumbai", region: "Maharashtra" };

  const backendUrl = "http://localhost:5050/api/weather"; // Update if backend is remote

  const getWeatherIcon = (icon: string) => {
    switch (icon) {
      case "Clear":
        return <Sun className="w-6 h-6 text-primary" />;
      case "Clouds":
        return <Cloud className="w-6 h-6 text-primary" />;
      case "Rain":
      case "Drizzle":
        return <CloudRain className="w-6 h-6 text-primary" />;
      case "Snow":
        return <Snowflake className="w-6 h-6 text-primary" />;
      case "Thunderstorm":
        return <CloudLightning className="w-6 h-6 text-primary" />;
      case "Mist":
      case "Fog":
      case "Haze":
        return <Cloud className="w-6 h-6 text-primary" />;
      default:
        return <Wind className="w-6 h-6 text-primary" />;
    }
  };

  const getCityRegionFromCoords = async (lat: number, lon: number) => {
    try {
      const res = await axios.get("https://nominatim.openstreetmap.org/reverse", {
        params: { format: "json", lat, lon },
      });
      const address = res.data.address;
      const city = address.city || address.town || address.village || DEFAULT_LOCATION.city;
      const region = address.state || address.region || DEFAULT_LOCATION.region;
      return { city, region };
    } catch (err) {
      console.warn("Reverse geocoding failed:", err);
      return { city: DEFAULT_LOCATION.city, region: DEFAULT_LOCATION.region };
    }
  };

  const fetchWeather = async (lat: number, lon: number, city: string, region: string) => {
    try {
      setLoading(true);
      const res = await axios.get(backendUrl, { params: { lat, lon } });
      const data = res.data;

      setCurrentWeather({
        temp: data.temp,
        feelsLike: data.feels_like,
        condition: data.condition,
        icon: data.condition,
        location: `${city}, ${region}`,
        humidity: data.humidity,
        windSpeed: data.wind_speed,
      });

      lastUpdateRef.current = Date.now();
      lastCoordsRef.current = { lat, lon };
    } catch (err) {
      console.error("Failed to fetch weather:", err);
      setCurrentWeather({
        temp: 0,
        feelsLike: 0,
        condition: "Unavailable",
        icon: "Wind",
        location: `${city}, ${region}`,
        humidity: 0,
        windSpeed: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const updateWeather = async (lat: number, lon: number) => {
      const lastCoords = lastCoordsRef.current;
      const lastUpdate = lastUpdateRef.current;
      const now = Date.now();

      const movedEnough =
        !lastCoords || Math.abs(lat - lastCoords.lat) > 0.01 || Math.abs(lon - lastCoords.lon) > 0.01;
      const timePassed = now - lastUpdate > 5 * 60 * 1000; // 5 minutes

      if (movedEnough || timePassed) {
        const { city, region } = await getCityRegionFromCoords(lat, lon);
        fetchWeather(lat, lon, city, region);
      }
    };

    if (!navigator.geolocation) {
      // Geolocation unavailable → use default
      updateWeather(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        updateWeather(position.coords.latitude, position.coords.longitude);
      },
      (err) => {
        console.warn("Geolocation failed, using default location:", err.message);
        updateWeather(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon);
      },
      { enableHighAccuracy: true, maximumAge: 5 * 60 * 1000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  if (loading) return <div>Loading weather...</div>;
  if (!currentWeather) return <div className="text-center text-muted">Weather unavailable</div>;

  return (
    <div className="glass-panel p-6 rounded-2xl animate-fade-slide-down">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            {getWeatherIcon(currentWeather.icon)}
            <span className="text-6xl font-extralight glow-text">{currentWeather.temp}°</span>
          </div>
          <p className="text-sm text-muted-foreground font-light">
            Feels like {currentWeather.feelsLike}°
          </p>
          <p className="text-sm text-foreground mt-1">{currentWeather.condition}</p>
          <p className="text-xs text-muted-foreground mt-1">
            Humidity: {currentWeather.humidity}% | Wind: {currentWeather.windSpeed} m/s
          </p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
            <Wind className="w-4 h-4" />
            <span>{currentWeather.location}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Weather;
