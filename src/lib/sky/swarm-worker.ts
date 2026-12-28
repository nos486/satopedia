import type { Track } from "./passers";
import { allTracks, stepOf, type SwarmData } from "./swarm";

/** Works out thousands of places without holding up the page. First comes the data, then one moment at a time. */
let tracks: Track[] = [];
const scope = self as unknown as { onmessage: (event: MessageEvent<SwarmData | number>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };

scope.onmessage = ({ data }) => {
  if (typeof data !== "number") {
    tracks = allTracks(data);
    return;
  }
  const step = stepOf(tracks, data);
  scope.postMessage(step, [step.from.buffer, step.to.buffer]);
};
