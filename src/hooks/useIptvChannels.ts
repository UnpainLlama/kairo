import { useEffect, useState } from "react";
import {
  IPTV_CHANNELS_CHANGE_EVENT,
  readIptvChannels,
} from "../lib/iptvStorage";

export function useIptvChannels() {
  const [channels, setChannels] = useState(readIptvChannels);

  useEffect(() => {
    const refresh = () => setChannels(readIptvChannels());
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener(IPTV_CHANNELS_CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(IPTV_CHANNELS_CHANGE_EVENT, refresh);
    };
  }, []);

  return channels;
}
