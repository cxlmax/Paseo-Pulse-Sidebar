import { createContext, createRef, useContext, useEffect, useMemo, useRef } from "react";
import { Animated, StyleSheet, View, type ViewStyle } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { durationScale, observeMotion, useNativeProgress } from "./activity";
import { motionTrack, type MotionTrack } from "./host-motion";
import type { HostEffect } from "./preferences";
import { ecgWidth } from "./running-ecg";
import type { RunningTheme } from "./running-indicator";

export const HostEffectContext = createContext<HostEffect>("orbit");

const effects: Record<
  HostEffect,
  { color: string; period?: number; background?: "wave" | "sprockets" }
> = {
  orbit: { color: "#c6b2ff", period: 3700 },
  pages: { color: "#ffc375", period: 1950 },
  equalizer: { color: "#7ce0c1" },
  bubbles: { color: "#7ecbff", background: "wave" },
  hearts: { color: "#ff9bc4" },
  sprouts: { color: "#b9e68b" },
  paws: { color: "#ffdaaa" },
  film: { color: "#aab9ff", background: "sprockets" },
  flames: { color: "#ff9776" },
};
const orbitLine = {
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 20">
    <ellipse cx="30" cy="10" rx="22" ry="6" fill="none" stroke="currentColor" stroke-width="1"/>
  </svg>`,
};

function linear(phase: number) {
  return phase;
}

function glyph(shape: string, viewBox = "-8 -8 16 16") {
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="currentColor" stroke-linecap="round">${shape}</svg>`,
  };
}

function paw(angle: number) {
  return glyph(`<g transform="rotate(${angle})">
    <path d="M-3.8 2Q0-4.9 3.8 2C6 6 2 5 0 4-2 5-6 6-3.8 2Z"/>
    <circle cx="-4.6" cy="-1.5" r="1.3"/><circle cx="-1.7" cy="-4.1" r="1.38"/>
    <circle cx="1.7" cy="-4.1" r="1.38"/><circle cx="4.6" cy="-1.5" r="1.3"/>
  </g>`);
}

const bubble = glyph(
  `<circle r="3.95" fill-opacity=".22" stroke="currentColor" stroke-width="1.35"/>
  <circle cx="-1.1" cy="-1.2" r="1.1" fill="#fff4fc"/>`,
  "-5 -5 10 10",
);
const heart = glyph(
  `<path d="M-5-3H-4V-4.6H-1.6V-3H1.6V-4.6H4V-3H5V.2H3.7V1.6H2.2V3H.8V4.5H-.8V3H-2.2V1.6H-3.7V.2H-5Z"/>
  <rect x="-3.5" y="-3" width="1.75" height="1.5" rx=".3" fill="#fff9f0"/>`,
  "-5.5 -5.5 11 11",
);
const sprout = glyph(`<path d="M0 7Q1 2 0-1" stroke="currentColor" stroke-width="1.7" fill="none"/>
  <path d="M0 0Q-7 1-7-6-1-7 0 0ZM0 0Q.4-8 7-8 7-1 0 0Z"/>`);
const paws = [paw(83), paw(57)];
const picture = glyph(
  `<path d="M1 7 4 3 7 6 9 4 11 7Z"/><circle cx="8.5" cy="2" r="1.05"/>`,
  "0 0 12 8",
);
const flame = glyph(
  `<path fill-rule="evenodd" d="M0-7.5C3-5.5 3-1.5 2-.5Q4-1.5 4-3.5C8 2.5 5.5 7.5 0 7.5-6 7.5-8 1.5-4-2.5Q-4-.5-2.6.5C-3.8-3.5 0-3.5 0-7.5ZM0 .5Q3 3.5 2 6.5Q-2 8-2.3 5.5Z"/>`,
);
const wave = glyph(
  `<path d="M0 10q4-2 8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0" fill="none" stroke="currentColor" stroke-width="1.3"/>`,
  "0 7.5 64 5",
);
const sprockets = glyph(
  Array.from(
    { length: 21 },
    (_, index) =>
      `<path d="M${index * 5} 1h2.6v1.65H${index * 5}ZM${index * 5} 13.4h2.6v1.65H${index * 5}Z"/>`,
  ).join(""),
  "0 0 105 16",
);

function markerShape(effect: HostEffect, pitch: number, slot: number, color: string): ViewStyle {
  if (effect === "orbit") {
    const diameter = Math.min(6, pitch);
    return {
      position: "absolute",
      left: (ecgWidth - diameter) / 2,
      top: (20 - diameter) / 2,
      width: diameter,
      height: diameter,
      borderRadius: diameter / 2,
      backgroundColor: color,
    };
  }
  if (effect === "pages" || effect === "equalizer") {
    const page = effect === "pages";
    const width = Math.min(page ? 9 : 5, pitch * 0.75);
    return {
      width,
      height: page ? 13 : 17,
      marginHorizontal: width / 6,
      borderRadius: page ? 1.5 : 3,
      backgroundColor: color,
    };
  }
  if (effect === "sprouts" || effect === "flames") {
    return { position: "absolute", bottom: 2, transformOrigin: "50% 95%" };
  }
  if (effect === "paws") return { top: slot % 2 === 0 ? 2.2 : -2.2 };
  if (effect === "bubbles") return { top: 3 };
  if (effect === "hearts") return { top: 2.5 };
  return {};
}

interface HostRunningProps {
  count: number;
  scope: "host" | "project";
  theme: RunningTheme;
}

