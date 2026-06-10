export enum RecordingMode {
  WEBCAM = 'WEBCAM',
  SCREEN = 'SCREEN',
  WEBCAM_AND_SCREEN = 'WEBCAM_AND_SCREEN',
}

export enum AspectRatio {
  RATIO_16_9 = '16:9',
  RATIO_9_16 = '9:16',
}

export enum LayoutMode {
  PIP = 'PIP',
  SIDEBAR = 'SIDEBAR',
}

export enum WebcamPosition {
  LEFT = 'LEFT',
  CENTER = 'CENTER',
  RIGHT = 'RIGHT',
}

export const DEFAULT_SCREEN_HEADER_TEXT = 'Clap Money Trading';
export const DEFAULT_SCREEN_DISCLAIMER_TEXT = 'Disclaimer: This recording is for educational purposes only and includes market risk.';
export const DEFAULT_SCREEN_HEADER_FONT_SIZE = 46;
export const DEFAULT_SCREEN_DISCLAIMER_FONT_SIZE = 24;
export const DEFAULT_SCREEN_HEADER_TEXT_COLOR = '#ffffff';
export const DEFAULT_SCREEN_DISCLAIMER_TEXT_COLOR = '#e5e7eb';
export const DEFAULT_SCREEN_HEADER_BACKGROUND_COLOR = '#050a12';
export const DEFAULT_SCREEN_DISCLAIMER_BACKGROUND_COLOR = '#050a12';

export interface Subtitle {
  start: number;
  end: number;
  text: string;
}

export interface SubtitleStyle {
  fontSize: number;
  color: string;
  backgroundColor: string;
  position: number;
}

export enum VideoFilter {
  NONE = 'none',
  GRAYSCALE = 'grayscale',
  SEPIA = 'sepia',
  INVERT = 'invert',
  BRIGHTNESS = 'brightness',
  CONTRAST = 'contrast',
  HUE_ROTATE = 'hue-rotate',
}

export enum DrawingTool {
  PEN = 'pen',
  ERASER = 'eraser',
  TEXT = 'text',
  RECTANGLE = 'rectangle',
  CIRCLE = 'circle',
  SELECT = 'select',
}

export interface DrawingPath {
  id?: string;
  tool: DrawingTool.PEN | DrawingTool.RECTANGLE | DrawingTool.CIRCLE | DrawingTool.ERASER;
  points: { x: number; y: number }[];
  color: string;
  width: number;
}

export interface DrawingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
}

export interface DrawingSettings {
  isEnabled: boolean;
  tool: DrawingTool;
  color: string;
  width: number;
  isEraser: boolean; // Keep for backward compatibility if needed, but tool is preferred
  text: string;
}

export interface ElementRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopCaptureSource {
  id: string;
  name: string;
  thumbnail: string;
  appIcon?: string;
  displayId?: string;
}

export type YouTubeStreamState = 'idle' | 'connecting' | 'live' | 'stopping' | 'ended' | 'error';

export interface YouTubeStreamOptions {
  streamKey: string;
  serverUrl: string;
  frameRate: number;
  videoBitrate: string;
  audioBitrate: string;
}

export interface YouTubeStreamStatus {
  state: YouTubeStreamState;
  message?: string;
}

export interface Settings {
  recordingMode: RecordingMode;
  aspectRatio: AspectRatio;
  resolution: string;
  frameRate: number;
  audioSource: string;
  videoSource: string;
  webcamPosition: WebcamPosition;
  webcamSize: number; // Percentage of canvas width (e.g., 0.1 to 0.5)
  isScreenActive: boolean;
  screenHeaderText: string;
  screenDisclaimerText: string;
  screenHeaderFontSize: number;
  screenDisclaimerFontSize: number;
  screenHeaderTextColor: string;
  screenDisclaimerTextColor: string;
  screenHeaderBackgroundColor: string;
  screenDisclaimerBackgroundColor: string;
  webcamBorderEnabled: boolean;
  webcamBorderColor: string;
  webcamBorderWidth: number;
  mirroredWebcam: boolean;
  autoSubtitles: boolean;
  videoFilter: VideoFilter;
  brightness: number;    // 0 to 3 (1 is neutral)
  contrast: number;      // 0 to 2 (1 is default)
  saturation: number;    // 0 to 2 (1 is default)
  smartLighting: boolean;
  shadowLift: number;    // 0 to 1.5, lifts dark webcam pixels while protecting highlights
  drawing: DrawingSettings;
  layoutMode: LayoutMode;
  isPickingColor: boolean;
  manualLayout?: {
    screen?: ElementRect;
    webcam?: ElementRect;
  };
  webcamAspectRatio?: '1:1' | '3:4' | '16:9' | '4:3';
  screenCropTop?: number;
  screenCropBottom?: number;
  screenCropLeft?: number;
  screenCropRight?: number;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
  vocalCrispness: boolean;
  noiseGate: boolean;
  micGain: number;
}

export interface RecordingProfile {
  id: string;
  name: string;
  settings: Settings;
  subtitles?: Subtitle[];
}

declare global {
  interface Window {
    recorderDesktop?: {
      getScreenSources: () => Promise<DesktopCaptureSource[]>;
      selectScreenSource?: (sourceId: string) => Promise<{ ok: boolean }>;
      startYouTubeStream?: (options: YouTubeStreamOptions) => Promise<{ ok: boolean }>;
      sendYouTubeStreamChunk?: (chunk: ArrayBuffer) => void;
      stopYouTubeStream?: () => Promise<{ ok: boolean }>;
      onYouTubeStreamStatus?: (callback: (status: YouTubeStreamStatus) => void) => () => void;
    };
  }
}
