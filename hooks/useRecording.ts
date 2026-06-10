import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { DesktopCaptureSource, Settings, DrawingPath, DrawingText, YouTubeStreamOptions, YouTubeStreamState } from '../types';
import {
    RecordingMode,
    AspectRatio,
    WebcamPosition,
    VideoFilter,
    LayoutMode,
    DrawingTool,
    DEFAULT_SCREEN_DISCLAIMER_BACKGROUND_COLOR,
    DEFAULT_SCREEN_DISCLAIMER_FONT_SIZE,
    DEFAULT_SCREEN_DISCLAIMER_TEXT,
    DEFAULT_SCREEN_DISCLAIMER_TEXT_COLOR,
    DEFAULT_SCREEN_HEADER_BACKGROUND_COLOR,
    DEFAULT_SCREEN_HEADER_FONT_SIZE,
    DEFAULT_SCREEN_HEADER_TEXT,
    DEFAULT_SCREEN_HEADER_TEXT_COLOR
} from '../types';

interface UseRecordingProps {
    settings: Settings;
    setSettings: React.Dispatch<React.SetStateAction<Settings>>;
    canvasRef: React.RefObject<HTMLCanvasElement>;
    onStop: (url: string, fileExtension: string) => void;
    hasPermissions: boolean;
    requestScreenSource?: () => Promise<DesktopCaptureSource | null>;
}

import { calculateLayoutRects } from '../lib/layout';

// Helper to create a video element with common properties for autoplay
function createVideoElement(): HTMLVideoElement {
    const video = document.createElement('video');
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    return video;
}

function getRecorderMimeType(preferVp8 = false) {
    const mimeTypes = preferVp8 ? [
        'video/webm; codecs=vp8,opus',
        'video/webm; codecs=vp9,opus',
        'video/webm',
    ] : [
        'video/webm; codecs=vp9,opus',
        'video/webm; codecs=vp8,opus',
        'video/webm',
    ];

    return mimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || 'video/webm';
}

function bitrateToBitsPerSecond(value: string, fallback: number) {
    const match = String(value || '').trim().toLowerCase().match(/^(\d{3,5})k?$/);
    return match ? parseInt(match[1], 10) * 1000 : fallback;
}

function getCanvasDimensions(settings: Settings) {
    const [resWidth, resHeight] = settings.resolution.split('x').map(Number);
    const isPortrait = settings.aspectRatio === AspectRatio.RATIO_9_16;

    return {
        width: isPortrait ? resHeight : resWidth,
        height: isPortrait ? resWidth : resHeight,
    };
}

function getRecommendedVideoBitrate(settings: Settings) {
    const { width, height } = getCanvasDimensions(settings);
    const maxDimension = Math.max(width, height);
    const frameRateMultiplier = settings.frameRate > 30 ? 1.45 : 1;

    if (maxDimension >= 3840) return Math.round(32000000 * frameRateMultiplier);
    if (maxDimension >= 2560) return Math.round(16000000 * frameRateMultiplier);
    if (maxDimension >= 1920) return Math.round(8000000 * frameRateMultiplier);
    return Math.round(5000000 * frameRateMultiplier);
}

function bitsPerSecondToBitrateValue(value: number) {
    return `${Math.round(value / 1000)}k`;
}

type LiveStreamConfig = Pick<YouTubeStreamOptions, 'streamKey' | 'serverUrl' | 'videoBitrate' | 'audioBitrate'>;

