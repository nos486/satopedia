import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type Size = { width: number; height: number };

const stop = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/** The camera on the back of the phone. Its picture is only shown: nothing keeps it or sends it anywhere. */
export function useCamera(onEnd: () => void) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const isGone = useRef(false);
  const end = useRef(onEnd);
  useEffect(() => void (end.current = onEnd));
  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
    };
  }, []);
  useEffect(() => {
    if (!stream) return;
    const [track] = stream.getVideoTracks();
    const ended = () => {
      setStream(null);
      end.current();
    };
    track?.addEventListener("ended", ended);
    return () => {
      track?.removeEventListener("ended", ended);
      stop(stream);
    };
  }, [stream]);

  /** False when there is no camera, or the visitor does not want it. */
  const start = useCallback(async () => {
    try {
      const found = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (isGone.current) stop(found);
      else setStream(found);
      return true;
    } catch {
      return false;
    }
  }, []);
  return { stream, start, stop: useCallback(() => setStream(null), []) };
}

/** The camera's picture behind the sky, a little darker so that the marks stand out by day. */
export function CameraPicture({ stream, videoRef, onSize }: { stream: MediaStream; videoRef: RefObject<HTMLVideoElement | null>; onSize: (size: Size) => void }) {
  useEffect(() => {
    videoRef.current!.srcObject = stream;
  }, [stream, videoRef]);
  const measure = () => {
    const { videoWidth: width, videoHeight: height } = videoRef.current!;
    if (width > 0 && height > 0) onSize({ width, height });
  };
  return <video ref={videoRef} autoPlay muted playsInline aria-hidden onLoadedMetadata={measure} onResize={measure} className="pointer-events-none absolute inset-0 size-full object-cover brightness-65" />;
}
