import type { PluginSvgIcon } from "@getpaseo/plugin";
import headphonesHost from "./headphones.svg";
import journalHost from "./journal.svg";
import planetHost from "./planet.svg";
import type { HostEffect, HostIcon, HostSticker } from "./preferences";
import arcadeAgent from "./stickers/arcade-agent.svg";
import arcadeHost from "./stickers/arcade-host.svg";
import arcadeProject from "./stickers/arcade-project.svg";
import arcadeWorkspace from "./stickers/arcade-workspace.svg";
import cameraAgent from "./stickers/camera-agent.svg";
import cameraHost from "./stickers/camera-host.svg";
import cameraProject from "./stickers/camera-project.svg";
import cameraWorkspace from "./stickers/camera-workspace.svg";
import campAgent from "./stickers/camp-agent.svg";
import campHost from "./stickers/camp-host.svg";
import campProject from "./stickers/camp-project.svg";
import campWorkspace from "./stickers/camp-workspace.svg";
import catAgent from "./stickers/cat-agent.svg";
import catHost from "./stickers/cat-host.svg";
import catProject from "./stickers/cat-project.svg";
import catWorkspace from "./stickers/cat-workspace.svg";
import sproutAgent from "./stickers/sprout-agent.svg";
import sproutHost from "./stickers/sprout-host.svg";
import sproutProject from "./stickers/sprout-project.svg";
import sproutWorkspace from "./stickers/sprout-workspace.svg";
import whaleAgent from "./stickers/whale-agent.svg";
import whaleHost from "./stickers/whale-host.svg";
import whaleProject from "./stickers/whale-project.svg";
import whaleWorkspace from "./stickers/whale-workspace.svg";

export type HierarchyLevel = "project" | "workspace" | "agent";

export const hostStickers: Partial<Record<HostIcon, PluginSvgIcon>> = {
  Planet: { svg: planetHost },
  Journal: { svg: journalHost },
  Headphones: { svg: headphonesHost },
  Whale: { svg: whaleHost },
  Arcade: { svg: arcadeHost },
  Sprout: { svg: sproutHost },
  Cat: { svg: catHost },
  Camera: { svg: cameraHost },
  Camp: { svg: campHost },
} satisfies Record<HostSticker, PluginSvgIcon>;

interface Ink {
  body: string;
  shadow: string;
  light: string;
  trim: string;
  outline: string;
}

const mint: Ink = {
  body: "#6ddabe",
  shadow: "#319e93",
  light: "#caffea",
  trim: "#ffb568",
  outline: "#27283f",
};
const violet: Ink = {
  body: "#aa91ff",
  shadow: "#755bcc",
  light: "#e2d5ff",
  trim: "#ffad9c",
  outline: "#33284e",
};
const apricot: Ink = {
  body: "#ffb849",
  shadow: "#eb7946",
  light: "#ffe796",
  trim: "#ef7565",
  outline: "#3c293c",
};

