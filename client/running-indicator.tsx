import { Fragment, useEffect, useMemo, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import type { PluginTheme } from "@getpaseo/plugin";
import { durationScale, observeMotion, useNativeProgress, type SidebarMotion } from "./activity";
import { HostRunning } from "./host-running";
import type { Appearance } from "./preferences";
import { ecgWidth, RunningEcg } from "./running-ecg";

export interface RunningTheme {
  colors: PluginTheme["colors"];
  notebook?: boolean;
  motion: SidebarMotion;
  sweepRate: Appearance["sweepRate"];
  cradleThreshold: Appearance["cradleThreshold"];
}

interface RunningIndicatorProps {
  count: number;
  scope: "host" | "section" | "project";
  theme: RunningTheme;
}

const cordLength = 13;
const phases = Array.from({ length: 49 }, (_, step) => step / 48);
const linear = (phase: number) => phase;

function swing(direction: 1 | -1) {
  const angles = phases.map((phase) => {
    const angle = Math.round(4500 * Math.sin(phase * 2 * Math.PI)) / 100;
    return `${direction * Math.max(0, direction * angle)}deg`;
  });
  return {
    web: angles.map((angle) => ({ transform: `rotate(${angle})` })),
    native: { inputRange: phases, outputRange: angles },
  };
}

const leftSwing = swing(1);
const rightSwing = swing(-1);

function NewtonCradle({ count, scope, theme }: RunningIndicatorProps) {
  const { motion, sweepRate, colors } = theme;
  const color = colors.accent;
  const rack = useRef<View>(null);
  const left = useRef<View>(null);
  const right = useRef<View>(null);
  const duration = 1600 * durationScale[sweepRate];
  useEffect(() => {
    if (motion !== "web" || !duration) return;
    return observeMotion(
      rack.current,
      duration,
      { target: left.current, frames: leftSwing.web },
      { target: right.current, frames: rightSwing.web },
    );
  }, [motion, duration]);

  const nativeDuration = motion === "android" ? duration : 0;
  const progress = useNativeProgress(nativeDuration, linear);
  const pivots = useMemo(() => {
    if (!nativeDuration) return [styles.pivot, styles.pivot];
    return [leftSwing, rightSwing].map((track) => [
      styles.pivot,
      { transform: [{ rotate: progress.interpolate(track.native) }] },
    ]);
  }, [nativeDuration, progress]);

  const diameter = Math.min(8, (ecgWidth - 20) / count);
  const parts = useMemo(
    () => ({
      rail: { ...styles.rail, backgroundColor: color },
      cord: { ...styles.cord, backgroundColor: color },
      ball: {
        width: diameter,
        height: diameter,
        borderRadius: diameter / 2,
        marginTop: cordLength - diameter / 2,
        backgroundColor: color,
      },
    }),
    [color, diameter],
  );
  const pendulum = (
    <View style={styles.pendulum}>
      <View style={parts.cord} />
      <View testID="plan-a-cradle-ball" style={parts.ball}>
        <View style={styles.glint} />
      </View>
    </View>
  );
  return (
    <View
      ref={rack}
      pointerEvents="none"
      aria-hidden
      style={styles.chart}
      testID={`plan-a-${scope}-cradle`}
    >
      <View style={styles.rack}>
        <View style={parts.rail} />
        <Animated.View ref={left} style={pivots[0]} testID="plan-a-cradle-left">
          {pendulum}
        </Animated.View>
        {Array.from({ length: count - 2 }, (_, slot) => (
          <Fragment key={slot}>{pendulum}</Fragment>
        ))}
        <Animated.View ref={right} style={pivots[1]} testID="plan-a-cradle-right">
          {pendulum}
        </Animated.View>
      </View>
    </View>
  );
}

export function RunningIndicator(props: RunningIndicatorProps) {
  const { count, scope, theme } = props;
  if (!count) return null;
  const threshold = theme.cradleThreshold;
  if (threshold !== "off" && count >= Number(threshold)) {
    if (scope === "section") return <NewtonCradle {...props} />;
    return <HostRunning count={count} scope={scope} theme={theme} />;
  }
  return (
    <RunningEcg
      color={theme.colors.accent}
      motion={theme.motion}
      rate={theme.sweepRate}
      testID={`plan-a-${scope}-ecg`}
    />
  );
}

const styles = StyleSheet.create({
  chart: { width: ecgWidth, height: 20, alignItems: "center", overflow: "hidden" },
  rack: { flexDirection: "row", marginTop: 2 },
  rail: { position: "absolute", left: -2, right: -2, top: -1, height: 1.5, borderRadius: 1 },
  pivot: { transformOrigin: "50% 0%" },
  pendulum: { alignItems: "center" },
  cord: { position: "absolute", top: 0, width: 1, height: cordLength, opacity: 0.65 },
  glint: {
    position: "absolute",
    left: "20%",
    top: "16%",
    width: "32%",
    height: "28%",
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.8)",
  },
});
