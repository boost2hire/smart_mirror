import { useState } from "react";

function AlarmWidget() {
  const [time, setTime] = useState("");

  const setAlarm = async () => {
    await fetch("http://localhost:5002/set-alarm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ time }),
    });
    alert(`✅ Alarm set for ${time}`);
  };

  return (
    <div className="p-4 rounded-2xl bg-gray-900 text-white text-center shadow-md">
      <h2 className="text-lg font-bold mb-2">Set Alarm</h2>
      <input
        type="time"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        className="bg-gray-800 p-2 rounded-md"
      />
      <button
        onClick={setAlarm}
        className="ml-2 bg-green-600 px-3 py-2 rounded-md hover:bg-green-700"
      >
        Set
      </button>
    </div>
  );
}

export default AlarmWidget;