export const useRecording = ({ settings, setSettings, canvasRef, onStop, hasPermissions, requestScreenSource }: UseRecordingProps) => {
    // Memoize the canvas filter string to avoid re-calculating every frame
    const canvasFilterString = useMemo(() => {
        let filters: string[] = [];

        // Base preset filters
        switch (settings.videoFilter) {
            case VideoFilter.GRAYSCALE: filters.push('grayscale(100%)'); break;
            case VideoFilter.SEPIA: filters.push('sepia(100%)'); break;
            case VideoFilter.INVERT: filters.push('invert(100%)'); break;
            case VideoFilter.BRIGHTNESS: filters.push('brightness(130%)'); break;
            case VideoFilter.CONTRAST: filters.push('contrast(130%)'); break;
            case VideoFilter.HUE_ROTATE: filters.push('hue-rotate(90deg)'); break;
        }

        // Individual enhancements
        if (settings.brightness !== 1) filters.push(`brightness(${settings.brightness * 100}%)`);
        if (settings.contrast !== 1) filters.push(`contrast(${settings.contrast * 100}%)`);
        if (settings.saturation !== 1) filters.push(`saturate(${settings.saturation * 100}%)`);

        return filters.length > 0 ? filters.join(' ') : 'none';
    }, [settings.videoFilter, settings.brightness, settings.contrast, settings.saturation]);

    const [isRecording, setIsRecording] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [recordingTime, setRecordingTime] = useState(0);
    const [countdown, setCountdown] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isStreaming, setIsStreaming] = useState(false);
    const [streamingTime, setStreamingTime] = useState(0);
    const [streamStatus, setStreamStatus] = useState<YouTubeStreamState>('idle');
    const [streamStatusMessage, setStreamStatusMessage] = useState<string | null>(null);

    const isCountingDown = countdown !== null;

    const isIframe = () => {
        try {
            return window.self !== window.top;
        } catch (e) {
            return true;
        }
    };

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const streamingRecorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);
    const streamChunkQueueRef = useRef<Promise<void>>(Promise.resolve());
    const streamHadErrorRef = useRef(false);
    
    const webcamVideoRef = useRef<HTMLVideoElement>(createVideoElement());
    const screenVideoRef = useRef<HTMLVideoElement>(createVideoElement());

    const webcamStreamRef = useRef<MediaStream | null>(null);
    const screenStreamRef = useRef<MediaStream | null>(null);
    const audioStreamRef = useRef<MediaStream | null>(null);
    const animationFrameRef = useRef<number | null>(null);
    
    // Drawing refs
    const drawingPathsRef = useRef<DrawingPath[]>([]);
    const drawingTextsRef = useRef<DrawingText[]>([]);
    const activeTextIdRef = useRef<string | null>(null);
    const previewMousePosRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
    const currentPathRef = useRef<DrawingPath | null>(null);
    const selectedElementRef = useRef<{ type: 'path' | 'text'; id: string; offset: { x: number; y: number } } | null>(null);
    const logoImageRef = useRef<HTMLImageElement | null>(null);

    useEffect(() => {
        const img = new Image();
        img.src = './logo.png';
        img.onload = () => {
            logoImageRef.current = img;
            console.log('Logo image preloaded successfully.');
        };
        img.onerror = (e) => {
            console.warn('Failed to load logo.png via ./logo.png, trying fallback...', e);
            const fallbackImg = new Image();
            fallbackImg.src = 'logo.png';
            fallbackImg.onload = () => {
                logoImageRef.current = fallbackImg;
                console.log('Logo image loaded via fallback successfully.');
            };
            fallbackImg.onerror = (err) => {
                console.error('Failed to load logo.png via fallback', err);
            };
        };
    }, []);

    const intervalRef = useRef<any>(null);
    const countdownIntervalRef = useRef<any>(null);
    const timerIntervalRef = useRef<any>(null);
    const audioContextRef = useRef<AudioContext | null>(null);

    useEffect(() => {
        if (isRecording && !isPaused) {
            timerIntervalRef.current = setInterval(() => {
                setRecordingTime(prev => prev + 1);
            }, 1000);
        } else {
            if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current);
                timerIntervalRef.current = null;
            }
        }
        return () => {
            if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current);
            }
        };
    }, [isRecording, isPaused]);

    useEffect(() => {
        if (!isStreaming) return;

        const interval = setInterval(() => {
            setStreamingTime(prev => prev + 1);
        }, 1000);

        return () => clearInterval(interval);
    }, [isStreaming]);
    const heartbeatRef = useRef<OscillatorNode | null>(null);

    const clearDrawing = useCallback(() => {
        drawingPathsRef.current = [];
        drawingTextsRef.current = [];
        activeTextIdRef.current = null;
    }, []);

    const onDrawingMouseMove = useCallback((x: number, y: number) => {
        previewMousePosRef.current = { x, y };
    }, []);

    const startDrawing = useCallback((x: number, y: number) => {
        if (!settings.drawing.isEnabled) return;

        if (settings.drawing.tool === DrawingTool.SELECT) {
            const [resWidth, resHeight] = settings.resolution.split('x').map(Number);
            const isPortrait = settings.aspectRatio === AspectRatio.RATIO_9_16;
            const canvasWidth = isPortrait ? resHeight : resWidth;
            const canvasHeight = isPortrait ? resWidth : resHeight;

            const clickX = x * canvasWidth;
            const clickY = y * canvasHeight;

            // 1. Check texts
            const ctx = canvasRef.current?.getContext('2d');
            if (ctx) {
                const text = [...drawingTextsRef.current].reverse().find(t => {
                    ctx.font = `${t.fontSize}px sans-serif`;
                    const metrics = ctx.measureText(t.text);
                    const tx = t.x * canvasWidth;
                    const ty = t.y * canvasHeight;
                    return clickX >= tx && 
                           clickX <= tx + metrics.width && 
                           clickY >= ty - t.fontSize / 2 && 
                           clickY <= ty + t.fontSize / 2;
                });

                if (text) {
                    selectedElementRef.current = { type: 'text', id: text.id, offset: { x: x - text.x, y: y - text.y } };
                    activeTextIdRef.current = text.id;
                    return;
                }

                // 2. Check paths (simple bounding box check for shapes, or complex for paths)
                const path = [...drawingPathsRef.current].reverse().find(p => {
                    if (p.tool === DrawingTool.RECTANGLE || p.tool === DrawingTool.CIRCLE) {
                        const p0 = p.points[0];
                        const p1 = p.points[1] || p0;
                        const minX = Math.min(p0.x, p1.x) * canvasWidth;
                        const maxX = Math.max(p0.x, p1.x) * canvasWidth;
                        const minY = Math.min(p0.y, p1.y) * canvasHeight;
                        const maxY = Math.max(p0.y, p1.y) * canvasHeight;
                        
                        // Buffer for easier clicking
                        const buffer = 10;
                        return clickX >= minX - buffer && clickX <= maxX + buffer && clickY >= minY - buffer && clickY <= maxY + buffer;
                    }
                    // For PEN, check proximity to points
                    return p.points.some(pt => {
                        const dx = (pt.x - x) * canvasWidth;
                        const dy = (pt.y - y) * canvasHeight;
                        return Math.sqrt(dx * dx + dy * dy) < p.width + 10;
                    });
                });

                if (path) {
                    if (!path.id) path.id = Date.now().toString() + Math.random().toString(36).substring(2);
                    selectedElementRef.current = { type: 'path', id: path.id!, offset: { x: x - path.points[0].x, y: y - path.points[0].y } };
                    activeTextIdRef.current = null;
                    return;
                }
            }
            selectedElementRef.current = null;
            activeTextIdRef.current = null;
            return;
        }

        if (settings.drawing.tool === DrawingTool.TEXT) {
            // Check if we clicked on an existing text to edit it
            const [resWidth, resHeight] = settings.resolution.split('x').map(Number);
            const isPortrait = settings.aspectRatio === AspectRatio.RATIO_9_16;
            const canvasWidth = isPortrait ? resHeight : resWidth;
            const canvasHeight = isPortrait ? resWidth : resHeight;
            const clickX = x * canvasWidth;
            const clickY = y * canvasHeight;
            const ctx = canvasRef.current?.getContext('2d');
            
            if (ctx) {
                const existingText = drawingTextsRef.current.find(t => {
                    ctx.font = `${t.fontSize}px sans-serif`;
                    const metrics = ctx.measureText(t.text);
                    const tx = t.x * canvasWidth;
                    const ty = t.y * canvasHeight;
                    return clickX >= tx && clickX <= tx + metrics.width && 
                           clickY >= ty - t.fontSize / 2 && clickY <= ty + t.fontSize / 2;
                });
                
                if (existingText) {
                    activeTextIdRef.current = existingText.id;
                    setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, text: existingText.text } }));
                    return;
                }
            }

            // Otherwise start a new one
            const newId = Date.now().toString() + Math.random().toString(36).substring(2);
            const newText: DrawingText = {
                id: newId,
                x,
                y,
                text: settings.drawing.text,
                color: settings.drawing.color,
                fontSize: settings.drawing.width
            };
            drawingTextsRef.current.push(newText);
            activeTextIdRef.current = newId;
            return;
        }

        // Finish text editing if switching tool
        activeTextIdRef.current = null;

        if (settings.drawing.tool === DrawingTool.ERASER || settings.drawing.isEraser) {
            // Check if we clicked on a text or path to delete it
            const ctx = canvasRef.current?.getContext('2d');
            if (ctx) {
                const [resWidth, resHeight] = settings.resolution.split('x').map(Number);
                const isPortrait = settings.aspectRatio === AspectRatio.RATIO_9_16;
                const canvasWidth = isPortrait ? resHeight : resWidth;
                const canvasHeight = isPortrait ? resWidth : resHeight;

                const clickX = x * canvasWidth;
                const clickY = y * canvasHeight;

                // Simple collision detection for text
                const textIndex = drawingTextsRef.current.findIndex(t => {
                    ctx.font = `${t.fontSize}px sans-serif`;
                    const metrics = ctx.measureText(t.text);
                    const tx = t.x * canvasWidth;
                    const ty = t.y * canvasHeight;
                    return clickX >= tx && 
                           clickX <= tx + metrics.width && 
                           clickY >= ty - t.fontSize / 2 && 
                           clickY <= ty + t.fontSize / 2;
                });

                if (textIndex !== -1) {
                    drawingTextsRef.current.splice(textIndex, 1);
                    return;
                }

                // Check paths
                const pathIndex = drawingPathsRef.current.findIndex(p => {
                    if (p.tool === DrawingTool.RECTANGLE || p.tool === DrawingTool.CIRCLE) {
                        const p0 = p.points[0];
                        const p1 = p.points[1] || p0;
                        const minX = Math.min(p0.x, p1.x) * canvasWidth;
                        const maxX = Math.max(p0.x, p1.x) * canvasWidth;
                        const minY = Math.min(p0.y, p1.y) * canvasHeight;
                        const maxY = Math.max(p0.y, p1.y) * canvasHeight;
                        return clickX >= minX && clickX <= maxX && clickY >= minY && clickY <= maxY;
                    }
                    return p.points.some(pt => {
                        const dx = (pt.x - x) * canvasWidth;
                        const dy = (pt.y - y) * canvasHeight;
                        return Math.sqrt(dx * dx + dy * dy) < p.width + 10;
                    });
                });

                if (pathIndex !== -1) {
                    drawingPathsRef.current.splice(pathIndex, 1);
                    return;
                }
            }
        }

        currentPathRef.current = {
            id: Date.now().toString() + Math.random().toString(36).substring(2),
            tool: settings.drawing.tool as any,
            points: [{ x, y }],
            color: (settings.drawing.tool === DrawingTool.ERASER || settings.drawing.isEraser) ? '#111827' : settings.drawing.color,
            width: settings.drawing.width
        };
        drawingPathsRef.current.push(currentPathRef.current);
    }, [settings.drawing.isEnabled, settings.drawing.tool, settings.drawing.text, settings.drawing.color, settings.drawing.width, settings.drawing.isEraser, settings.resolution, settings.aspectRatio, canvasRef, setSettings]);

    const addDrawingPoint = useCallback((x: number, y: number) => {
        if (selectedElementRef.current) {
            const { type, id, offset } = selectedElementRef.current;
            if (type === 'text') {
                const text = drawingTextsRef.current.find(t => t.id === id);
                if (text) {
                    text.x = x - offset.x;
                    text.y = y - offset.y;
                }
            } else {
                const path = drawingPathsRef.current.find(p => p.id === id);
                if (path) {
                    const dx = (x - offset.x) - path.points[0].x;
                    const dy = (y - offset.y) - path.points[0].y;
                    path.points = path.points.map(pt => ({ x: pt.x + dx, y: pt.y + dy }));
                }
            }
            return;
        }

        if (!currentPathRef.current) return;
        
        if (currentPathRef.current.tool === DrawingTool.RECTANGLE || currentPathRef.current.tool === DrawingTool.CIRCLE) {
            // For shapes, we only need two points: start and current
            if (currentPathRef.current.points.length < 2) {
                currentPathRef.current.points.push({ x, y });
            } else {
                currentPathRef.current.points[1] = { x, y };
            }
        } else {
            currentPathRef.current.points.push({ x, y });
        }
    }, []);

    const stopDrawing = useCallback(() => {
        currentPathRef.current = null;
        selectedElementRef.current = null;
    }, []);

    const cleanupStreams = useCallback(() => {
        if (audioContextRef.current) {
            audioContextRef.current.close().catch(console.error);
            audioContextRef.current = null;
        }
        [webcamStreamRef, screenStreamRef, audioStreamRef].forEach(ref => {
            ref.current?.getTracks().forEach(track => track.stop());
            ref.current = null;
        });
        if (webcamVideoRef.current.srcObject) webcamVideoRef.current.srcObject = null;
        if (screenVideoRef.current.srcObject) screenVideoRef.current.srcObject = null;
    }, []);

    const resetScreenShareState = useCallback(() => {
        if (settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN) {
            setSettings(prev => prev.recordingMode === RecordingMode.WEBCAM_AND_SCREEN
                ? { ...prev, isScreenActive: false }
                : prev);
        }
    }, [setSettings, settings.recordingMode]);

    useEffect(() => {
        return () => {
            cleanupStreams();
        }
    }, [cleanupStreams]);

    const settingsRef = useRef(settings);
    useEffect(() => { settingsRef.current = settings; }, [settings]);

    const canvasFilterStringRef = useRef(canvasFilterString);
    useEffect(() => { canvasFilterStringRef.current = canvasFilterString; }, [canvasFilterString]);

    const isStreamingRef = useRef(isStreaming);
    useEffect(() => { isStreamingRef.current = isStreaming; }, [isStreaming]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        if (intervalRef.current) clearInterval(intervalRef.current);

        const { width, height } = getCanvasDimensions(settings);

        canvas.width = width;
        canvas.height = height;
        
        const webcamEl = webcamVideoRef.current;
        const screenEl = screenVideoRef.current;

        const draw = () => {
            if (!canvasRef.current || !ctx) return;
            const currentSettings = settingsRef.current;
            const currentFilter = canvasFilterStringRef.current;
            
            const isWebcamReady = webcamEl.readyState >= 2 && webcamEl.videoWidth > 0;
            const isScreenReady = screenEl.readyState >= 2 && screenEl.videoWidth > 0;
            
            // Draw premium animated mesh gradient background
            const time = performance.now() * 0.0003; // Slow time factor
            
            // Base background
            ctx.fillStyle = '#0a0d14';
            ctx.fillRect(0, 0, width, height);
            
            // Glow 1 (Deep Indigo aura)
            const cx1 = width * (0.35 + Math.sin(time) * 0.15);
            const cy1 = height * (0.3 + Math.cos(time * 0.8) * 0.12);
            const r1 = Math.max(width, height) * 0.5;
            const radialGlow1 = ctx.createRadialGradient(cx1, cy1, 0, cx1, cy1, r1);
            radialGlow1.addColorStop(0, 'rgba(79, 70, 229, 0.14)'); // Indigo
            radialGlow1.addColorStop(0.5, 'rgba(59, 130, 246, 0.05)'); // Blue
            radialGlow1.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = radialGlow1;
            ctx.fillRect(0, 0, width, height);

            // Glow 2 (Subtle Crimson aura)
            const cx2 = width * (0.65 + Math.cos(time * 1.1) * 0.12);
            const cy2 = height * (0.7 + Math.sin(time * 0.95) * 0.15);
            const r2 = Math.max(width, height) * 0.45;
            const radialGlow2 = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, r2);
            radialGlow2.addColorStop(0, 'rgba(239, 68, 68, 0.07)'); // Crimson
            radialGlow2.addColorStop(0.5, 'rgba(139, 92, 246, 0.03)'); // Violet
            radialGlow2.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = radialGlow2;
            ctx.fillRect(0, 0, width, height);

            const screenRatio = isScreenReady && screenEl.videoWidth > 0 ? screenEl.videoWidth / screenEl.videoHeight : 16/9;
            const webcamRatio = isWebcamReady && webcamEl.videoWidth > 0 ? webcamEl.videoWidth / webcamEl.videoHeight : 4/3;

            const rects = calculateLayoutRects(currentSettings, width, height, { screenRatio, webcamRatio });
            const videoRadius = 24;

            if (rects.screen) {
                // Draw floating screen drop shadow backing
                ctx.save();
                ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
                ctx.shadowBlur = 24;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = 8;
                ctx.fillStyle = '#0f172a'; // Slate dark card backing
                ctx.beginPath();
                ctx.roundRect(rects.screen.x, rects.screen.y, rects.screen.width, rects.screen.height, videoRadius);
                ctx.fill();
                ctx.restore();

                // Draw actual screen content clipped
                ctx.save();
                if (currentFilter !== 'none') {
                    ctx.filter = currentFilter;
                }
                ctx.beginPath();
                ctx.roundRect(rects.screen.x, rects.screen.y, rects.screen.width, rects.screen.height, videoRadius);
                ctx.clip();
                drawScreenCapture(ctx, screenEl, rects.screen.x, rects.screen.y, rects.screen.width, rects.screen.height, currentSettings);
                if (currentSettings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN) {
                    drawScreenOverlay(ctx, rects.screen, currentSettings, isStreamingRef.current, true);
                }
                ctx.restore();
            }

            if (rects.webcam) {
                drawWebcam(ctx, webcamEl, currentSettings, rects.webcam, videoRadius, currentFilter);
            }

            if (rects.webcam) {
                drawWebcamBorder(ctx, rects.webcam, currentSettings, videoRadius);
            }

            // Draw premium global header overlays (Clap Money Trading centering & Logo right corner)
            if (currentSettings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN) {
                drawGlobalHeader(ctx, width, height, rects, currentSettings, isStreamingRef.current, logoImageRef.current);
            }

            // Render Drawing Paths & Texts
            if (drawingPathsRef.current.length > 0 || drawingTextsRef.current.length > 0 || (currentSettings.drawing.isEnabled && currentSettings.drawing.tool === DrawingTool.TEXT)) {
                // Update active text if it exists
                if (activeTextIdRef.current) {
                    const activeText = drawingTextsRef.current.find(t => t.id === activeTextIdRef.current);
                    if (activeText) {
                        activeText.text = currentSettings.drawing.text;
                        activeText.color = currentSettings.drawing.color;
                        activeText.fontSize = currentSettings.drawing.width;
                    }
                }

                // Draw Paths
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                drawingPathsRef.current.forEach(path => {
                    if (path.points.length < 2) return;
                    ctx.beginPath();
                    ctx.strokeStyle = path.color;
                    ctx.lineWidth = path.width;
                    
                    if (path.tool === DrawingTool.RECTANGLE) {
                        const p0 = path.points[0];
                        const p1 = path.points[1];
                        ctx.strokeRect(p0.x * width, p0.y * height, (p1.x - p0.x) * width, (p1.y - p0.y) * height);
                    } else if (path.tool === DrawingTool.CIRCLE) {
                        const p0 = path.points[0];
                        const p1 = path.points[1];
                        const centerX = p0.x * width;
                        const centerY = p0.y * height;
                        const radius = Math.sqrt(Math.pow((p1.x - p0.x) * width, 2) + Math.pow((p1.y - p0.y) * height, 2));
                        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
                        ctx.stroke();
                    } else {
                        ctx.moveTo(path.points[0].x * width, path.points[0].y * height);
                        for (let i = 1; i < path.points.length; i++) {
                            ctx.lineTo(path.points[i].x * width, path.points[i].y * height);
                        }
                        ctx.stroke();
                    }

                    // Highlight selected path
                    if (selectedElementRef.current?.type === 'path' && selectedElementRef.current.id === path.id) {
                        ctx.save();
                        ctx.strokeStyle = '#4f46e5';
                        ctx.lineWidth = 2;
                        ctx.setLineDash([5, 5]);
                        if (path.tool === DrawingTool.RECTANGLE) {
                             const p0 = path.points[0];
                             const p1 = path.points[1];
                             ctx.strokeRect(p0.x * width - 5, p0.y * height - 5, (p1.x - p0.x) * width + 10, (p1.y - p0.y) * height + 10);
                        } else if (path.tool === DrawingTool.CIRCLE) {
                             const p0 = path.points[0];
                             const p1 = path.points[1];
                             const centerX = p0.x * width;
                             const centerY = p0.y * height;
                             const radius = Math.sqrt(Math.pow((p1.x - p0.x) * width, 2) + Math.pow((p1.y - p0.y) * height, 2));
                             ctx.beginPath();
                             ctx.arc(centerX, centerY, radius + 5, 0, 2 * Math.PI);
                             ctx.stroke();
                        } else {
                            // Basic bounding box for selective paths
                            const xs = path.points.map(p => p.x * width);
                            const ys = path.points.map(p => p.y * height);
                            const minX = Math.min(...xs);
                            const maxX = Math.max(...xs);
                            const minY = Math.min(...ys);
                            const maxY = Math.max(...ys);
                            ctx.strokeRect(minX - 5, minY - 5, (maxX - minX) + 10, (maxY - minY) + 10);
                        }
                        ctx.restore();
                    }
                });

                // Draw Texts
                ctx.save();
                ctx.textBaseline = 'middle';
                ctx.textAlign = 'left';
                drawingTextsRef.current.forEach(t => {
                    ctx.fillStyle = t.color;
                    ctx.font = `${t.fontSize}px sans-serif`;
                    ctx.fillText(t.text, t.x * width, t.y * height);
                    
                    // Show highlight for the active text being edited or selected
                    if (t.id === activeTextIdRef.current || (selectedElementRef.current?.type === 'text' && selectedElementRef.current.id === t.id)) {
                        const metrics = ctx.measureText(t.text);
                        ctx.strokeStyle = t.id === activeTextIdRef.current ? t.color : '#4f46e5';
                        ctx.lineWidth = 1;
                        ctx.setLineDash([5, 5]);
                        ctx.strokeRect(t.x * width - 5, t.y * height - t.fontSize/2 - 5, metrics.width + 10, t.fontSize + 10);
                        ctx.setLineDash([]);
                    }
                });

                // Draw Preview (Ghost) Text if not editing an active one
                if (!activeTextIdRef.current && currentSettings.drawing.isEnabled && currentSettings.drawing.tool === DrawingTool.TEXT) {
                    ctx.globalAlpha = 0.5;
                    ctx.fillStyle = currentSettings.drawing.color;
                    ctx.font = `${currentSettings.drawing.width}px sans-serif`;
                    ctx.fillText(currentSettings.drawing.text, previewMousePosRef.current.x * width, previewMousePosRef.current.y * height);
                    ctx.globalAlpha = 1.0;
                }

                ctx.restore();
            }
        };

        const frameInterval = 1000 / settings.frameRate;
        let lastDrawTime = performance.now();

        const rafLoop = (now: number) => {
            const elapsed = now - lastDrawTime;
            if (elapsed >= frameInterval) {
                lastDrawTime = now - (elapsed % frameInterval);
                draw();
            }
            animationFrameRef.current = requestAnimationFrame(rafLoop);
        };
        animationFrameRef.current = requestAnimationFrame(rafLoop);

        return () => {
            if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        };
    }, [canvasRef, settings.resolution, settings.aspectRatio, settings.frameRate, isRecording]);

    const setupSequenceRef = useRef(0);

    const setupPreviewStreams = useCallback(async (forceRestartCamera = false) => {
        const sequence = ++setupSequenceRef.current;
        
        // Only cleanup and restart camera if explicitly requested or if it's not currently running
        const needsCameraRestart = forceRestartCamera || !webcamStreamRef.current;
        
        if (needsCameraRestart) {
            cleanupStreams();
        }
        setError(null);
    
        const [resWidth, resHeight] = settings.resolution.split('x').map(Number);
        const isPortrait = settings.aspectRatio === AspectRatio.RATIO_9_16;
        const width = isPortrait ? resHeight : resWidth;
        const height = isPortrait ? resWidth : resHeight;
    
        try {
            if (sequence !== setupSequenceRef.current) return;

            if (settings.recordingMode === RecordingMode.WEBCAM || settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN) {
                const videoConstraints: MediaTrackConstraints = {
                    width: { ideal: width },
                    height: { ideal: height },
                    frameRate: { ideal: settings.frameRate },
                    facingMode: { ideal: 'user' },
                };
                if (settings.videoSource && settings.videoSource !== 'default') {
                    videoConstraints.deviceId = { exact: settings.videoSource };
                }

                const audioConstraints: any = settings.audioSource === 'none' ? false : (
                    settings.audioSource === 'default' ? {
                        echoCancellation: settings.echoCancellation,
                        noiseSuppression: settings.noiseSuppression,
                        autoGainControl: settings.autoGainControl
                    } : {
                        deviceId: { exact: settings.audioSource },
                        echoCancellation: settings.echoCancellation,
                        noiseSuppression: settings.noiseSuppression,
                        autoGainControl: settings.autoGainControl
                    }
                );
    
                const stream = await navigator.mediaDevices.getUserMedia({ 
                    video: videoConstraints, 
                    audio: audioConstraints
                });

                if (sequence !== setupSequenceRef.current) {
                    stream.getTracks().forEach(t => t.stop());
                    return;
                }

                await applyNeutralCameraSettings(stream.getVideoTracks()[0]);
                webcamStreamRef.current = stream;
                webcamVideoRef.current.srcObject = webcamStreamRef.current;
                
                try {
                    await webcamVideoRef.current.play();
                } catch (playErr) {
                    if (playErr instanceof Error && playErr.name !== 'AbortError') {
                        throw playErr;
                    }
                }
            }
        } catch (err) {
            if (sequence !== setupSequenceRef.current) return;
            
            console.error("Preview stream setup failed:", err);
            let message = "An unknown error occurred while setting up the camera.";
            if (err instanceof Error) {
                const errorName = err.name;
                const errorMessage = err.message;
                
                if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError' || errorMessage.toLowerCase().includes('denied')) {
                    message = "Permission to access the webcam was denied. Please ensure Camera and Microphone are allowed in your browser and AI Studio settings.";
                } else if (errorName === 'SecurityError') {
                    message = "Security Error: Media access is blocked. This can happen in some iframe environments or incognito modes.";
                } else {
                    message = `Error (${errorName}): ${errorMessage}. If the issue persists, try resetting permissions below.`;
                }
            }
            setError(message);
            cleanupStreams();
        }
    }, [
        settings.recordingMode, 
        settings.resolution, 
        settings.frameRate, 
        settings.videoSource, 
        settings.audioSource,
        settings.aspectRatio,
        settings.noiseSuppression,
        settings.echoCancellation,
        settings.autoGainControl,
        cleanupStreams
    ]);

    useEffect(() => {
        if(!isRecording && !isStreaming && hasPermissions) {
            setupPreviewStreams(false);
        }
    }, [settings.recordingMode, settings.resolution, settings.frameRate, settings.videoSource, settings.audioSource, settings.aspectRatio, settings.noiseSuppression, settings.echoCancellation, settings.autoGainControl, isRecording, isStreaming, setupPreviewStreams, hasPermissions]);

    useEffect(() => {
        const unsubscribe = window.recorderDesktop?.onYouTubeStreamStatus?.((status) => {
            setStreamStatus(status.state === 'ended' ? 'idle' : status.state);
            setStreamStatusMessage(status.message ?? null);

            if (status.state === 'error') {
                streamHadErrorRef.current = true;
                setError(status.message || 'YouTube live streaming stopped unexpectedly.');
                if (streamingRecorderRef.current && streamingRecorderRef.current.state !== 'inactive') {
                    streamingRecorderRef.current.stop();
                } else {
                    setIsStreaming(false);
                    cleanupStreams();
                    setupPreviewStreams(false);
                }
            }

            if (status.state === 'ended') {
                if (streamingRecorderRef.current && streamingRecorderRef.current.state !== 'inactive') {
                    streamingRecorderRef.current.stop();
                } else {
                    setIsStreaming(false);
                }
            }
        });

        return () => {
            unsubscribe?.();
        };
    }, [cleanupStreams, setupPreviewStreams]);

    const prepareCanvasCapture = async (preferVp8 = false) => {
        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }

        const { width, height } = getCanvasDimensions(settings);

        const shouldCaptureScreen = settings.recordingMode === RecordingMode.SCREEN ||
            settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN;

        if (shouldCaptureScreen) {
            try {
                screenStreamRef.current = await getScreenCaptureStream(width, height, settings.frameRate, requestScreenSource);

                screenVideoRef.current.srcObject = screenStreamRef.current;
                await screenVideoRef.current.play();

                screenStreamRef.current.getVideoTracks()[0].onended = () => {
                    if (streamingRecorderRef.current && streamingRecorderRef.current.state === 'recording') {
                        stopLiveStreaming();
                    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                        stopRecording();
                    }
                };
            } catch (err: any) {
                console.error("Screen share error:", err);
                let msg = "Could not start screen sharing.";
                const errorName = err?.name || '';
                const errorMessage = err?.message || '';

                if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError' || errorMessage.toLowerCase().includes('denied')) {
                    msg = "Screen sharing permission was denied. Please accept the browser's shared screen prompt. ";
                    if (isIframe()) {
                        msg += "If you are having trouble in the preview mode, try opening the app in a new tab.";
                    }
                } else if (errorName === 'NotFoundError') {
                    msg = "No screen/window was found to share.";
                } else if (errorName === 'SecurityError') {
                    msg = "Security Error: Screen sharing is blocked. This can happen in some iframe environments. Try opening in a new tab.";
                }

                throw new Error(msg);
            }
        }

        let mixedAudioStream: MediaStream | null = null;
        if (settings.audioSource !== 'none') {
            const audioTracksToMix: MediaStreamTrack[] = [];

            const existingWebcamAudio = webcamStreamRef.current?.getAudioTracks().find(t => t.enabled && t.readyState === 'live');
            if (existingWebcamAudio) {
                audioTracksToMix.push(existingWebcamAudio);
            } else {
                try {
                    const micConstraints = {
                        audio: settings.audioSource === 'default' ? {
                            echoCancellation: settings.echoCancellation,
                            noiseSuppression: settings.noiseSuppression,
                            autoGainControl: settings.autoGainControl
                        } : {
                            deviceId: { exact: settings.audioSource },
                            echoCancellation: settings.echoCancellation,
                            noiseSuppression: settings.noiseSuppression,
                            autoGainControl: settings.autoGainControl
                        }
                    };
                    const tempMicStream = await navigator.mediaDevices.getUserMedia(micConstraints);
                    audioTracksToMix.push(...tempMicStream.getAudioTracks());
                } catch (micErr) {
                    console.error("Could not access mic:", micErr);
                }
            }

            if (screenStreamRef.current && screenStreamRef.current.getAudioTracks().length > 0) {
                audioTracksToMix.push(...screenStreamRef.current.getAudioTracks());
            }

            if (audioTracksToMix.length > 0) {
                const hasDSP = settings.vocalCrispness || settings.noiseGate || settings.micGain !== 1.0;
                if (audioTracksToMix.length === 1 && !hasDSP) {
                    mixedAudioStream = new MediaStream([audioTracksToMix[0]]);
                } else {
                    const ctx = audioContextRef.current;
                    if (ctx.state === 'suspended') await ctx.resume();

                    const destination = ctx.createMediaStreamDestination();

                    audioTracksToMix.forEach(track => {
                        try {
                            const sourceStream = new MediaStream([track]);
                            const source = ctx.createMediaStreamSource(sourceStream);
                            const gainNode = ctx.createGain();

                            const isMic = track.label.toLowerCase().includes('mic') || !track.label.toLowerCase().includes('screen');
                            
                            if (isMic) {
                                let lastNode: AudioNode = source;

                                // 1. Background Noise Gate
                                if (settings.noiseGate) {
                                    const gate = ctx.createDynamicsCompressor();
                                    gate.threshold.setValueAtTime(-45, ctx.currentTime);
                                    gate.knee.setValueAtTime(0, ctx.currentTime);
                                    gate.ratio.setValueAtTime(20, ctx.currentTime);
                                    gate.attack.setValueAtTime(0.002, ctx.currentTime);
                                    gate.release.setValueAtTime(0.1, ctx.currentTime);
                                    
                                    lastNode.connect(gate);
                                    lastNode = gate;
                                }

                                // 2. Vocal Crispness EQ Boost
                                if (settings.vocalCrispness) {
                                    const lowCut = ctx.createBiquadFilter();
                                    lowCut.type = 'highpass';
                                    lowCut.frequency.setValueAtTime(100, ctx.currentTime);

                                    const presenceBoost = ctx.createBiquadFilter();
                                    presenceBoost.type = 'peaking';
                                    presenceBoost.frequency.setValueAtTime(3000, ctx.currentTime);
                                    presenceBoost.Q.setValueAtTime(1.0, ctx.currentTime);
                                    presenceBoost.gain.setValueAtTime(4.0, ctx.currentTime);

                                    lastNode.connect(lowCut);
                                    lowCut.connect(presenceBoost);
                                    lastNode = presenceBoost;
                                }

                                // 3. Mic Gain Boost
                                gainNode.gain.setValueAtTime(settings.micGain, ctx.currentTime);
                                lastNode.connect(gainNode);
                                gainNode.connect(destination);
                            } else {
                                gainNode.gain.setValueAtTime(0.8, ctx.currentTime);
                                source.connect(gainNode);
                                gainNode.connect(destination);
                            }
                        } catch (mixErr) {
                            console.error("Track mixing failed:", mixErr);
                        }
                    });
                    mixedAudioStream = destination.stream;
                }
            }
        }
        audioStreamRef.current = mixedAudioStream;

        if (!canvasRef.current) throw new Error("Canvas is not ready.");

        const canvasStream = canvasRef.current.captureStream(settings.frameRate);
        if (mixedAudioStream) {
            mixedAudioStream.getAudioTracks().forEach(track => canvasStream.addTrack(track));
        }

        return {
            canvasStream,
            mimeType: getRecorderMimeType(preferVp8),
        };
    };

    const startRecording = async () => {
        if (isRecording || isStreaming) return;
        setError(null);
        try {
            recordedChunksRef.current = [];
            const { canvasStream, mimeType } = await prepareCanvasCapture();
            
            mediaRecorderRef.current = new MediaRecorder(canvasStream, { 
                mimeType,
                videoBitsPerSecond: getRecommendedVideoBitrate(settings),
                audioBitsPerSecond: 192000,
            });
            
            mediaRecorderRef.current.ondataavailable = (event) => {
                if (event.data.size > 0) recordedChunksRef.current.push(event.data);
            };
            mediaRecorderRef.current.onstop = () => {
                const fileExtension = 'webm';
                const blob = new Blob(recordedChunksRef.current, { type: mimeType });
                const url = URL.createObjectURL(blob);
                onStop(url, fileExtension);
                cleanupStreams();
                resetScreenShareState();
                setIsRecording(false);
                setIsPaused(false);
            };
            
            // Start countdown sequence
            setCountdown(3);
            countdownIntervalRef.current = setInterval(() => {
                setCountdown(prev => {
                    if (prev === null || prev <= 1) {
                        clearInterval(countdownIntervalRef.current);
                        countdownIntervalRef.current = null;
                        
                        // Actually start the recording after countdown
                        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
                            mediaRecorderRef.current.start(1000);
                        }
                        
                        setIsRecording(true);
                        setIsPaused(false);
                        setRecordingTime(0);
                        return null;
                    }
                    return prev - 1;
                });
            }, 1000);

        } catch (err) {
            console.error("Failed to start recording:", err);
            setError(err instanceof Error ? err.message : "Failed to start.");
            cleanupStreams();
            resetScreenShareState();
            if (!isRecording) setupPreviewStreams();
        }
    };

    const stopRecording = () => { 
        if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
            setCountdown(null);
            cleanupStreams();
            resetScreenShareState();
            setupPreviewStreams();
            return;
        }
        mediaRecorderRef.current?.stop(); 
    };

    const startLiveStreaming = async (config: LiveStreamConfig) => {
        if (isRecording || isStreaming) return;

        if (!window.recorderDesktop?.startYouTubeStream || !window.recorderDesktop?.sendYouTubeStreamChunk || !window.recorderDesktop?.stopYouTubeStream) {
            const message = 'YouTube live streaming is available in the Electron desktop app.';
            setError(message);
            setStreamStatus('error');
            setStreamStatusMessage(message);
            return;
        }

        setError(null);
        setStreamStatus('connecting');
        setStreamStatusMessage('Opening YouTube stream...');
        streamHadErrorRef.current = false;

        try {
            const { canvasStream, mimeType } = await prepareCanvasCapture(true);
            const targetVideoBitrate = bitrateToBitsPerSecond(config.videoBitrate, getRecommendedVideoBitrate(settings));
            const targetAudioBitrate = bitrateToBitsPerSecond(config.audioBitrate, 192000);

            await window.recorderDesktop.startYouTubeStream({
                ...config,
                videoBitrate: bitsPerSecondToBitrateValue(targetVideoBitrate),
                audioBitrate: bitsPerSecondToBitrateValue(targetAudioBitrate),
                frameRate: settings.frameRate,
            });

            streamChunkQueueRef.current = Promise.resolve();
            streamingRecorderRef.current = new MediaRecorder(canvasStream, {
                mimeType,
                videoBitsPerSecond: targetVideoBitrate,
                audioBitsPerSecond: targetAudioBitrate,
            });

            streamingRecorderRef.current.ondataavailable = (event) => {
                if (event.data.size <= 0) return;

                streamChunkQueueRef.current = streamChunkQueueRef.current
                    .then(async () => {
                        const buffer = await event.data.arrayBuffer();
                        window.recorderDesktop?.sendYouTubeStreamChunk?.(buffer);
                    })
                    .catch((sendError) => {
                        console.error('Failed to send live stream chunk:', sendError);
                    });
            };

            streamingRecorderRef.current.onstop = async () => {
                await streamChunkQueueRef.current.catch(console.error);
                await window.recorderDesktop?.stopYouTubeStream?.();
                streamingRecorderRef.current = null;
                setIsStreaming(false);
                setStreamingTime(0);

                if (!streamHadErrorRef.current) {
                    setStreamStatus('idle');
                    setStreamStatusMessage(null);
                }

                cleanupStreams();
                resetScreenShareState();
                setupPreviewStreams(false);
            };

            streamingRecorderRef.current.start(250);
            setIsStreaming(true);
            setStreamingTime(0);
        } catch (err) {
            console.error("Failed to start YouTube live stream:", err);
            const message = err instanceof Error ? err.message : "Failed to start YouTube live stream.";
            setError(message);
            setStreamStatus('error');
            setStreamStatusMessage(message);
            streamHadErrorRef.current = true;
            await window.recorderDesktop?.stopYouTubeStream?.();
            cleanupStreams();
            resetScreenShareState();
            if (!isRecording) setupPreviewStreams(false);
        }
    };

    const stopLiveStreaming = () => {
        setStreamStatus('stopping');
        setStreamStatusMessage('Ending YouTube stream...');

        if (streamingRecorderRef.current && streamingRecorderRef.current.state !== 'inactive') {
            streamingRecorderRef.current.stop();
            return;
        }

        window.recorderDesktop?.stopYouTubeStream?.();
        streamingRecorderRef.current = null;
        setIsStreaming(false);
        setStreamingTime(0);
        cleanupStreams();
        resetScreenShareState();
        setupPreviewStreams(false);
    };

    const pauseRecording = () => { mediaRecorderRef.current?.pause(); setIsPaused(true); };
    const resumeRecording = () => { mediaRecorderRef.current?.resume(); setIsPaused(false); };
    
    const changeScreen = async () => {
        if (!isRecording && !isStreaming) return;
        try {
            const { width, height } = getCanvasDimensions(settings);

            const newStream = await getScreenCaptureStream(width, height, settings.frameRate, requestScreenSource);
            
            // Stop old tracks
            screenStreamRef.current?.getTracks().forEach(t => t.stop());
            
            screenStreamRef.current = newStream;
            screenVideoRef.current.srcObject = newStream;
            await screenVideoRef.current.play();

            // Add ended listener to new stream
            newStream.getVideoTracks()[0].onended = () => {
                if (streamingRecorderRef.current && streamingRecorderRef.current.state === 'recording') {
                    stopLiveStreaming();
                } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                    stopRecording();
                }
            };
        } catch (err) {
            console.error("Change screen failed:", err);
        }
    };

    return { 
        isRecording, 
        isPaused, 
        isStreaming,
        recordingTime, 
        streamingTime,
        countdown,
        isCountingDown,
        streamStatus,
        streamStatusMessage,
        startRecording, 
        stopRecording, 
        pauseRecording, 
        resumeRecording,
        startLiveStreaming,
        stopLiveStreaming,
        changeScreen,
        clearDrawing, 
        startDrawing, 
        addDrawingPoint, 
        stopDrawing, 
        onDrawingMouseMove, 
        error 
    };
};

