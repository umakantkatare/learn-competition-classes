"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LiveClassMeetingProps {
  meetingNumber: string;
  password: string;
  signature: string;
  userName: string;
  role: 0 | 1;
  zakToken?: string;
  onConnected?: () => Promise<void>;
  onMeetingEnded?: () => Promise<void>;
  onRetry?: () => void;
}

type MeetingState = "initializing" | "joining" | "connected" | "ended" | "error";
type ZoomSdk = typeof import("@zoom/meetingsdk").ZoomMtg;

function getZoomErrorCode(error: unknown): string | undefined {
  if (!isRecord(error)) return undefined;
  const record = error;
  const code = record.errorCode ?? record.code;
  return typeof code === "string" || typeof code === "number"
    ? String(code)
    : undefined;
}

function hasHostEndedMeeting(event: unknown): boolean {
  if (!isRecord(event)) return false;
  const reasonCode = event.reasonCode;
  return reasonCode === 1 || reasonCode === "1";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function LiveClassMeeting({
  meetingNumber,
  password,
  signature,
  userName,
  role,
  zakToken,
  onConnected,
  onMeetingEnded,
  onRetry,
}: LiveClassMeetingProps) {
  const sdkRef = useRef<ZoomSdk | null>(null);
  const onConnectedRef = useRef(onConnected);
  const onMeetingEndedRef = useRef(onMeetingEnded);
  const [state, setState] = useState<MeetingState>("initializing");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    onConnectedRef.current = onConnected;
    onMeetingEndedRef.current = onMeetingEnded;
  }, [onConnected, onMeetingEnded]);

  useEffect(() => {
    let cancelled = false;
    let connectionReported = false;
    let meetingEnded = false;

    const reportConnected = async () => {
      if (cancelled || connectionReported) return;
      connectionReported = true;
      try {
        await onConnectedRef.current?.();
        if (!cancelled) setState("connected");
      } catch (error) {
        connectionReported = false;
        if (!cancelled) {
          setState("error");
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Zoom connected, but the live class status could not be updated.",
          );
        }
      }
    };

    const reportMeetingEnded = async () => {
      if (cancelled || meetingEnded) return;
      meetingEnded = true;
      try {
        await onMeetingEndedRef.current?.();
        if (!cancelled) setState("ended");
      } catch {
        if (!cancelled) {
          setState("ended");
          setErrorMessage(
            "The Zoom meeting ended, but the class status could not be updated. Refresh the Live Classes page.",
          );
        }
      }
    };

    const fail = (error: unknown, phase: "initialization" | "join") => {
      const code = getZoomErrorCode(error);
      console.error(`[LIVE_CLASS_ZOOM_${phase.toUpperCase()}_FAILED]`, {
        code: code ?? "unknown",
      });
      if (!cancelled) {
        setState("error");
        setErrorMessage(
          phase === "initialization"
            ? `Zoom could not initialize${code ? ` (error ${code})` : ""}. Check your browser permissions and try again.`
            : `Zoom could not join this meeting${code ? ` (error ${code})` : ""}. Check the meeting signature and your connection, then retry.`,
        );
      }
    };

    void (async () => {
      let phase: "initialization" | "join" = "initialization";
      try {
        const { ZoomMtg } = await import("@zoom/meetingsdk");
        if (cancelled) return;
        sdkRef.current = ZoomMtg;
        ZoomMtg.preLoadWasm();
        ZoomMtg.prepareWebSDK();
        ZoomMtg.inMeetingServiceListener("onUserLeave", (event: unknown) => {
          if (role === 1 && hasHostEndedMeeting(event)) {
            void reportMeetingEnded();
          }
        });

        await new Promise<void>((resolve, reject) => {
          // SDK 6.10.5 has no per-role visibility option for whiteboards or native screen sharing.
          ZoomMtg.init({
            leaveUrl: `${window.location.origin}/live-class`,
            patchJsMedia: true,
            showMeetingHeader: false,
            meetingInfo: [],
            disableInvite: role === 0,
            disableCallOut: role === 0,
            disableRecord: role === 0,
            isSupportBreakout: role === 1,
            success: resolve,
            error: reject,
          });
        });
        if (cancelled) return;

        phase = "join";
        setState("joining");
        await new Promise<void>((resolve, reject) => {
          ZoomMtg.join({
            signature,
            meetingNumber,
            passWord: password,
            userName,
            ...(role === 1 && zakToken ? { zak: zakToken } : {}),
            success: resolve,
            error: reject,
          });
        });
        if (!cancelled) await reportConnected();
      } catch (error) {
        fail(error, phase);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    meetingNumber,
    password,
    role,
    signature,
    userName,
    zakToken,
  ]);

  async function retry() {
    if (sdkRef.current) {
      try {
        await sdkRef.current.leaveMeeting({ confirm: false });
      } catch {
        console.error("[LIVE_CLASS_ZOOM_RETRY_CLEANUP_FAILED]");
      }
    }
    onRetry?.();
  }

  return (
    <section className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-3 p-3 sm:p-5">
      <header className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div>
          <h1 className="font-semibold">Live Class</h1>
          <p className="text-sm text-muted-foreground">
            {state === "initializing" && "Preparing Zoom..."}
            {state === "joining" && "Connecting to the meeting..."}
            {state === "connected" && "Connected to the Zoom meeting"}
            {state === "ended" && "The Zoom meeting has ended"}
            {state === "error" && "Unable to connect to Zoom"}
          </p>
        </div>
        {(state === "initializing" || state === "joining") && (
          <Loader2 className="size-5 animate-spin text-primary" aria-label="Connecting" />
        )}
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <p>{errorMessage}</p>
          {state === "error" && onRetry && (
            <Button type="button" variant="outline" onClick={() => void retry()}>
              <RotateCcw className="size-4" />
              Retry
            </Button>
          )}
        </div>
      )}

      <div id="zmmtg-root" className="min-h-[70vh] w-full flex-1 overflow-hidden" />
    </section>
  );
}
