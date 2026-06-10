import { Settings, ElementRect, LayoutMode, AspectRatio, RecordingMode, WebcamPosition } from '../types';

export interface LayoutRects {
  screen: ElementRect | null;
  webcam: ElementRect | null;
}

export function calculateLayoutRects(settings: Settings, canvasWidth: number, canvasHeight: number, videoMeta: { screenRatio: number; webcamRatio: number }): LayoutRects {
  const { screenRatio, webcamRatio: rawWebcamRatio } = videoMeta;
  
  let webcamRatio = rawWebcamRatio;
  if (settings.webcamAspectRatio === '1:1') {
    webcamRatio = 1;
  } else if (settings.webcamAspectRatio === '3:4') {
    webcamRatio = 3 / 4;
  } else if (settings.webcamAspectRatio === '16:9') {
    webcamRatio = 16 / 9;
  } else if (settings.webcamAspectRatio === '4:3') {
    webcamRatio = 4 / 3;
  }

  const isPortrait = settings.aspectRatio === AspectRatio.RATIO_9_16;
  const width = canvasWidth;
  
  // Shift vertically if both screen and webcam are active to leave space for global header
  const showHeader = settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN;
  const headerHeight = showHeader ? Math.round(canvasHeight * 0.11) : 0;
  const height = canvasHeight - headerHeight;
  
  const outerMargin = 20;
  const isWebcamActive = settings.recordingMode === RecordingMode.WEBCAM || settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN;
  const isScreenActive =
    settings.recordingMode === RecordingMode.SCREEN ||
    (settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN && settings.isScreenActive);

  let result: LayoutRects;

  // Use manual layout if available, but filter based on active elements
  if (settings.manualLayout) {
    result = {
      screen: (isScreenActive && settings.manualLayout.screen) ? {
        x: settings.manualLayout.screen.x * width,
        y: settings.manualLayout.screen.y * height,
        width: settings.manualLayout.screen.width * width,
        height: settings.manualLayout.screen.height * height,
      } : null,
      webcam: (isWebcamActive && settings.manualLayout.webcam) ? {
        x: settings.manualLayout.webcam.x * width,
        y: settings.manualLayout.webcam.y * height,
        width: settings.manualLayout.webcam.width * width,
        height: settings.manualLayout.webcam.height * height,
      } : null
    };
  } else if (settings.layoutMode === LayoutMode.PIP || !isScreenActive || !isWebcamActive) {
    let screenRect: ElementRect | null = null;
    let webcamRect: ElementRect | null = null;

    if (isScreenActive) {
      const canvasRatio = width / height;
      let dW = width;
      let dH = height;
      let oX = 0;
      let oY = 0;

      if (screenRatio > canvasRatio) {
        dH = width / screenRatio;
        oY = (height - dH) / 2;
      } else {
        dW = height * screenRatio;
        oX = (width - dW) / 2;
      }
      screenRect = { x: oX, y: oY, width: dW, height: dH };
    }

    if (isWebcamActive) {
      const showWebcamFullScreen = !isScreenActive;
      if (showWebcamFullScreen) {
        const canvasRatio = width / height;
        let dW = width;
        let dH = height;
        let oX = 0;
        let oY = 0;

        if (webcamRatio > canvasRatio) {
          dH = width / webcamRatio;
          oY = (height - dH) / 2;
        } else {
          dW = height * webcamRatio;
          oX = (width - dW) / 2;
        }
        webcamRect = { x: oX, y: oY, width: dW, height: dH };
      } else {
        const wW = width * settings.webcamSize;
        const wH = (1 / webcamRatio) * wW;
        const padding = 20;
        let x = width - wW - padding;
        if (settings.webcamPosition === WebcamPosition.LEFT) x = padding;
        else if (settings.webcamPosition === WebcamPosition.CENTER) x = (width - wW) / 2;
        const y = height - wH - padding;
        webcamRect = { x, y, width: wW, height: wH };
      }
    }

    result = { screen: screenRect, webcam: webcamRect };
  } else {
    // SIDEBAR
    let screenRect: ElementRect, webcamRect: ElementRect;
    
    if (isPortrait) {
      const actualScreenHeight = (width - 2 * outerMargin) / screenRatio;
      const screenArea = {
        x: outerMargin,
        y: outerMargin,
        width: width - 2 * outerMargin,
        height: actualScreenHeight
      };
      
      const captionBuffer = height * 0.15;
      const availableWebcamHeight = height - actualScreenHeight - 3 * outerMargin - captionBuffer;
      const sidebarArea = {
        x: outerMargin,
        y: actualScreenHeight + 2 * outerMargin,
        width: width - 2 * outerMargin,
        height: Math.max(0, availableWebcamHeight)
      };

      // Screen fitted in its area
      screenRect = { ...screenArea };

      // Webcam fitted in its area
      let dW = sidebarArea.width;
      let dH = sidebarArea.width / webcamRatio;
      if (dH > sidebarArea.height) {
        dH = sidebarArea.height;
        dW = sidebarArea.height * webcamRatio;
      }
      webcamRect = {
        x: sidebarArea.x + (sidebarArea.width - dW) / 2,
        y: sidebarArea.y + (sidebarArea.height - dH) / 2,
        width: dW,
        height: dH
      };
    } else {
      const totalHorizontalSpace = width - 3 * outerMargin;
      const sidebarWidth = totalHorizontalSpace * settings.webcamSize;
      const screenWidth = totalHorizontalSpace - sidebarWidth;
      const isSidebarOnRight = settings.webcamPosition === WebcamPosition.RIGHT || settings.webcamPosition === WebcamPosition.CENTER;
      
      const screenArea = {
        x: isSidebarOnRight ? outerMargin : sidebarWidth + 2 * outerMargin,
        y: outerMargin,
        width: screenWidth,
        height: height - 2 * outerMargin
      };
      
      const sidebarArea = {
        x: isSidebarOnRight ? screenWidth + 2 * outerMargin : outerMargin,
        y: outerMargin,
        width: sidebarWidth,
        height: height - 2 * outerMargin
      };

      // Screen fitted in area
      const areaRatio = screenArea.width / screenArea.height;
      let sDW = screenArea.width;
      let sDH = screenArea.height;
      let sOX = screenArea.x;
      let sOY = screenArea.y;

      if (screenRatio > areaRatio) {
        sDH = screenArea.width / screenRatio;
        sOY = screenArea.y + (screenArea.height - sDH) / 2;
      } else {
        sDW = screenArea.height * screenRatio;
        sOX = screenArea.x + (screenArea.width - sDW) / 2;
      }
      screenRect = { x: sOX, y: sOY, width: sDW, height: sDH };

      // Webcam fitted in area
      let wDW = sidebarArea.width;
      let wDH = sidebarArea.width / webcamRatio;
      if (wDH > sidebarArea.height) {
        wDH = sidebarArea.height;
        wDW = sidebarArea.height * webcamRatio;
      }
      webcamRect = {
        x: sidebarArea.x + (sidebarArea.width - wDW) / 2,
        y: sidebarArea.y + (sidebarArea.height - wDH) / 2,
        width: wDW,
        height: wDH
      };
    }
    result = { screen: screenRect, webcam: webcamRect };
  }

  // Shift computed positions vertically by headerHeight to make space for the top header
  if (showHeader) {
    if (result.screen) result.screen.y += headerHeight;
    if (result.webcam) result.webcam.y += headerHeight;
  }

  return result;
}
