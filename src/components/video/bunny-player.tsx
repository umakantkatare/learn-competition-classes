"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { AlertCircle, LoaderCircle } from "lucide-react";
import type { Player, PlayerEvent } from "player.js";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { BunnyEmbedAuthorization } from "@/types/bunny-playback";

export interface BunnyPlayerState {
  currentTime: number | null;
  duration: number | null;
  loadedPercent: number;
  paused: boolean | null;
  muted: boolean | null;
  volume: number | null;
  loop: boolean | null;
  playbackRate: number | null;
}

export interface BunnyPlayerEventData {
  event: PlayerEvent;
  data?: unknown;
  state: BunnyPlayerState;
}

export interface BunnyPlayerHandle {
  play(): void;
  pause(): void;
  getPaused(callback: (paused: boolean) => void): void;
  mute(): void;
  unmute(): void;
  getMuted(callback: (muted: boolean) => void): void;
  setVolume(value: number): void;
  getVolume(callback: (volume: number) => void): void;
  getDuration(callback: (duration: number) => void): void;
  setCurrentTime(seconds: number): void;
  getCurrentTime(callback: (seconds: number) => void): void;
  setLoop(loop: boolean): void;
  getLoop(callback: (loop: boolean) => void): void;
  setPlaybackRate(rate: number): void;
  getPlaybackRate(callback: (rate: number) => void): void;
  supports(kind: "method" | "event", name: string | string[]): boolean;
}

interface BunnyPlayerProps {
  authorization: BunnyEmbedAuthorization;
  initialPosition?: number | null;
  className?: string;
  title?: string;
  onRetry?: () => void;
  onPlaybackStateChange?: (state: BunnyPlayerState) => void;
  onPlayerEvent?: (event: BunnyPlayerEventData) => void;
  onError?: (error: Error) => void;
}