// --- Drawing Helpers ---
interface WebcamRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

interface ScreenOverlayRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

let webcamProcessingCanvas: HTMLCanvasElement | null = null;
let webcamProcessingCtx: CanvasRenderingContext2D | null = null;

function clampByte(value: number): number {
    return Math.max(0, Math.min(255, value));
}

async function applyNeutralCameraSettings(track?: MediaStreamTrack) {
    if (!track || typeof track.getCapabilities !== 'function') return;

    try {
        const capabilities = track.getCapabilities() as any;
        const advanced: any[] = [];

        if (capabilities.exposureMode?.includes?.('continuous')) {
            advanced.push({ exposureMode: 'continuous' });
        }
        if (capabilities.focusMode?.includes?.('continuous')) {
            advanced.push({ focusMode: 'continuous' });
        }
        if (capabilities.whiteBalanceMode?.includes?.('continuous')) {
            advanced.push({ whiteBalanceMode: 'continuous' });
        }
        if (advanced.length > 0) {
            await track.applyConstraints({ advanced } as any);
        }
    } catch (error) {
        console.info('Camera hardware auto controls are not available in this browser.', error);
    }
}

async function getScreenCaptureStream(
    width: number,
    height: number,
    frameRate: number,
    requestScreenSource?: () => Promise<DesktopCaptureSource | null>
): Promise<MediaStream> {
    if (window.recorderDesktop && requestScreenSource) {
        const source = await requestScreenSource();
        if (!source) {
            throw new Error('Screen selection was cancelled.');
        }

        if (window.recorderDesktop.selectScreenSource) {
            await window.recorderDesktop.selectScreenSource(source.id);

            const displayMediaOptions: DisplayMediaStreamOptions = {
                video: {
                    width: { ideal: width },
                    height: { ideal: height },
                    frameRate: { ideal: frameRate },
                },
                audio: false,
            };

            return navigator.mediaDevices.getDisplayMedia(displayMediaOptions);
        }

        const electronConstraints = {
            audio: false,
            video: {
                mandatory: {
                    chromeMediaSource: 'desktop',
                    chromeMediaSourceId: source.id,
                    minWidth: 640,
                    maxWidth: width,
                    minHeight: 360,
                    maxHeight: height,
                    maxFrameRate: frameRate,
                },
            },
        } as unknown as MediaStreamConstraints;

        return navigator.mediaDevices.getUserMedia(electronConstraints);
    }

    const screenConstraints: DisplayMediaStreamOptions = {
        video: {
            width: { ideal: width },
            height: { ideal: height },
            frameRate: { ideal: frameRate },
        },
    };

    try {
        return await navigator.mediaDevices.getDisplayMedia({
            ...screenConstraints,
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
            },
        });
    } catch (audioReqErr) {
        console.warn('Screen share with audio requested but failed, trying video only:', audioReqErr);
        return navigator.mediaDevices.getDisplayMedia(screenConstraints);
    }
}

