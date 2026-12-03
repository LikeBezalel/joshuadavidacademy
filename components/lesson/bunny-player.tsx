"use client";

import playerjs, { type Player, type TimeUpdate } from "player.js";
import { useEffect, useRef } from "react";

/**
 * Bunny Stream iframe + player.js events, per Bunny's React guide
 * (bunny.net/docs/stream/player/react). The src is a server-signed URL.
 * player.js never removes its window "message" listener, so we capture it
 * while constructing the Player and remove it on cleanup.
 */
export function BunnyPlayer({
  src,
  title,
  onReady,
  onPlay,
  onPause,
  onEnded,
  onTimeUpdate,
}: {
  src: string;
  title: string;
  onReady?: (player: Player) => void;
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onTimeUpdate?: (time: TimeUpdate) => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const handlers = useRef({ onReady, onPlay, onPause, onEnded, onTimeUpdate });
  useEffect(() => {
    handlers.current = { onReady, onPlay, onPause, onEnded, onTimeUpdate };
  });

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    let onMessage: EventListener = () => {};
    const addEvent = playerjs.addEvent;
    playerjs.addEvent = (elem, type, handler) => addEvent(elem, type, (onMessage = handler));
    const player = new playerjs.Player(iframe);
    playerjs.addEvent = addEvent;
    player.on("ready", () => handlers.current.onReady?.(player));
    player.on("play", () => handlers.current.onPlay?.());
    player.on("pause", () => handlers.current.onPause?.());
    player.on("ended", () => handlers.current.onEnded?.());
    player.on("timeupdate", (t) => handlers.current.onTimeUpdate?.(t));
    return () => window.removeEventListener("message", onMessage);
  }, [src]);

  return (
    <iframe
      ref={iframeRef}
      src={src}
      title={title}
      className="block aspect-video w-full border-0"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
    />
  );
}
