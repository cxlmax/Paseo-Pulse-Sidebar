import type { Animated, ViewStyle } from "react-native";
import type { HostEffect } from "./preferences";

const phases = Array.from({ length: 61 }, (_, step) => step / 60);
const turn = 2 * Math.PI;
export type MotionTrack = HostEffect | "sprockets" | "wave" | "shadow";

interface Curves {
  horizontal?: number[];
  vertical?: number[];
  scale?: number[];
  height?: number[];
  lean?: number[];
  flip?: number[];
  opacity?: number[];
}

function curves(track: MotionTrack, slot: number, count: number, steps: number[]): Curves {
  if (track === "orbit") {
    const angles = steps.map((phase) => {
      const angle = (phase + slot / count + 0.07) * turn;
      return angle + 0.24 * Math.sin(2 * angle);
    });
    return {
      horizontal: angles.map((angle) => 22 * Math.cos(angle)),
      vertical: angles.map((angle) => 6 * Math.sin(angle)),
    };
  }
  if (track === "pages") {
    const flip = steps.map((phase) => {
      const page = (phase + 1 - (slot / count) * 0.68) * 2;
      const fraction = Math.min(1, (page % 1) * 1.8);
      const eased = (1 - Math.cos(fraction * Math.PI)) / 2;
      return -180 * (Math.floor(page) + eased);
    });
    return { flip };
  }
  if (track === "equalizer") {
    const height = steps.map((phase) => {
      const angle = (phase + slot * 0.383) * turn;
      return 0.64 + 0.24 * Math.sin(2 * angle) + 0.12 * Math.sin(3 * angle + slot);
    });
    return { height };
  }
  if (track === "sprockets") {
    const horizontal = steps.map((phase) => {
      const frame = phase * 3;
      const advance = (1 - Math.cos(Math.min(1, (frame % 1) * 1.5) * Math.PI)) / 2;
      return -15 * (Math.floor(frame) + advance);
    });
    return { horizontal };
  }
  if (track === "wave") return { horizontal: steps.map((phase) => -16 * phase) };

  const angles = steps.map((phase) => (phase - slot / count) * turn);
  switch (track) {
    case "bubbles": {
      const lift = angles.map((angle) => (1 - Math.cos(angle)) / 2);
      return {
        horizontal: angles.map((angle) => Math.min(1.6, 6 / count) * Math.sin(angle)),
        vertical: lift.map((amount) => -7.8 * amount),
        scale: lift.map((amount) => 0.65 + 0.35 * amount),
      };
    }
    case "hearts":
    case "shadow": {
      const lift = angles.map((angle) => Math.max(0, Math.sin(angle)) ** 1.45);
      return track === "hearts"
        ? { vertical: lift.map((amount) => -6.65 * amount) }
        : { opacity: lift.map((amount) => 0.36 - 0.23 * amount) };
    }
    case "sprouts":
      return {
        lean: angles.map((angle) => 14 * Math.sin(angle)),
        scale: angles.map((angle) => 0.84 + 0.15 * Math.cos(angle)),
      };
    case "paws": {
      const weights = angles.map((angle) => ((1 + Math.cos(angle - 0.13 * turn)) / 2) ** 2.15);
      return {
        vertical: weights.map((weight) => 0.6 * weight),
        scale: weights.map((weight) => 0.76 + 0.28 * weight),
        opacity: weights.map((weight) => 0.46 + 0.54 * weight),
      };
    }
    case "film":
      return { opacity: angles.map((angle) => 0.68 + 0.32 * Math.cos(angle)) };
    case "flames":
      return {
        lean: angles.map((angle) => 6 * Math.sin(2 * angle)),
        height: angles.map(
          (angle) => 0.86 + 0.12 * Math.sin(2 * angle) + 0.055 * Math.sin(3 * angle + 0.2),
        ),
      };
  }
}

function markerStyle(
  { horizontal, vertical, scale, height, lean, flip, opacity }: Curves,
  clock: Animated.Value | null,
) {
  const sample = (outputRange: number[]) =>
    clock ? clock.interpolate<number>({ inputRange: phases, outputRange }) : outputRange[0];
  const rotation = (degrees: number[]) =>
    clock
      ? clock.interpolate<string>({
          inputRange: phases,
          outputRange: degrees.map((angle) => `${angle}deg`),
        })
      : `${degrees[0]}deg`;
  const style: Animated.WithAnimatedValue<ViewStyle> = {};
  const transform = [];
  if (horizontal) transform.push({ translateX: sample(horizontal) });
  if (vertical) transform.push({ translateY: sample(vertical) });
  if (scale) transform.push({ scale: sample(scale) });
  if (height) transform.push({ scaleY: sample(height) });
  if (lean) transform.push({ rotate: rotation(lean) });
  if (flip) transform.push({ perspective: 38 }, { rotateX: clock ? rotation(flip) : "0deg" });
  if (transform.length) style.transform = transform;
  if (opacity) style.opacity = sample(opacity);
  return style;
}

function keyframes({
  horizontal,
  vertical,
  scale,
  height,
  lean,
  flip,
  opacity,
}: Curves): Keyframe[] {
  return phases.map((_, index) => {
    const operations = [];
    if (horizontal) operations.push(`translateX(${horizontal[index]}px)`);
    if (vertical) operations.push(`translateY(${vertical[index]}px)`);
    if (scale) operations.push(`scale(${scale[index]})`);
    if (height) operations.push(`scaleY(${height[index]})`);
    if (lean) operations.push(`rotate(${lean[index]}deg)`);
    if (flip) operations.push(`perspective(38px) rotateX(${flip[index]}deg)`);
    const frame: Keyframe = {};
    if (operations.length) frame.transform = operations.join(" ");
    if (opacity) frame.opacity = opacity[index];
    return frame;
  });
}

export function motionTrack(
  track: MotionTrack,
  slot: number,
  count: number,
  clock: Animated.Value | null,
  web: boolean,
) {
  const samples = curves(track, slot, count, web || clock ? phases : [0]);
  return { style: markerStyle(samples, clock), frames: web ? keyframes(samples) : [] };
}