function drawScreenCapture(
    ctx: CanvasRenderingContext2D, 
    img: HTMLVideoElement, 
    x: number, 
    y: number, 
    w: number, 
    h: number, 
    settings: Settings
) {
    const imgWidth = img.videoWidth;
    const imgHeight = img.videoHeight;
    if (imgWidth === 0 || imgHeight === 0) return;

    // Apply crop margins (percentage of height/width)
    const cropTopPercent = settings.screenCropTop || 0; // e.g. 0.1 for 10%
    const cropBottomPercent = settings.screenCropBottom || 0;
    const cropLeftPercent = settings.screenCropLeft || 0;
    const cropRightPercent = settings.screenCropRight || 0;

    const cropX = imgWidth * cropLeftPercent;
    const cropY = imgHeight * cropTopPercent;
    const croppedWidth = imgWidth * (1 - cropLeftPercent - cropRightPercent);
    const croppedHeight = imgHeight * (1 - cropTopPercent - cropBottomPercent);

    if (croppedWidth <= 0 || croppedHeight <= 0) return;

    const imgRatio = croppedWidth / croppedHeight;
    const rectRatio = w / h;
    let sx, sy, sw, sh;
    
    if (imgRatio > rectRatio) {
        sh = croppedHeight;
        sw = croppedHeight * rectRatio;
        sx = cropX + (croppedWidth - sw) / 2;
        sy = cropY;
    } else {
        sw = croppedWidth;
        sh = croppedWidth / rectRatio;
        sx = cropX;
        sy = cropY + (croppedHeight - sh) / 2;
    }
    
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLVideoElement, x: number, y: number, w: number, h: number, mirrored: boolean = false) {
    const imgWidth = img.videoWidth;
    const imgHeight = img.videoHeight;
    if (imgWidth === 0 || imgHeight === 0) return;

    const imgRatio = imgWidth / imgHeight;
    const rectRatio = w / h;
    let sx, sy, sw, sh;
    
    if (imgRatio > rectRatio) {
        sh = imgHeight;
        sw = imgHeight * rectRatio;
        sx = (imgWidth - sw) / 2;
        sy = 0;
    } else {
        sw = imgWidth;
        sh = imgWidth / rectRatio;
        sx = 0;
        sy = (imgHeight - sh) / 2;
    }
    
    ctx.save();
    if (mirrored) {
        ctx.translate(x + w, y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    } else {
        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    }
    ctx.restore();
}

function drawScreenOverlay(ctx: CanvasRenderingContext2D, rect: ScreenOverlayRect, settings: Settings, isStreaming: boolean = false, hideHeader: boolean = false) {
    const header = hideHeader ? '' : (settings.screenHeaderText ?? DEFAULT_SCREEN_HEADER_TEXT).trim();
    const disclaimer = (settings.screenDisclaimerText ?? DEFAULT_SCREEN_DISCLAIMER_TEXT).trim();
    if (!header && !disclaimer) return;

    const padX = Math.max(16, rect.width * 0.025);
    const headerFontSizeSetting = clampNumber(settings.screenHeaderFontSize, 18, 96, DEFAULT_SCREEN_HEADER_FONT_SIZE);
    const disclaimerFontSizeSetting = clampNumber(settings.screenDisclaimerFontSize, 12, 48, DEFAULT_SCREEN_DISCLAIMER_FONT_SIZE);
    const headerBandHeight = header ? Math.max(headerFontSizeSetting * 1.55, Math.max(34, rect.height * 0.065)) : 0;
    const disclaimerBandHeight = disclaimer ? Math.max(disclaimerFontSizeSetting * 2.3, Math.max(34, rect.height * 0.065)) : 0;
    
    // Premium Frosted Glassmorphism background colors (translucent overlays)
    const headerBackground = colorWithAlpha(settings.screenHeaderBackgroundColor ?? DEFAULT_SCREEN_HEADER_BACKGROUND_COLOR, 0.72);
    const disclaimerBackground = colorWithAlpha(settings.screenDisclaimerBackgroundColor ?? DEFAULT_SCREEN_DISCLAIMER_BACKGROUND_COLOR, 0.68);

    ctx.save();

    if (header) {
        ctx.save();
        // Frosted Glass base
        ctx.fillStyle = headerBackground;
        ctx.fillRect(rect.x, rect.y, rect.width, headerBandHeight);

        // Glowing gold thin bottom border
        const borderGrad = ctx.createLinearGradient(rect.x, 0, rect.x + rect.width, 0);
        borderGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        borderGrad.addColorStop(0.15, 'rgba(255, 215, 0, 0.15)');
        borderGrad.addColorStop(0.5, 'rgba(255, 215, 0, 0.65)');
        borderGrad.addColorStop(0.85, 'rgba(255, 215, 0, 0.15)');
        borderGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = borderGrad;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(rect.x, rect.y + headerBandHeight);
        ctx.lineTo(rect.x + rect.width, rect.y + headerBandHeight);
        ctx.stroke();
        
        const badgeWidth = headerFontSizeSetting * 2.3;

        // Draw pulsing LIVE indicator badge only when streaming
        if (isStreaming) {
            const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
            const dotRadius = Math.max(4, headerFontSizeSetting * 0.16);
            const badgeHeight = headerFontSizeSetting * 0.8;
            const badgeX = rect.x + padX;
            const badgeY = rect.y + (headerBandHeight - badgeHeight) / 2;

            // Pill-shape background for LIVE indicator
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.beginPath();
            ctx.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, badgeHeight / 2);
            ctx.fill();

            // Breathing live red dot
            ctx.fillStyle = `rgba(239, 68, 68, ${0.4 + pulse * 0.6})`;
            ctx.shadowColor = 'rgb(239, 68, 68)';
            ctx.shadowBlur = 4 + pulse * 6;
            ctx.beginPath();
            ctx.arc(badgeX + dotRadius * 2, badgeY + badgeHeight / 2, dotRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0; // reset shadow

            // "LIVE" text inside pill
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.font = `800 ${headerFontSizeSetting * 0.36}px sans-serif`;
            ctx.fillText('LIVE', badgeX + dotRadius * 3.8, badgeY + badgeHeight / 2);
        }

        // Draw centered Header text
        ctx.fillStyle = settings.screenHeaderTextColor ?? DEFAULT_SCREEN_HEADER_TEXT_COLOR;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Subtract space used by badge only if streaming to avoid text overlap
        const maxTextWidth = isStreaming 
            ? rect.width - (badgeWidth * 2) - (padX * 2)
            : rect.width - (padX * 2);
            
        const fontSize = fitCanvasFontSize(ctx, header, maxTextWidth, headerFontSizeSetting, 10, 700);
        ctx.font = `700 ${fontSize}px sans-serif`;
        ctx.fillText(header, rect.x + rect.width / 2, rect.y + headerBandHeight / 2, maxTextWidth);
        
        ctx.restore();
    }

    if (disclaimer) {
        ctx.save();
        const bottomY = rect.y + rect.height - disclaimerBandHeight;

        // Frosted Glass base
        ctx.fillStyle = disclaimerBackground;
        ctx.fillRect(rect.x, bottomY, rect.width, disclaimerBandHeight);

        // Glowing neon indigo thin top border
        const discBorderGrad = ctx.createLinearGradient(rect.x, 0, rect.x + rect.width, 0);
        discBorderGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        discBorderGrad.addColorStop(0.15, 'rgba(99, 102, 241, 0.15)');
        discBorderGrad.addColorStop(0.5, 'rgba(99, 102, 241, 0.65)');
        discBorderGrad.addColorStop(0.85, 'rgba(99, 102, 241, 0.15)');
        discBorderGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = discBorderGrad;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(rect.x, bottomY);
        ctx.lineTo(rect.x + rect.width, bottomY);
        ctx.stroke();

        // Disclaimer Text
        ctx.fillStyle = settings.screenDisclaimerTextColor ?? DEFAULT_SCREEN_DISCLAIMER_TEXT_COLOR;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fontSize = fitCanvasFontSize(ctx, disclaimer, rect.width - padX * 2, disclaimerFontSizeSetting, 10, 600);
        ctx.font = `600 ${fontSize}px sans-serif`;
        drawCenteredWrappedText(
            ctx,
            disclaimer,
            rect.x + rect.width / 2,
            bottomY + disclaimerBandHeight / 2,
            rect.width - padX * 2,
            disclaimerBandHeight * 0.72,
            fontSize
        );
        ctx.restore();
    }

    ctx.restore();
}

function drawGlobalHeader(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    rects: any,
    settings: Settings,
    isStreaming: boolean,
    logoImg: HTMLImageElement | null
) {
    const header = (settings.screenHeaderText ?? DEFAULT_SCREEN_HEADER_TEXT).trim();
    if (!header && !logoImg) return;

    const headerHeight = Math.round(canvasHeight * 0.11);

    ctx.save();

    // 1. Frosted Glass Banner background
    const headerBg = colorWithAlpha(settings.screenHeaderBackgroundColor ?? DEFAULT_SCREEN_HEADER_BACKGROUND_COLOR, 0.72);
    ctx.fillStyle = headerBg;
    ctx.fillRect(0, 0, canvasWidth, headerHeight);

    // Glowing gold bottom border line
    const borderGrad = ctx.createLinearGradient(0, 0, canvasWidth, 0);
    borderGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    borderGrad.addColorStop(0.15, 'rgba(255, 215, 0, 0.15)');
    borderGrad.addColorStop(0.5, 'rgba(255, 215, 0, 0.65)');
    borderGrad.addColorStop(0.85, 'rgba(255, 215, 0, 0.15)');
    borderGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, headerHeight);
    ctx.lineTo(canvasWidth, headerHeight);
    ctx.stroke();

    // Check if both screen and webcam are active in the layout
    const isDualMode = !!(rects.screen && rects.webcam);

    // 2. Draw centering header title (above the screen capture area)
    const headerFontSizeSetting = clampNumber(settings.screenHeaderFontSize, 18, 96, DEFAULT_SCREEN_HEADER_FONT_SIZE);
    
    let screenCenterX = canvasWidth / 2;
    let maxTextWidth = canvasWidth * 0.6;

    if (isDualMode && rects.screen) {
        screenCenterX = rects.screen.x + rects.screen.width / 2;
        maxTextWidth = rects.screen.width * 0.95;
    }

    if (header) {
        ctx.save();
        ctx.fillStyle = settings.screenHeaderTextColor ?? DEFAULT_SCREEN_HEADER_TEXT_COLOR;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Add a premium glow effect around the brand text
        ctx.shadowColor = 'rgba(255, 215, 0, 0.3)';
        ctx.shadowBlur = 10;

        const fontSize = fitCanvasFontSize(ctx, header, maxTextWidth, headerFontSizeSetting, 10, 700);
        ctx.font = `700 ${fontSize}px sans-serif`;
        
        ctx.fillText(header, screenCenterX, headerHeight / 2);
        ctx.restore();

        // 3. Pulsing LIVE indicator badge (if streaming)
        if (isStreaming) {
            ctx.save();
            const badgeWidth = headerFontSizeSetting * 2.3;
            const badgeHeight = headerFontSizeSetting * 0.8;
            const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
            const dotRadius = Math.max(4, headerFontSizeSetting * 0.16);

            // Measure actual text width to position the badge to its left cleanly
            ctx.font = `700 ${fontSize}px sans-serif`;
            const textWidth = ctx.measureText(header).width;
            const badgeX = screenCenterX - (textWidth / 2) - badgeWidth - 24;
            const badgeY = (headerHeight - badgeHeight) / 2;

            // Pill-shape background for LIVE indicator
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.beginPath();
            ctx.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, badgeHeight / 2);
            ctx.fill();

            // Breathing live red dot
            ctx.fillStyle = `rgba(239, 68, 68, ${0.4 + pulse * 0.6})`;
            ctx.shadowColor = 'rgb(239, 68, 68)';
            ctx.shadowBlur = 4 + pulse * 6;
            ctx.beginPath();
            ctx.arc(badgeX + dotRadius * 2, badgeY + badgeHeight / 2, dotRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0; // reset shadow

            // "LIVE" text inside pill
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.font = `800 ${headerFontSizeSetting * 0.36}px sans-serif`;
            ctx.fillText('LIVE', badgeX + dotRadius * 3.8, badgeY + badgeHeight / 2);
            ctx.restore();
        }
    }

    // 4. Draw Logo in the right side box (above the webcam area)
    if (logoImg) {
        ctx.save();

        let webcamCenterX = canvasWidth - 150; // Fallback: top right corner area
        let maxLogoWidth = 240;

        if (isDualMode && rects.webcam) {
            webcamCenterX = rects.webcam.x + rects.webcam.width / 2;
            maxLogoWidth = rects.webcam.width * 0.95;
        }

        const logoMaxHeight = headerHeight * 0.75;
        const imgRatio = logoImg.width / logoImg.height;

        let drawHeight = logoMaxHeight;
        let drawWidth = logoMaxHeight * imgRatio;

        if (drawWidth > maxLogoWidth) {
            drawWidth = maxLogoWidth;
            drawHeight = maxLogoWidth / imgRatio;
        }

        // Adjust position dynamically if not in dual mode to align beautifully with the right edge
        if (!isDualMode) {
            webcamCenterX = canvasWidth - (drawWidth / 2) - Math.max(20, canvasWidth * 0.025);
        }

        const logoX = webcamCenterX - drawWidth / 2;
        const logoY = (headerHeight - drawHeight) / 2;

        // Subtle drop shadow for logo integration
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;

        ctx.drawImage(logoImg, logoX, logoY, drawWidth, drawHeight);
        ctx.restore();
    }

    ctx.restore();
}