const initialPlaybackState: BunnyPlayerState = {
  currentTime: null,
  duration: null,
  loadedPercent: 0,
  paused: null,
  muted: null,
  volume: null,
  loop: null,
  playbackRate: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toLoadedPercent(value: unknown): number | null {
  const percent = finiteNumber(value);
  if (percent === null) return null;

  const normalized = percent <= 1 ? percent * 100 : percent;
  return Math.min(100, Math.max(0, normalized));
}

const BunnyPlayer = forwardRef<BunnyPlayerHandle, BunnyPlayerProps>(
  function BunnyPlayer(
    {
      authorization,
      initialPosition = null,
      className,
      title = "Bunny Stream video player",
      onRetry,
      onPlaybackStateChange,
      onPlayerEvent,
      onError,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<Player | null>(null);
    const readyRef = useRef(false);
    const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);
    const onPlayerEventRef = useRef(onPlayerEvent);
    const onErrorRef = useRef(onError);
    const playbackStateRef = useRef(initialPlaybackState);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [playbackState, setPlaybackState] =
      useState<BunnyPlayerState>(initialPlaybackState);

    onPlaybackStateChangeRef.current = onPlaybackStateChange;
    onPlayerEventRef.current = onPlayerEvent;
    onErrorRef.current = onError;

    const getReadyPlayer = useCallback(() => {
      const player = playerRef.current;
      if (!player || !readyRef.current) {
        throw new Error("The Bunny player is not ready yet.");
      }
      return player;
    }, []);

    const invokeMethod = useCallback(
      (method: string, operation: (player: Player) => void) => {
        const player = getReadyPlayer();
        if (!player.supports("method", method)) {
          throw new Error(`The Bunny player does not support "${method}".`);
        }
        operation(player);
      },
      [getReadyPlayer],
    );

    useImperativeHandle(
      ref,
      () => ({
        play: () => invokeMethod("play", (player) => player.play()),
        pause: () => invokeMethod("pause", (player) => player.pause()),
        getPaused: (callback) =>
          invokeMethod("getPaused", (player) => player.getPaused(callback)),
        mute: () => invokeMethod("mute", (player) => player.mute()),
        unmute: () => invokeMethod("unmute", (player) => player.unmute()),
        getMuted: (callback) =>
          invokeMethod("getMuted", (player) => player.getMuted(callback)),
        setVolume: (value) => {
          if (!Number.isFinite(value) || value < 0 || value > 100) {
            throw new RangeError("Volume must be a number from 0 to 100.");
          }
          invokeMethod("setVolume", (player) => player.setVolume(value));
        },
        getVolume: (callback) =>
          invokeMethod("getVolume", (player) => player.getVolume(callback)),
        getDuration: (callback) =>
          invokeMethod("getDuration", (player) => player.getDuration(callback)),
        setCurrentTime: (seconds) => {
          if (!Number.isFinite(seconds) || seconds < 0) {
            throw new RangeError("Current time must be a non-negative number.");
          }
          invokeMethod("setCurrentTime", (player) =>
            player.setCurrentTime(seconds),
          );
        },
        getCurrentTime: (callback) =>
          invokeMethod("getCurrentTime", (player) =>
            player.getCurrentTime(callback),
          ),
        setLoop: (loop) =>
          invokeMethod("setLoop", (player) => player.setLoop(loop)),
        getLoop: (callback) =>
          invokeMethod("getLoop", (player) => player.getLoop(callback)),
        setPlaybackRate: (rate) => {
          if (!Number.isFinite(rate) || rate <= 0) {
            throw new RangeError("Playback rate must be a positive number.");
          }
          invokeMethod("setPlaybackRate", (player) =>
            player.send({ method: "setPlaybackRate", value: rate }),
          );
        },
        getPlaybackRate: (callback) =>
          invokeMethod("getPlaybackRate", (player) =>
            player.send({ method: "getPlaybackRate" }, (value) => {
              const rate = finiteNumber(value);
              if (rate === null) {
                onErrorRef.current?.(
                  new Error("The Bunny player returned an invalid playback rate."),
                );
                return;
              }
              callback(rate);
            }),
          ),
        supports: (kind, name) => {
          const player = playerRef.current;
          return Boolean(player && readyRef.current && player.supports(kind, name));
        },
      }),
      [invokeMethod],
    );

    useEffect(() => {
      let disposed = false;
      let player: Player | null = null;
      let iframe: HTMLIFrameElement | null = null;
      let readyTimeout: number | null = null;
      let expiryTimeout: number | null = null;
      let readyHandled = false;
      const subscribedEvents = new Set<PlayerEvent>();
      const container = containerRef.current;

      playbackStateRef.current = initialPlaybackState;
      setPlaybackState(initialPlaybackState);
      setIsLoading(true);
      setErrorMessage(null);
      readyRef.current = false;
      playerRef.current = null;

      const reportError = (error: Error) => {
        if (disposed) return;
        if (readyTimeout !== null) {
          window.clearTimeout(readyTimeout);
          readyTimeout = null;
        }
        if (expiryTimeout !== null) {
          window.clearTimeout(expiryTimeout);
          expiryTimeout = null;
        }
        setIsLoading(false);
        setErrorMessage(error.message);
        if (
          readyRef.current &&
          playerRef.current?.supports("method", "pause")
        ) {
          playerRef.current.pause();
        }
        readyRef.current = false;
        onErrorRef.current?.(error);
      };

      const updateState = (patch: Partial<BunnyPlayerState>) => {
        const nextState = { ...playbackStateRef.current, ...patch };
        playbackStateRef.current = nextState;
        setPlaybackState(nextState);
        onPlaybackStateChangeRef.current?.(nextState);
        return nextState;
      };

      const emitEvent = (
        event: PlayerEvent,
        data?: unknown,
        patch?: Partial<BunnyPlayerState>,
      ) => {
        const state = patch ? updateState(patch) : playbackStateRef.current;
        onPlayerEventRef.current?.({ event, data, state });
      };

      const addSubscription = (
        event: PlayerEvent,
        handler: (data?: unknown) => void,
      ) => {
        if (
          !player ||
          subscribedEvents.has(event) ||
          !player.supports("event", event)
        ) {
          return;
        }
        player.on(event, handler);
        subscribedEvents.add(event);
      };

      const handleReady = () => {
        if (!player || disposed || readyHandled) return;
        readyHandled = true;
        if (readyTimeout !== null) {
          window.clearTimeout(readyTimeout);
          readyTimeout = null;
        }
        readyRef.current = true;
        setIsLoading(false);
        setErrorMessage(null);

        addSubscription("play", (data) =>
          emitEvent("play", data, { paused: false }),
        );
        addSubscription("pause", (data) =>
          emitEvent("pause", data, { paused: true }),
        );
        addSubscription("ended", (data) =>
          emitEvent("ended", data, { paused: true }),
        );
        addSubscription("timeupdate", (data) => {
          const seconds = isRecord(data) ? finiteNumber(data.seconds) : null;
          const duration = isRecord(data) ? finiteNumber(data.duration) : null;
          emitEvent("timeupdate", data, {
            ...(seconds !== null ? { currentTime: seconds } : {}),
            ...(duration !== null ? { duration } : {}),
          });
        });
        addSubscription("progress", (data) => {
          const percent = isRecord(data) ? toLoadedPercent(data.percent) : null;
          const seconds = isRecord(data) ? finiteNumber(data.seconds) : null;
          const duration = isRecord(data) ? finiteNumber(data.duration) : null;
          emitEvent("progress", data, {
            ...(percent !== null ? { loadedPercent: percent } : {}),
            ...(seconds !== null ? { currentTime: seconds } : {}),
            ...(duration !== null ? { duration } : {}),
          });
        });
        addSubscription("seeked", (data) => {
          if (player?.supports("method", "getCurrentTime")) {
            player.getCurrentTime((seconds) => {
              if (!disposed && Number.isFinite(seconds)) {
                updateState({ currentTime: seconds });
              }
            });
          }
          emitEvent("seeked", data);
        });
        addSubscription("playbackratechange", (data) => {
          const rate = finiteNumber(data);
          emitEvent(
            "playbackratechange",
            data,
            rate !== null ? { playbackRate: rate } : undefined,
          );
        });
        addSubscription("error", () => {
          emitEvent("error");
          reportError(
            new Error(
              "Video playback failed or authorization expired. Retry playback.",
            ),
          );
        });
        emitEvent("ready");

        if (
          initialPosition !== null &&
          Number.isFinite(initialPosition) &&
          initialPosition > 0 &&
          player.supports("method", "setCurrentTime")
        ) {
          player.setCurrentTime(initialPosition);
        }

        if (player.supports("method", "getPaused")) {
          player.getPaused((paused) => {
            if (!disposed) updateState({ paused });
          });
        }
        if (player.supports("method", "getCurrentTime")) {
          player.getCurrentTime((seconds) => {
            if (!disposed && Number.isFinite(seconds)) {
              updateState({ currentTime: seconds });
            }
          });
        }
        if (player.supports("method", "getDuration")) {
          player.getDuration((duration) => {
            if (!disposed && Number.isFinite(duration)) {
              updateState({ duration });
            }
          });
        }
        if (player.supports("method", "getMuted")) {
          player.getMuted((muted) => {
            if (!disposed) updateState({ muted });
          });
        }
        if (player.supports("method", "getVolume")) {
          player.getVolume((volume) => {
            if (!disposed && Number.isFinite(volume)) {
              updateState({ volume });
            }
          });
        }
        if (player.supports("method", "getLoop")) {
          player.getLoop((loop) => {
            if (!disposed) updateState({ loop });
          });
        }
        if (player.supports("method", "getPlaybackRate")) {
          player.send({ method: "getPlaybackRate" }, (value) => {
            const rate = finiteNumber(value);
            if (!disposed && rate !== null) {
              updateState({ playbackRate: rate });
            }
          });
        }
      };

      const initialize = async () => {
        const { embedUrl: signedEmbedUrl, expires } = authorization;
        const now = Math.floor(Date.now() / 1000);

        if (!container) {
          reportError(new Error("The Bunny player container is unavailable."));
          return;
        }
        if (!Number.isSafeInteger(expires)) {
          reportError(
            new Error("This video authorization is invalid."),
          );
          return;
        }
        if (expires <= now) {
          reportError(
            new Error("This video authorization has expired. Retry playback."),
          );
          return;
        }

        let embedUrl: URL;
        try {
          embedUrl = new URL(signedEmbedUrl);
        } catch {
          reportError(new Error("This video authorization is invalid."));
          return;
        }

        const token = embedUrl.searchParams.get("token");
        const signedExpires = Number(embedUrl.searchParams.get("expires"));
        if (
          embedUrl.origin !== "https://iframe.mediadelivery.net" ||
          !/^\/embed\/[^/]+\/[^/]+$/.test(embedUrl.pathname) ||
          !token ||
          !/^[0-9a-f]{64}$/i.test(token) ||
          signedExpires !== expires
        ) {
          reportError(new Error("This video authorization is invalid."));
          return;
        }

        try {
          const { Player: PlayerConstructor } = await import("player.js");
          if (disposed) return;
          if (expires <= Math.floor(Date.now() / 1000)) {
            reportError(
              new Error("This video authorization has expired. Retry playback."),
            );
            return;
          }

          iframe = document.createElement("iframe");
          iframe.src = embedUrl.toString();
          iframe.title = title;
          iframe.loading = "lazy";
          iframe.referrerPolicy = "strict-origin-when-cross-origin";
          iframe.allow =
            "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture";
          iframe.allowFullscreen = true;
          iframe.className = "absolute inset-0 size-full border-0";
          iframe.onerror = () => {
            reportError(new Error("The Bunny Stream video could not be loaded."));
          };

          container.replaceChildren(iframe);
          player = new PlayerConstructor(iframe);
          playerRef.current = player;
          player.on("ready", handleReady);
          readyTimeout = window.setTimeout(() => {
            if (!readyHandled) {
              reportError(
                new Error("The Bunny player did not finish initializing."),
              );
            }
          }, 30_000);
          expiryTimeout = window.setTimeout(() => {
            reportError(
              new Error("This video authorization has expired. Retry playback."),
            );
          }, Math.max(0, expires * 1000 - Date.now()));
        } catch {
          reportError(new Error("Unable to initialize the Bunny player."));
          if (iframe) {
            iframe.onerror = null;
            iframe.removeAttribute("src");
            iframe.src = "about:blank";
            iframe.remove();
            iframe = null;
          }
          container.replaceChildren();
        }
      };

      void initialize();

      return () => {
        disposed = true;
        readyRef.current = false;
        if (readyTimeout !== null) {
          window.clearTimeout(readyTimeout);
        }
        if (expiryTimeout !== null) {
          window.clearTimeout(expiryTimeout);
        }
        if (player) {
          for (const event of subscribedEvents) {
            player.off(event);
          }
          player.off("ready");
        }
        if (playerRef.current === player) {
          playerRef.current = null;
        }
        if (iframe) {
          iframe.onerror = null;
          iframe.removeAttribute("src");
          iframe.src = "about:blank";
          iframe.remove();
        }
        container?.replaceChildren();
      };
    }, [authorization, initialPosition, title]);

    return (
      <div
        ref={containerRef}
        className={cn(
          "relative aspect-video w-full overflow-hidden rounded-xl border bg-muted",
          className,
        )}
        data-playback-time={playbackState.currentTime ?? undefined}
        data-playback-duration={playbackState.duration ?? undefined}
        data-loaded-percent={playbackState.loadedPercent}
        data-paused={playbackState.paused ?? undefined}
      >
        {isLoading && !errorMessage && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 text-muted-foreground"
            role="status"
          >
            <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
            <span className="sr-only">Loading video player</span>
          </div>
        )}
        {errorMessage && (
          <div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background px-4 text-center text-destructive"
            role="alert"
          >
            <AlertCircle className="size-6" aria-hidden="true" />
            <p className="text-sm">{errorMessage}</p>
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Retry playback
              </Button>
            )}
          </div>
        )}
      </div>
    );
  },
);

BunnyPlayer.displayName = "BunnyPlayer";

export default BunnyPlayer;
