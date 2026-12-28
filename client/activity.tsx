import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  processColor,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";
import type { PluginAgentSnapshot, PluginTheme, WorkspaceIndicator } from "@getpaseo/plugin";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import type { MotionRate } from "./preferences";

export function agentIndicator(
  agent: Pick<
    PluginAgentSnapshot,
    "requiresAttention" | "attentionReason" | "status" | "backgroundWork"
  >,
): Exclude<WorkspaceIndicator, "waiting"> {
  if (agent.attentionReason === "permission") return "needs_input";
  if (agent.requiresAttention && agent.attentionReason === "error") return "failed";
  if (
    agent.status === "running" ||
    agent.status === "initializing" ||
    (agent.backgroundWork?.count ?? 0) > 0
  )
    return "running";
  return agent.requiresAttention && agent.attentionReason === "finished" ? "attention" : "done";
}

export function isDarkSurface(color: string, fallback: boolean): boolean {
  const hex = /^#([\da-f]{6})(?:[\da-f]{2})?$/i.exec(color)?.[1];
  const short = /^#([\da-f]{3})(?:[\da-f])?$/i.exec(color)?.[1];
  const rgb = hex ?? (short ? [...short].map((digit) => digit.repeat(2)).join("") : null);
  if (!rgb) return fallback;
  const [red, green, blue] = [0, 2, 4].map((start) => parseInt(rgb.slice(start, start + 2), 16));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue < 128;
}

export type SidebarMotion = "web" | "android" | null;

export function useSidebarMotion(
  platform: PluginSidebarViewProps["layout"]["platform"],
): SidebarMotion {
  const [reduced, setReduced] = useState(true);
  const [active, setActive] = useState(() => AppState.currentState === "active");
  useEffect(() => {
    if (platform === "ios") return;
    let subscribed = true;
    let receivedPreference = false;
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      receivedPreference = true;
      setReduced(value);
    });
    const app = AppState.addEventListener("change", (state) => setActive(state === "active"));
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (subscribed && !receivedPreference) setReduced(value);
        return undefined;
      },
      () => undefined,
    );
    return () => {
      subscribed = false;
      motion?.remove();
      app.remove();
    };
  }, [platform]);
  return platform !== "ios" && active && !reduced ? platform : null;
}

const sweepTiming = { duration: 2800, travel: 0.75, steps: 84 };
const androidSweepTiming = { duration: 3600, steps: 108, travelSteps: 96 };
const androidSweepStops = [
  ["0%", "00"],
  ["22%", "0d"],
  ["50%", "2e"],
  ["63%", "35"],
  ["82%", "10"],
  ["100%", "00"],
] as const;
const flashTiming = {
  duration: 2400,
  riseEnd: 1 / 12,
  holdEnd: 1 / 4,
  fadeEnd: 1 / 2,
  riseSteps: 6,
  fadeSteps: 18,
};
const sweepStart = `${-sweepTiming.travel * 100}%` as const;
const sweepEnd = `${sweepTiming.travel * 100}%` as const;
const sweepFrames = [
  { transform: `translateX(${sweepStart})`, easing: `steps(${sweepTiming.steps})` },
  { transform: `translateX(${sweepEnd})` },
];
const flashFrames = [
  { opacity: 0, offset: 0, easing: `steps(${flashTiming.riseSteps})` },
  { opacity: 1, offset: flashTiming.riseEnd },
  { opacity: 1, offset: flashTiming.holdEnd, easing: `steps(${flashTiming.fadeSteps})` },
  { opacity: 0, offset: flashTiming.fadeEnd },
  { opacity: 0, offset: 1 },
];

export function observeMotion(
  viewport: View | null,
  duration: number,
  ...tracks: { target: View | null; frames: Keyframe[] }[]
) {
  if (!viewport || typeof Element === "undefined" || !(viewport instanceof Element)) return;
  const timing = { duration, iterations: Infinity };
  const animations: Animation[] = [];
  const start = () => {
    if (animations.length) return;
    for (const { target, frames } of tracks) {
      if (target instanceof Element && typeof target.animate === "function") {
        animations.push(target.animate(frames, timing));
      }
    }
  };
  const stop = () => {
    for (const animation of animations) animation.cancel();
    animations.length = 0;
  };
  if (typeof IntersectionObserver === "undefined") {
    start();
    return stop;
  }
  let observing = true;
  const observer = new IntersectionObserver(([entry]) => {
    if (!observing) return;
    if (entry?.isIntersecting) start();
    else stop();
  });
  observer.observe(viewport);
  return () => {
    observing = false;
    observer.disconnect();
    stop();
  };
}

function stepped(progress: number, steps: number) {
  return Math.floor(progress * steps) / steps;
}

function androidSweepEasing(progress: number) {
  const { steps, travelSteps } = androidSweepTiming;
  return Math.min(1, Math.floor(progress * steps) / travelSteps);
}