function fitCanvasFontSize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, preferredSize: number, minSize = 10, weight = 700) {
    let fontSize = Math.max(minSize, Math.round(preferredSize));
    while (fontSize > minSize) {
        ctx.font = `${weight} ${fontSize}px sans-serif`;
        if (ctx.measureText(text).width <= maxWidth) break;
        fontSize -= 1;
    }
    return fontSize;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
    const numeric = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    return Math.max(min, Math.min(max, numeric));
}

function colorWithAlpha(hexColor: string, alpha: number) {
    const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hexColor);
    if (!match) return `rgba(5, 10, 18, ${alpha})`;

    const r = parseInt(match[1], 16);
    const g = parseInt(match[2], 16);
    const b = parseInt(match[3], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawCenteredWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    centerX: number,
    centerY: number,
    maxWidth: number,
    maxHeight: number,
    fontSize: number
) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';

    words.forEach(word => {
        const next = current ? `${current} ${word}` : word;
        if (ctx.measureText(next).width <= maxWidth || !current) {
            current = next;
        } else {
            lines.push(current);
            current = word;
        }
    });
    if (current) lines.push(current);

    const lineHeight = fontSize * 1.25;
    const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
    const visibleLines = lines.slice(0, maxLines);
    if (lines.length > maxLines && visibleLines.length > 0) {
        const lastIndex = visibleLines.length - 1;
        let last = `${visibleLines[lastIndex]}...`;
        while (last.length > 3 && ctx.measureText(last).width > maxWidth) {
            last = `${last.slice(0, -4).trimEnd()}...`;
        }
        visibleLines[lastIndex] = last;
    }

    const totalHeight = (visibleLines.length - 1) * lineHeight;
    visibleLines.forEach((line, index) => {
        ctx.fillText(line, centerX, centerY - totalHeight / 2 + index * lineHeight, maxWidth);
    });
}

