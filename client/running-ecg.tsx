import { useEffect, useMemo, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { durationScale, observeMotion, useNativeProgress, type SidebarMotion } from "./activity";
import type { MotionRate } from "./preferences";

const height = 20;
const stretch = 3;
export const ecgWidth = 20 * stretch;
const trail = 10 * stretch;
const start = -2 * stretch;
const end = ecgWidth + trail;
const points = [
  [1, 10],
  [4, 10],
  [5.5, 8],
  [7, 12],
  [9, 3],
  [11.5, 16],
  [13.5, 10],
  [15, 10],
  [16.5, 8.5],
  [18, 10],
  [19, 10],
].map(([left, top]) => [left * stretch, top]);
const waveform = {
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ecgWidth} ${height}">
    <polyline points="${points.join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
};
const scan = [[start, 10], ...points, [end, 10]].map(([left, top]) => ({
  left,
  top,
  offset: (left - start) / (end - start),
}));
const tipFrames = scan.map(({ left, top, offset }) => ({
  transform: `translate(${left}px, ${top}px)`,
  offset,
}));
const trailFrames = [start, end].map((left) => ({
  clipPath: `inset(0px ${ecgWidth - left}px 0px ${left - trail}px)`,
}));
const linear = (progress: number) => progress;

interface ScanProps {
  color: string;
  duration: number;
}

function Waveform({ color }: { color: string }) {
  return (
    <View style={styles.waveform}>
      <Icon icon={waveform} size={ecgWidth} color={color} />
    </View>
  );
}

function WebScan({ color, duration }: ScanProps) {
  const viewport = useRef<View>(null);
  const line = useRef<View>(null);
  const tip = useRef<View>(null);
  const tipStyle = useMemo(() => ({ ...styles.tip, backgroundColor: color }), [color]);
  useEffect(
    () =>
      observeMotion(
        viewport.current,
        duration,
        { target: line.current, frames: trailFrames },
        { target: tip.current, frames: tipFrames },
      ),
    [duration],
  );
  return (
    <View ref={viewport} style={StyleSheet.absoluteFill}>
      <View ref={line} style={StyleSheet.absoluteFill} testID="plan-a-ecg-trail">
        <Waveform color={color} />
      </View>
      <View ref={tip} style={tipStyle} testID="plan-a-ecg-tip" />
    </View>
  );
}

function AndroidScan({ color, duration }: ScanProps) {
  const progress = useNativeProgress(duration, linear);
  const { windowStyle, lineStyle, tipStyle } = useMemo(() => {
    const horizontal = (from: number, to: number) =>
      progress.interpolate({
        inputRange: [0, 1],
        outputRange: [from, to],
      });
    const vertical = progress.interpolate({
      inputRange: scan.map(({ offset }) => offset),
      outputRange: scan.map(({ top }) => top),
    });
    return {
      windowStyle: {
        ...styles.window,
        transform: [{ translateX: horizontal(start - trail, ecgWidth) }],
      },
      lineStyle: {
        width: ecgWidth,
        transform: [{ translateX: horizontal(trail - start, -ecgWidth) }],
      },
      tipStyle: {
        ...styles.tip,
        backgroundColor: color,
        transform: [{ translateX: horizontal(start, end) }, { translateY: vertical }],
      },
    };
  }, [color, progress]);
  return (
    <>
      <Animated.View style={windowStyle} testID="plan-a-ecg-trail">
        <Animated.View style={lineStyle}>
          <Waveform color={color} />
        </Animated.View>
      </Animated.View>
      <Animated.View style={tipStyle} testID="plan-a-ecg-tip" />
    </>
  );
}

export function RunningEcg({
  color,
  motion,
  rate,
  testID,
}: {
  color: string;
  motion: SidebarMotion;
  rate: MotionRate;
  testID: string;
}) {
  const duration = 1600 * durationScale[rate];
  const animate = motion && duration > 0;
  return (
    <View pointerEvents="none" aria-hidden style={styles.chart} testID={testID}>
      <View style={animate ? styles.track : undefined}>
        <Waveform color={color} />
      </View>
      {animate && motion === "web" ? <WebScan color={color} duration={duration} /> : null}
      {animate && motion === "android" ? <AndroidScan color={color} duration={duration} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { width: ecgWidth, height, overflow: "hidden" },
  waveform: { width: ecgWidth, height, justifyContent: "center" },
  track: { opacity: 0.46 },
  window: { position: "absolute", left: 0, top: 0, width: trail, height, overflow: "hidden" },
  tip: { position: "absolute", left: -2, top: -2, width: 4, height: 4, borderRadius: 2 },
});
