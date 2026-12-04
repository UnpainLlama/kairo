import { Link } from "react-router-dom";
import { IptvEmptyState } from "../components/IptvChannelUi";

export default function IptvNotFoundPage() {
  return <div className="iptv-tv-page iptv-tv-content-page">
    <IptvEmptyState title="Live TV page not found" description="This Live TV page does not exist. Return to your channel home or open the channel guide." action={<><Link className="iptv-tv-button" to="/iptv">Live TV home</Link><Link className="iptv-tv-button iptv-tv-button--primary" to="/iptv/browse">Channel guide</Link></>} />
  </main>;
}
