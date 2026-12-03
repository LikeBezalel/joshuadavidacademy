// player.js ships without types. Covers what Bunny's player supports
// (bunny.net/docs/stream/playback-api and /stream/player/react).
declare module "player.js" {
  export type TimeUpdate = { seconds: number; duration: number };
  export interface Player {
    on(event: "ready" | "play" | "pause" | "ended" | "seeked", callback: () => void): void;
    on(event: "timeupdate", callback: (data: TimeUpdate) => void): void;
    on(event: "playbackratechange", callback: (rate: number) => void): void;
    on(event: "error", callback: (data: unknown) => void): void;
    off(event: string, callback?: (...args: unknown[]) => void): void;
    play(): void;
    pause(): void;
    setCurrentTime(seconds: number): void;
    getCurrentTime(callback: (seconds: number) => void): void;
    getDuration(callback: (seconds: number) => void): void;
    getPaused(callback: (paused: boolean) => void): void;
    send(command: { method: string; value?: unknown }): void;
    supports(kind: "method" | "event", name: string): boolean;
  }
  const playerjs: {
    Player: new (elem: HTMLIFrameElement | string) => Player;
    addEvent: (elem: EventTarget, type: string, handler: EventListener) => void;
  };
  export default playerjs;
}
