import TimeDate from "@/components/TimeDate";
import Weather from "@/components/Weather";
import FaceRecognition from "@/components/FaceRecognition";
import ModesMenu from "@/components/ModesMenu";

const Index = () => {
  return (
    <div className="min-h-screen w-full bg-background relative overflow-hidden">
      {/* Ambient Background Effects */}
      <div className="absolute inset-0 bg-gradient-radial from-primary/5 via-transparent to-transparent opacity-50" />
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl animate-pulse" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-accent/10 rounded-full blur-3xl animate-pulse delay-1000" />
      
      {/* Main Content Grid */}
      <div className="relative min-h-screen p-8 grid grid-rows-[auto_1fr_auto] gap-8">
        {/* Top Section */}
        <div className="flex justify-between items-start gap-8">
          <div className="w-96">
            <TimeDate />
          </div>
          <div className="w-96">
            <Weather />
          </div>
        </div>

        {/* Center Reflection Area - Kept Empty */}
        <div className="flex items-center justify-center">
          <div className="text-center space-y-2 opacity-30">
            <div className="w-48 h-48 mx-auto rounded-full border-2 border-dashed border-primary/30" />
            <p className="text-xs text-muted-foreground font-light">Reflection Area</p>
          </div>
        </div>

        {/* Bottom Section */}
        <div className="flex justify-between items-end gap-8">
          <div className="w-80">
            <FaceRecognition />
          </div>
          <div>
            <ModesMenu />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
