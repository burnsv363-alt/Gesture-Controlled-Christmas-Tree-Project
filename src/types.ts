export type TreeMode = 'TREE' | 'SCATTER' | 'FOCUS';

export type GestureType =
  | 'NONE'
  | 'FIST'
  | 'OPEN_PALM'
  | 'PINCH'
  | 'VICTORY'
  | 'POINTING'
  | 'THUMBS_UP'
  | 'LOVE';

export type ThemeId = 'classic' | 'aurora' | 'champagne' | 'crimson';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  swatch: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  auroraColorA: string;
  auroraColorB: string;
  floorGlowColor: string;
  foliageColors: [string, string, string];
  lightColors: [string, string, string];
  ornamentColors: [string, string, string];
  starColor: string;
  ribbonColor: string;
  fogColor: string;
  bloomStrength: number;
}

export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export interface HandTrackingFrame {
  detected: boolean;
  gesture: GestureType;
  confidence: number;
  /** Normalized 0..1 palm center X (mirrored to screen space: 0 left, 1 right) */
  palmX: number;
  /** Normalized 0..1 palm center Y (0 top, 1 bottom) */
  palmY: number;
  /** Normalized 0..1 index fingertip X (mirrored) */
  indexX: number;
  /** Normalized 0..1 index fingertip Y */
  indexY: number;
  /** Approximate hand scale in viewport (used for subtle zoom) */
  handSize: number;
  landmarks: HandLandmark[];
}

export interface PhotoCardItem {
  id: string;
  title: string;
  subtitle: string;
  url?: string;
}

export type CameraStatus = 'idle' | 'initializing' | 'ready' | 'denied' | 'error' | 'unavailable';
