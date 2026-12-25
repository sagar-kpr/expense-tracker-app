import Svg, { Circle, Path } from "react-native-svg";

/** Centre lines of the app icon, so the mark can also be drawn as a moving line. */
export const LOGO = {
  viewBox: "88 102 226 226",
  frame: "M218 126 H146 Q112 126 112 160 V239 Q112 273 146 273 H220",
  bar: "M112 196 H186",
  tail: "M289 297 V214 Q289 196 271 196 H204",
  stroke: 32,
} as const;

export default function Logo({ size = 40, color, accent, background }: { size?: number; color: string; accent: string; background: string }) {
  return (
    <Svg height={size} viewBox={LOGO.viewBox} width={size}>
      <Path d={LOGO.frame} fill="none" stroke={color} strokeLinecap="round" strokeWidth={LOGO.stroke} />
      <Path d={LOGO.bar} fill="none" stroke={color} strokeWidth={LOGO.stroke} />
      <Circle cx={204} cy={196} fill={background} r={23} />
      <Path d={LOGO.tail} fill="none" stroke={accent} strokeLinecap="round" strokeWidth={LOGO.stroke} />
    </Svg>
  );
}