function drawWebcamBorder(ctx: CanvasRenderingContext2D, webcamRect: WebcamRect, settings: Settings, radius: number = 20) {
    if (!settings.webcamBorderEnabled || settings.webcamBorderWidth <= 0) {
        return;
    }
    
    ctx.save();
    ctx.strokeStyle = settings.webcamBorderColor;
    ctx.lineWidth = settings.webcamBorderWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const r = Math.min(radius, webcamRect.width / 4, webcamRect.height / 4);
    
    ctx.beginPath();
    ctx.roundRect(webcamRect.x, webcamRect.y, webcamRect.width, webcamRect.height, r);
    ctx.stroke();
    
    ctx.shadowBlur = 10;
    ctx.shadowColor = settings.webcamBorderColor;
    ctx.stroke();
    
    ctx.restore();
}

function drawWebcam(ctx: CanvasRenderingContext2D, webcamEl: HTMLVideoElement, settings: Settings, webcamRect: WebcamRect, radius: number = 20, filterString: string = 'none') {
    ctx.save();
    const r = Math.min(radius, webcamRect.width / 4, webcamRect.height / 4);
    
    // Draw beautiful soft webcam card drop shadow backing
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#0f172a'; // Slate dark card backing
    ctx.beginPath();
    ctx.roundRect(webcamRect.x, webcamRect.y, webcamRect.width, webcamRect.height, r);
    ctx.fill();
    ctx.restore();

    // Clip and draw the webcam video feed
    ctx.save();
    const rClip = Math.min(radius, webcamRect.width / 4, webcamRect.height / 4);
    ctx.beginPath();
    ctx.roundRect(webcamRect.x, webcamRect.y, webcamRect.width, webcamRect.height, rClip);
    ctx.clip();
    drawEnhancedWebcamImage(ctx, webcamEl, webcamRect.x, webcamRect.y, webcamRect.width, webcamRect.height, settings, filterString);
    ctx.restore();
}