function flashEasing(progress: number) {
  const { riseEnd, holdEnd, fadeEnd, riseSteps, fadeSteps } = flashTiming;
  if (progress < riseEnd) return stepped(progress / riseEnd, riseSteps);
  if (progress < holdEnd) return 1;
  if (progress >= fadeEnd) return 0;
  return 1 - stepped((progress - holdEnd) / (fadeEnd - holdEnd), fadeSteps);
}

export function useNativeProgress(duration: number, easing: (progress: number) => number) {
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!duration) return;
    progress.setValue(0);
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration,
        easing,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [duration, easing, progress]);
  return progress;
}

function NativeActivityAnimation({
  duration,
  sweepColor,
  testID,
  children,
}: {
  duration: number;
  sweepColor?: string;
  testID: string;
  children: ReactNode;
}) {
  const running = sweepColor !== undefined;
  const [width, setWidth] = useState(0);
  const measure = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  }, []);
  const ready = !running || width > 0;
  const progress = useNativeProgress(
    ready ? duration : 0,
    running ? androidSweepEasing : flashEasing,
  );
  const bandWidth = Math.min(width * 0.5, 176);
  const bandStyle = useMemo<ViewStyle | undefined>(() => {
    if (sweepColor === undefined || bandWidth === 0) return undefined;
    const color = processColor(sweepColor);
    if (typeof color !== "number") return undefined;
    const rgb = (color & 0xffffff).toString(16).padStart(6, "0");
    return {
      position: "absolute",
      left: 0,
      top: 0,
      bottom: 0,
      width: bandWidth,
      experimental_backgroundImage: `linear-gradient(78deg, ${androidSweepStops
        .map(([position, alpha]) => `#${rgb}${alpha} ${position}`)
        .join(", ")})`,
    };
  }, [bandWidth, sweepColor]);
  const animatedStyle = useMemo(() => {
    if (!running) return { ...StyleSheet.absoluteFillObject, opacity: progress };
    return {
      ...StyleSheet.absoluteFillObject,
      transform: [
        {
          translateX: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [-bandWidth, width],
          }),
        },
      ],
    };
  }, [bandWidth, progress, running, width]);
  return (
    <Animated.View onLayout={running ? measure : undefined} testID={testID} style={animatedStyle}>
      {bandStyle ? <View style={bandStyle} /> : children}
    </Animated.View>
  );
}

export const durationScale = { slow: 1.5, normal: 1, fast: 0.75, off: 0 };

export function ActivityFill({
  running,
  motion: platformMotion,
  rate = "normal",
  colors,
  flashOpacity,
  flashColor = colors.foreground,
}: {
  running: boolean;
  motion: SidebarMotion;
  rate?: MotionRate;
  colors: PluginTheme["colors"];
  flashOpacity: number;
  flashColor?: string;
}) {
  const motion = rate === "off" ? null : platformMotion;
  const sweep = motion === "android" ? androidSweepTiming : sweepTiming;
  const duration = (running ? sweep : flashTiming).duration * durationScale[rate];
  const target = useRef<View>(null);
  useEffect(() => {
    if (motion === "web")
      return observeMotion(target.current, duration, {
        target: target.current,
        frames: running ? sweepFrames : flashFrames,
      });
  }, [motion, running, duration]);

  const tint = running ? colors.accent : colors.statusSuccess;
  const tintStyle = useMemo(
    () => ({ ...StyleSheet.absoluteFillObject, backgroundColor: tint, opacity: 0.09 }),
    [tint],
  );
  const fillStyle = useMemo(
    () => ({
      ...StyleSheet.absoluteFillObject,
      backgroundColor: flashColor,
      opacity: flashOpacity,
    }),
    [flashColor, flashOpacity],
  );
  const bands = useMemo(() => {
    if (motion !== "web" || !running) return [];
    return [26, 31, 36, 41, 46].map((inset) => ({
      position: "absolute" as const,
      top: 0,
      bottom: 0,
      opacity: 0.065,
      borderRadius: 12,
      left: `${inset}%` as const,
      right: `${inset}%` as const,
      backgroundColor: tint,
    }));
  }, [motion, running, tint]);
  const testID = running ? "plan-a-running-sweep" : "plan-a-unread-flash";
  const flash = running ? null : <View style={fillStyle} />;
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      <View style={tintStyle} />
      {motion === "web" ? (
        <View ref={target} testID={testID} style={running ? styles.sweep : styles.flash}>
          {running ? bands.map((band) => <View key={band.left} style={band} />) : flash}
        </View>
      ) : null}
      {motion === "android" ? (
        <NativeActivityAnimation
          key={testID}
          duration={duration}
          testID={testID}
          sweepColor={running ? tint : undefined}
        >
          {flash}
        </NativeActivityAnimation>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sweep: { ...StyleSheet.absoluteFillObject, transform: [{ translateX: sweepStart }] },
  flash: { ...StyleSheet.absoluteFillObject, opacity: 0 },
});