export function HostRunning({ count, scope, theme }: HostRunningProps) {
  const effect = useContext(HostEffectContext);
  const viewport = useRef<View>(null);
  const { period = 1800, background } = effects[effect];
  const duration = period * durationScale[theme.sweepRate];
  const nativeDuration = theme.motion === "android" ? duration : 0;
  const progress = useNativeProgress(nativeDuration, linear);
  const color = theme.notebook ? effects[effect].color : theme.colors.accent;
  const paper = theme.colors.surface0;
  const size = Math.min(count, 12);
  const web = theme.motion === "web" && duration > 0;
  const pitch = Math.min(effect === "film" ? 15 : 16, ecgWidth / size);
  const scene = useMemo(() => {
    const clock = nativeDuration ? progress : null;
    const tracks: { ref: React.RefObject<View | null>; frames: Keyframe[] }[] = [];
    function animate(track: MotionTrack, slot: number, shape: ViewStyle) {
      const ref = createRef<View>();
      const { frames, style } = motionTrack(track, slot, size, clock, web);
      if (web) tracks.push({ ref, frames });
      return { ref, style: [shape, style] };
    }
    const backdrop = background ? animate(background, 0, styles.ribbon) : null;
    const marks = Array.from({ length: size }, (_, slot) => {
      const shape = markerShape(effect, pitch, slot, color);
      const shadow =
        effect === "hearts"
          ? animate("shadow", slot, { ...styles.shadow, backgroundColor: color })
          : null;
      return { key: `${effect}-${slot}`, ...animate(effect, slot, shape), shadow };
    });
    return {
      marks,
      backdrop,
      tracks,
      film: { ...styles.film, width: pitch * size, backgroundColor: color },
      cell: { ...styles.cell, width: pitch },
      soil: { ...styles.soil, backgroundColor: color },
      negative: { ...styles.negative, backgroundColor: paper },
      ink: { ...styles.ink, borderColor: paper },
    };
  }, [effect, background, size, pitch, nativeDuration, progress, color, paper, web]);
  useEffect(() => {
    if (!web) return;
    return observeMotion(
      viewport.current,
      duration,
      ...scene.tracks.map(({ ref, frames }) => ({ target: ref.current, frames })),
    );
  }, [web, duration, scene]);

  const simple = effect === "orbit" || effect === "pages" || effect === "equalizer";
  return (
    <View
      ref={viewport}
      pointerEvents="none"
      aria-hidden
      style={styles.chart}
      testID={`plan-a-${scope}-${effect}`}
    >
      {effect === "orbit" ? (
        <View style={styles.track}>
          <Icon icon={orbitLine} size={ecgWidth} color={color} />
        </View>
      ) : null}
      {scene.backdrop && effect === "bubbles" ? (
        <View style={styles.water}>
          <Animated.View ref={scene.backdrop.ref} style={scene.backdrop.style}>
            <Icon icon={wave} size={64} color={color} />
          </Animated.View>
        </View>
      ) : null}
      {scene.backdrop && effect === "film" ? (
        <View style={scene.film}>
          <Animated.View ref={scene.backdrop.ref} style={scene.backdrop.style}>
            <Icon icon={sprockets} size={105} color={paper} />
          </Animated.View>
        </View>
      ) : null}
      {scene.marks.map(({ key, ref, style, shadow }, slot) => {
        if (simple)
          return (
            <Animated.View key={key} ref={ref} style={style} testID="plan-a-host-effect-mark">
              {effect === "orbit" ? <View style={styles.glint} /> : null}
              {effect === "pages" ? <View style={scene.ink} /> : null}
            </Animated.View>
          );
        return (
          <View key={key} style={scene.cell}>
            {shadow ? <Animated.View ref={shadow.ref} style={shadow.style} /> : null}
            {effect === "sprouts" ? <View style={scene.soil} /> : null}
            {effect === "film" ? <View style={scene.negative} /> : null}
            <Animated.View ref={ref} style={style} testID="plan-a-host-effect-mark">
              {effect === "bubbles" ? (
                <Icon icon={bubble} size={Math.min(10, pitch * 0.8)} color={color} />
              ) : null}
              {effect === "hearts" ? (
                <Icon icon={heart} size={Math.min(11, pitch)} color={color} />
              ) : null}
              {effect === "sprouts" ? <Icon icon={sprout} size={pitch} color={color} /> : null}
              {effect === "paws" ? <Icon icon={paws[slot % 2]} size={pitch} color={color} /> : null}
              {effect === "film" ? <Icon icon={picture} size={pitch * 0.8} color={color} /> : null}
              {effect === "flames" ? <Icon icon={flame} size={pitch} color={color} /> : null}
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: {
    width: ecgWidth,
    height: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  track: { opacity: 0.4 },
  cell: { height: 20, alignItems: "center", justifyContent: "center" },
  shadow: { position: "absolute", bottom: 1, width: "50%", height: 1.1, borderRadius: 1 },
  soil: {
    position: "absolute",
    bottom: 2,
    width: "40%",
    height: 1.35,
    borderRadius: 1,
    opacity: 0.58,
  },
  negative: { position: "absolute", width: "80%", height: 9, borderRadius: 1 },
  water: {
    position: "absolute",
    width: 48,
    height: 5,
    bottom: 0.5,
    overflow: "hidden",
    opacity: 0.57,
  },
  film: { position: "absolute", height: 16, borderRadius: 2, overflow: "hidden", opacity: 0.86 },
  ribbon: { height: "100%", justifyContent: "center", alignItems: "flex-start" },
  glint: {
    position: "absolute",
    left: "18%",
    top: "16%",
    width: "32%",
    height: "30%",
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  ink: {
    position: "absolute",
    left: "18%",
    right: "18%",
    top: 4,
    height: 5,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
});