function drawEnhancedWebcamImage(ctx: CanvasRenderingContext2D, img: HTMLVideoElement, x: number, y: number, w: number, h: number, settings: Settings, filterString: string) {
    const imgWidth = img.videoWidth;
    const imgHeight = img.videoHeight;
    if (imgWidth === 0 || imgHeight === 0) return;

    const imgRatio = imgWidth / imgHeight;
    const rectRatio = w / h;
    let sx, sy, sw, sh;

    if (imgRatio > rectRatio) {
        sh = imgHeight;
        sw = imgHeight * rectRatio;
        sx = (imgWidth - sw) / 2;
        sy = 0;
    } else {
        sw = imgWidth;
        sh = imgWidth / rectRatio;
        sx = 0;
        sy = (imgHeight - sh) / 2;
    }

    const shadowLift = settings.smartLighting ? Math.max(0, Math.min(1.5, settings.shadowLift ?? 0)) : 0;
    if (shadowLift <= 0) {
        ctx.save();
        if (filterString !== 'none') ctx.filter = filterString;
        drawCoverImage(ctx, img, x, y, w, h, settings.mirroredWebcam);
        ctx.restore();
        return;
    }

    const processWidth = Math.max(1, Math.min(960, Math.round(w)));
    const processHeight = Math.max(1, Math.round(processWidth * (h / w)));

    if (!webcamProcessingCanvas) {
        webcamProcessingCanvas = document.createElement('canvas');
        webcamProcessingCtx = webcamProcessingCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!webcamProcessingCtx) {
        drawCoverImage(ctx, img, x, y, w, h, settings.mirroredWebcam);
        return;
    }

    webcamProcessingCanvas.width = processWidth;
    webcamProcessingCanvas.height = processHeight;
    webcamProcessingCtx.save();
    webcamProcessingCtx.clearRect(0, 0, processWidth, processHeight);
    if (filterString !== 'none') webcamProcessingCtx.filter = filterString;
    webcamProcessingCtx.drawImage(img, sx, sy, sw, sh, 0, 0, processWidth, processHeight);
    webcamProcessingCtx.restore();

    const imageData = webcamProcessingCtx.getImageData(0, 0, processWidth, processHeight);
    const data = imageData.data;
    const gamma = 1 / (1 + shadowLift * 0.48);

    for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const shadowMask = Math.pow(Math.max(0, 1 - luma * 1.22), 1.35);
        const lift = shadowLift * shadowMask;

        data[i] = clampByte(255 * Math.pow(r / 255, gamma) + (255 - r) * lift * 0.42);
        data[i + 1] = clampByte(255 * Math.pow(g / 255, gamma) + (255 - g) * lift * 0.42);
        data[i + 2] = clampByte(255 * Math.pow(b / 255, gamma) + (255 - b) * lift * 0.38);
    }

    webcamProcessingCtx.putImageData(imageData, 0, 0);

    ctx.save();
    if (settings.mirroredWebcam) {
        ctx.translate(x + w, y);
        ctx.scale(-1, 1);
        ctx.drawImage(webcamProcessingCanvas, 0, 0, w, h);
    } else {
        ctx.drawImage(webcamProcessingCanvas, x, y, w, h);
    }
    ctx.restore();
}