function sticker(tilt: number, art: string): PluginSvgIcon {
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g transform="rotate(${tilt} 48 48)">${art}</g>
    </svg>`,
  };
}

const daisy = `<path d="M0-11C5-21 18-14 12-4 24-3 20 12 10 9 12 21-4 22-5 12-15 19-23 6-13 0-23-8-9-20 0-11Z" fill="#fff9e6" stroke="#623642" stroke-width="3.1"/>
  <circle cx="1" cy="1" r="5.3" fill="#ffbb3c" stroke="#94422f" stroke-width="2.4"/>`;
const sparkle = `<path d="M0-18Q4-4 17 0 4 4 0 18-4 4-17 0-4-4 0-18Z" fill="#ffcf59" stroke="#33284e" stroke-width="3.3"/>`;

const folderBack =
  "M10 68 9 26Q9 16 18 16L33 16Q37 16 40 20L45 27 76 27Q85 27 85 36L82 70Q81 78 73 78L20 79Q11 79 10 68Z";
const folderFront =
  "M11 70 15 43Q16 37 23 37L80 36Q90 36 88 45L82 72Q81 79 73 79L19 79Q12 79 11 70Z";

function folder(ink: Ink, contents: string, badge: string) {
  return sticker(
    -6,
    `
    <path d="${folderBack} ${folderFront}" fill="#fff4dc" stroke="#fff4dc" stroke-width="10.6"/>
    <path d="${folderBack}" fill="${ink.shadow}" stroke="${ink.outline}" stroke-width="3.8"/>
    <path d="M16 27Q16 22 21 22H30" stroke="${ink.light}" stroke-width="3.6"/>
    ${contents}
    <path d="${folderFront}" fill="${ink.body}"/>
    <path d="M12 69Q20 74 54 72C76 71 79 67 87 44L82 72Q81 79 73 79H19Q12 79 12 69Z" fill="${ink.shadow}"/>
    <path d="${folderFront}" stroke="${ink.outline}" stroke-width="3.8"/>
    <path d="M21 53 22 47Q22 44 26 44H36M42 44H43" stroke="${ink.light}" stroke-width="3.8"/>
    ${badge}`,
  );
}

const musicFolder = folder(
  mint,
  `<circle cx="62" cy="34" r="21.5" fill="#fff4dc" stroke="#fff4dc" stroke-width="10.6"/>
   <circle cx="62" cy="34" r="21.5" fill="#3c3b5c" stroke="#27283f" stroke-width="3.6"/>
   <path d="M49 26Q52 20 60 19M72 23 75 27" stroke="#8788af" stroke-width="3.5"/>
   <circle cx="62" cy="34" r="9" fill="#ffac68" stroke="#27283f" stroke-width="3"/>
   <circle cx="62" cy="34" r="3.2" fill="#27283f"/>`,
  `<path d="M45 59 46 41 70 38 68 62C67 71 51 70 53 62Q55 56 62 57L63 47 52 49 51 64C50 74 33 73 35 64Q37 58 45 59Z" fill="#ffb568" stroke="#27283f" stroke-width="3.3"/>
   <path d="M40 64 43 63M58 62 60 61" stroke="#fff1bb" stroke-width="2.2"/>`,
);
const starFolder = folder(
  violet,
  `<path d="M29 38 29 32Q29 27 34 27L69 18Q75 17 76 23L79 39Z" fill="#fff4dc" stroke="#fff4dc" stroke-width="10"/>
   <path d="M29 38 29 32Q29 27 34 27L69 18Q75 17 76 23L79 39Z" fill="#ffad9c" stroke="#33284e" stroke-width="3.5"/>
   <path d="M44 32 68 26" stroke="#ffe9bc" stroke-width="3.6"/>`,
  `<g transform="translate(54 57) rotate(13)">${sparkle}</g>
   <path d="M71 43 72 52M67 48 76 47" stroke="#fff1c7" stroke-width="3.6"/>
   <circle cx="32" cy="63" r="3.2" fill="#fff5d8"/>`,
);
const flowerFolder = folder(
  apricot,
  `<g fill="#fff4dc" stroke="#fff4dc" stroke-width="10">
     <path d="M26 38 28 30Q29 26 35 26L72 19Q78 18 79 24L81 39Z"/>
     <path d="M55 23 55 16 69 15 71 37 57 38Z"/>
   </g>
   <path d="M26 38 28 30Q29 26 35 26L72 19Q78 18 79 24L81 39Z" fill="#fff3ce" stroke="#3c293c" stroke-width="3.5"/>
   <path d="M55 23 55 16 69 15 71 37 57 38Z" fill="#80d2a1" stroke="#3c293c" stroke-width="3.1"/>`,
  `<path d="M62 66Q64 53 77 55 76 67 62 66Z" fill="#80d2a1" stroke="#4a443e" stroke-width="2.8"/>
   <g transform="translate(49 56) rotate(-8) scale(.87)">${daisy}</g>`,
);

const panel = "M9 28Q9 17 20 17L76 16Q87 16 87 27L87 69Q87 80 76 80L20 81Q9 81 9 70Z";
const glass = "M16 32Q16 25 23 25L73 24Q80 24 80 31L80 59Q80 65 74 65L23 66Q16 66 16 59Z";

function consoleSticker(ink: Ink, screen: string) {
  return sticker(
    4,
    `
    <path d="${panel}" fill="${ink.body}" stroke="#fff4dc" stroke-width="10.6"/>
    <path d="M10 63Q10 74 23 74L74 73Q85 73 86 62V71Q86 79 75 80L21 81Q9 81 10 70Z" fill="${ink.shadow}"/>
    <path d="${panel}" stroke="${ink.outline}" stroke-width="3.8"/>
    <path d="${glass}" fill="#2c304c" stroke="${ink.outline}" stroke-width="3.3"/>
    <path d="M18 53V32Q18 27 24 27H60Q28 31 18 53Z" fill="#424765"/>
    ${screen}
    <path d="M21 73 37 73" stroke="${ink.light}" stroke-width="3.7"/>
    <circle cx="64" cy="72.5" r="3.2" fill="${ink.trim}" stroke="${ink.outline}" stroke-width="1.9"/>
    <circle cx="75" cy="72.5" r="3.2" fill="${ink.light}" stroke="${ink.outline}" stroke-width="1.9"/>`,
  );
}

const mixer = consoleSticker(
  mint,
  `<path d="M30 32V58M48 32V58M66 31V57" stroke="#caffea" stroke-width="3.8"/>
   <g stroke="#242438" stroke-width="2.8">
     <rect x="22" y="34" width="16" height="11" rx="4" fill="#ffbc76"/>
     <rect x="40" y="46" width="16" height="11" rx="4" fill="#74e6c9"/>
     <rect x="58" y="37" width="16" height="11" rx="4" fill="#ff907a"/>
   </g>
   <path d="M27 38H32M45 50H50M63 41H68" stroke="#fff3d4" stroke-width="2.4"/>`,
);
const starChart = consoleSticker(
  violet,
  `<g transform="rotate(-24 47 45)">
     <circle cx="47" cy="45" r="15.4" fill="#b69bff"/>
     <path d="M33 51Q51 56 60 37C70 58 41 71 33 51Z" fill="#8169cc"/>
     <path d="M33 40C12 40 17 51 47 51 77 51 81 40 61 40" stroke="#ffcb74" stroke-width="4.8"/>
     <path d="M40 37 44 35" stroke="#f7e8ff" stroke-width="3.7"/>
   </g>
   <path d="M25 31 25 39M21 35H29M69 52V59M65 55H73" stroke="#fff2c6" stroke-width="3.1"/>`,
);
const sketchpad = sticker(
  4,
  `
  <g stroke="#fff4dc" fill="#fff4dc" stroke-width="10.6">
    <path d="${panel}"/>
    <path d="M27 18V13M53 18V13" stroke-width="16"/>
  </g>
  <path d="${panel}" fill="#ffb849" stroke="#3c293c" stroke-width="3.8"/>
  <path d="M11 55Q17 76 48 74L85 68Q86 78 76 78L20 79Q11 79 11 69Z" fill="#ef7565"/>
  <path d="M16 27Q16 23 22 23H71L71 59 59 72 21 72Q16 72 16 67Z" fill="#fff4cf" stroke="#60333c" stroke-width="3.2"/>
  <path d="M58 71V59H70" fill="#ffc977" stroke="#60333c" stroke-width="3.2"/>
  <path d="M27 13 27 27M53 13 53 27" stroke="#3c293c" stroke-width="9.5"/>
  <path d="M27 13 27 27M53 13 53 27" stroke="#ef7565" stroke-width="3.8"/>
  <path d="M26 39 52 39M26 51 44 51M26 61H38" stroke="#ba7863" stroke-width="4.2"/>
  <g transform="rotate(32 68 44)">
    <path d="M61 22Q61 17 66 17H70Q75 17 75 22V56L68 68 61 56Z" fill="#79dcc1" stroke="#3c293c" stroke-width="3.5"/>
    <path d="M61 28V22Q61 17 66 17H70Q75 17 75 22V28Z" fill="#fa827b" stroke="#3c293c" stroke-width="3"/>
    <path d="M61 56H75L68 68Z" fill="#ffcb85" stroke="#3c293c" stroke-width="3"/>
    <path d="M66 34V49" stroke="#d0ffe6" stroke-width="3.4"/>
  </g>`,
);

const shell = "M14 53Q14 22 47 22C71 21 82 33 82 53L82 59Q82 83 49 83 14 83 14 59Z";
const visor = "M23 54Q23 39 39 39L57 39Q73 39 73 54L73 58Q73 73 57 73L39 73Q23 73 23 58Z";
const ears = "M18 42Q7 42 7 53V61Q7 70 18 70L22 69V42ZM78 42Q89 42 89 53V61Q89 70 78 70L74 69V42Z";

function robot(ink: Ink, accessory: string) {
  return sticker(
    -4,
    `
    <g fill="#fff4dc" stroke="#fff4dc" stroke-width="10.5">
      <path d="${ears}"/><path d="${shell}"/>
    </g>
    <path d="${ears}" fill="${ink.trim}" stroke="${ink.outline}" stroke-width="3.6"/>
    <path d="${shell}" fill="${ink.body}"/>
    <path d="M16 60Q23 79 51 77 75 76 81 55 84 82 50 82 19 85 16 60Z" fill="${ink.shadow}"/>
    <path d="${shell}" stroke="${ink.outline}" stroke-width="3.8"/>
    <path d="M27 36Q31 30 40 29" stroke="${ink.light}" stroke-width="4.1"/>
    <path d="${visor}" fill="#292a43" stroke="${ink.outline}" stroke-width="3.2"/>
    <path d="M26 56Q26 41 40 41H60Q30 46 26 56Z" fill="#444361"/>
    <path d="M37 51 37 58M59 51V58" stroke="#fff8de" stroke-width="6.3"/>
    <path d="M44 61Q48 66 52 61" stroke="${ink.light}" stroke-width="3"/>
    <path d="M31 62 34 62M62 62H65" stroke="#ff978a" stroke-width="3.9"/>
    ${accessory}`,
  );
}

const headphones =
  "M6 50Q6 40 14 40 22 40 22 49L22 64Q22 73 14 73 6 73 6 64ZM74 49Q74 40 82 40 90 40 90 50L90 64Q90 73 82 73 74 73 74 64Z";
const dj = robot(
  mint,
  `<path d="M12 45C13 22 28 11 48 11S83 22 84 45" stroke="#fff4dc" stroke-width="18"/>
   <path d="M12 45C13 22 28 11 48 11S83 22 84 45" stroke="#27283f" stroke-width="13"/>
   <path d="M12 45C13 22 28 11 48 11S83 22 84 45" stroke="#6ddabe" stroke-width="6.5"/>
   <path d="M25 18Q32 12 43 11" stroke="#caffea" stroke-width="3.3"/>
   <path d="${headphones}" fill="#ffb568" stroke="#fff4dc" stroke-width="9.4"/>
   <path d="${headphones}" fill="#ffb568" stroke="#27283f" stroke-width="3.9"/>
   <path d="M9 61Q15 68 19 58L20 65Q20 71 14 71 8 71 9 61ZM76 62Q82 68 88 59L88 64Q88 71 82 71 76 71 76 62Z" fill="#ef8054"/>
   <path d="M12 53V49Q12 46 15 46M80 53V49Q80 46 83 46" stroke="#ffedb2" stroke-width="3.5"/>`,
);
const explorer = robot(
  violet,
  `<path d="M49 22 49 15" stroke="#33284e" stroke-width="4.7"/>
   <g transform="translate(49 16) scale(.68)">
     <path d="M0-16Q4-4 17 0 4 4 0 18-4 4-17 0-4-4 0-16Z" stroke="#fff4dc" stroke-width="12" fill="#fff4dc"/>
     ${sparkle}
   </g>
   <path d="M66 25 66 35M61 30H71" stroke="#fff1bf" stroke-width="3.7"/>
   <path d="M32 78Q49 84 64 78" stroke="#ffad9c" stroke-width="4"/>`,
);
const florist = robot(
  apricot,
  `<path d="M65 24Q57 10 44 12 46 26 65 24Z" fill="#fff4dc" stroke="#fff4dc" stroke-width="9.7"/>
   <path d="M65 24Q57 10 44 12 46 26 65 24Z" fill="#86d6a3" stroke="#3c293c" stroke-width="3.1"/>
   <g transform="translate(69 26) rotate(16) scale(.87)">
     <circle r="16.5" fill="#fff4dc" stroke="#fff4dc" stroke-width="10"/>
     ${daisy}
   </g>`,
);

function family(project: string, workspace: string, agent: string) {
  return { project: { svg: project }, workspace: { svg: workspace }, agent: { svg: agent } };
}

export const hierarchyStickers = {
  equalizer: { project: musicFolder, workspace: mixer, agent: dj },
  orbit: { project: starFolder, workspace: starChart, agent: explorer },
  pages: { project: flowerFolder, workspace: sketchpad, agent: florist },
  bubbles: family(whaleProject, whaleWorkspace, whaleAgent),
  hearts: family(arcadeProject, arcadeWorkspace, arcadeAgent),
  sprouts: family(sproutProject, sproutWorkspace, sproutAgent),
  paws: family(catProject, catWorkspace, catAgent),
  film: family(cameraProject, cameraWorkspace, cameraAgent),
  flames: family(campProject, campWorkspace, campAgent),
} satisfies Record<HostEffect, Record<HierarchyLevel, PluginSvgIcon>>;
