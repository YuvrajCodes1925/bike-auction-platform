import { useEffect, useState } from "react";
import { formatDistanceToNow, isPast } from "date-fns";

export function Countdown({ endTime, onEnd }: { endTime: string; onEnd?: () => void }) {
  const [timeLeft, setTimeLeft] = useState<string>("");
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const target = new Date(endTime);
    
    if (isPast(target)) {
      setTimeLeft("ENDED");
      setEnded(true);
      if (onEnd) onEnd();
      return;
    }

    const interval = setInterval(() => {
      if (isPast(target)) {
        setTimeLeft("ENDED");
        setEnded(true);
        if (onEnd) onEnd();
        clearInterval(interval);
      } else {
        // Use a more detailed format here if needed, but formatDistanceToNow is good
        setTimeLeft(formatDistanceToNow(target));
      }
    }, 1000);
    
    setTimeLeft(formatDistanceToNow(target));

    return () => clearInterval(interval);
  }, [endTime, onEnd]);

  if (ended) {
    return <span className="text-destructive font-black">AUCTION ENDED</span>;
  }

  return (
    <span className="font-mono text-primary font-bold animate-pulse">
      {timeLeft} left
    </span>
  );
}
