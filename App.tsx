import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { ControlPanel } from './components/ControlPanel';
import { PreviewWindow } from './components/PreviewWindow';
import { RecordingControls } from './components/RecordingControls';
import { PermissionsGate } from './components/PermissionsGate';
import { PostRecordingModal } from './components/PostRecordingModal';
import { ChevronLeftIcon, ChevronRightIcon } from './components/Icons';
import { useRecording } from './hooks/useRecording';
import type { Settings, RecordingProfile } from './types';
import { RecordingMode, AspectRatio, WebcamPosition, VideoFilter, LayoutMode, DrawingTool } from './types';
import {
    DEFAULT_SCREEN_DISCLAIMER_BACKGROUND_COLOR,
    DEFAULT_SCREEN_DISCLAIMER_FONT_SIZE,
    DEFAULT_SCREEN_DISCLAIMER_TEXT,
    DEFAULT_SCREEN_DISCLAIMER_TEXT_COLOR,
    DEFAULT_SCREEN_HEADER_BACKGROUND_COLOR,
    DEFAULT_SCREEN_HEADER_FONT_SIZE,
    DEFAULT_SCREEN_HEADER_TEXT,
    DEFAULT_SCREEN_HEADER_TEXT_COLOR
} from './types';

const DEFAULT_SETTINGS: Settings = {
    recordingMode: RecordingMode.WEBCAM_AND_SCREEN,
    aspectRatio: AspectRatio.RATIO_16_9,
    resolution: '1920x1080',
    frameRate: 30,
    audioSource: 'default',
    videoSource: 'default',
    webcamPosition: WebcamPosition.RIGHT,
    isScreenActive: false,
    webcamSize: 0.3,
    screenHeaderText: DEFAULT_SCREEN_HEADER_TEXT,
    screenDisclaimerText: DEFAULT_SCREEN_DISCLAIMER_TEXT,
    screenHeaderFontSize: DEFAULT_SCREEN_HEADER_FONT_SIZE,
    screenDisclaimerFontSize: DEFAULT_SCREEN_DISCLAIMER_FONT_SIZE,
    screenHeaderTextColor: DEFAULT_SCREEN_HEADER_TEXT_COLOR,
    screenDisclaimerTextColor: DEFAULT_SCREEN_DISCLAIMER_TEXT_COLOR,
    screenHeaderBackgroundColor: DEFAULT_SCREEN_HEADER_BACKGROUND_COLOR,
    screenDisclaimerBackgroundColor: DEFAULT_SCREEN_DISCLAIMER_BACKGROUND_COLOR,
    webcamBorderEnabled: true,
    webcamBorderColor: '#ffd700',
    webcamBorderWidth: 7,
    mirroredWebcam: true,
    autoSubtitles: false,
    videoFilter: VideoFilter.NONE,
    brightness: 1,
    contrast: 1,
    saturation: 1,
    smartLighting: false,
    shadowLift: 0,
    drawing: {
        isEnabled: false,
        tool: DrawingTool.PEN,
        color: '#ef4444',
        width: 12,
        isEraser: false,
        text: ''
    },
    layoutMode: LayoutMode.SIDEBAR,
    isPickingColor: false,
    screenCropTop: 0,
    screenCropBottom: 0,
    screenCropLeft: 0,
    screenCropRight: 0,
    noiseSuppression: true,
    echoCancellation: true,
    autoGainControl: true,
    vocalCrispness: false,
    noiseGate: false,
    micGain: 1.0
};

export default function App() {
    const [hasPermissions, setHasPermissions] = useState(() => {
        return localStorage.getItem('permissions_granted') === 'true';
    });

    useEffect(() => {
        const autoCheckPermissions = async () => {
            if (!navigator.mediaDevices) return;

            try {
                // 1. Check using Permissions API if available
                if (navigator.permissions && (navigator.permissions as any).query) {
                    try {
                        const cameraRes = await navigator.permissions.query({ name: 'camera' as any });
                        const micRes = await navigator.permissions.query({ name: 'microphone' as any });
                        
                        // If specifically denied, we should reflect that
                        if (cameraRes.state === 'denied' || micRes.state === 'denied') {
                            setHasPermissions(false);
                            localStorage.removeItem('permissions_granted');
                            return;
                        }

                        if (cameraRes.state === 'granted' && micRes.state === 'granted') {
                            setHasPermissions(true);
                            localStorage.setItem('permissions_granted', 'true');
                            return;
                        }
                    } catch (e) {
                        // Permissions query might not be supported for all types in all browsers
                    }
                }

                // 2. Check enumerateDevices - if labels aren't empty, we definitely have permission
                const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
                const hasVisibleLabels = devices.some(d => d.label !== '');
                
                if (hasVisibleLabels) {
                    setHasPermissions(true);
                    localStorage.setItem('permissions_granted', 'true');
                    return;
                }

                // If we were previously "granted" but now labels are empty, 
                // the browser or environment (iframe) might have revoked access.
                if (localStorage.getItem('permissions_granted') === 'true' && devices.length > 0 && !hasVisibleLabels) {
                    setHasPermissions(false);
                    localStorage.removeItem('permissions_granted');
                }
            } catch (err) {
                console.error("Auto permission check failed:", err);
            }
        };

        autoCheckPermissions();
        
        // Listen for internal storage changes or other tab changes
        const handleStorage = (e: StorageEvent) => {
            if (e.key === 'permissions_granted') {
                setHasPermissions(e.newValue === 'true');
            }
        };
        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);
    const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
    const [showInstallButton, setShowInstallButton] = useState(false);

    useEffect(() => {
        const handleBeforeInstallPrompt = (e: Event) => {
            e.preventDefault();
            setDeferredPrompt(e);
            setShowInstallButton(true);
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        };
    }, []);

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            setShowInstallButton(false);
        }
        setDeferredPrompt(null);
    };

    const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
    const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
    const [recordedVideo, setRecordedVideo] = useState<{ url: string; fileExtension: string; } | null>(null);
    const [profiles, setProfiles] = useState<RecordingProfile[]>(() => {
        const saved = localStorage.getItem('recording_profiles');
        return saved ? JSON.parse(saved) : [];
    });

    useEffect(() => {
        localStorage.setItem('recording_profiles', JSON.stringify(profiles));
    }, [profiles]);

    const saveProfile = (name: string) => {
        const newProfile: RecordingProfile = {
            id: crypto.randomUUID(),
            name,
            settings: { ...settings }
        };
        setProfiles(prev => [...prev, newProfile]);
    };

    const deleteProfile = (id: string) => {
        setProfiles(prev => prev.filter(p => p.id !== id));
    };

    const loadProfile = (profile: RecordingProfile) => {
        setSettings({
            ...DEFAULT_SETTINGS,
            ...profile.settings,
            screenHeaderText: profile.settings.screenHeaderText ?? DEFAULT_SETTINGS.screenHeaderText,
            screenDisclaimerText: profile.settings.screenDisclaimerText ?? DEFAULT_SETTINGS.screenDisclaimerText,
            screenHeaderFontSize: profile.settings.screenHeaderFontSize ?? DEFAULT_SETTINGS.screenHeaderFontSize,
            screenDisclaimerFontSize: profile.settings.screenDisclaimerFontSize ?? DEFAULT_SETTINGS.screenDisclaimerFontSize,
            screenHeaderTextColor: profile.settings.screenHeaderTextColor ?? DEFAULT_SETTINGS.screenHeaderTextColor,
            screenDisclaimerTextColor: profile.settings.screenDisclaimerTextColor ?? DEFAULT_SETTINGS.screenDisclaimerTextColor,
            screenHeaderBackgroundColor: profile.settings.screenHeaderBackgroundColor ?? DEFAULT_SETTINGS.screenHeaderBackgroundColor,
            screenDisclaimerBackgroundColor: profile.settings.screenDisclaimerBackgroundColor ?? DEFAULT_SETTINGS.screenDisclaimerBackgroundColor,
            drawing: {
                ...DEFAULT_SETTINGS.drawing,
                ...profile.settings.drawing,
            },
        });
    };

    const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);

    const resetSettings = () => {
        setSettings(DEFAULT_SETTINGS);
    };

    const canvasRef = useRef<HTMLCanvasElement>(null);

    const {
        isRecording,
        isPaused,
        recordingTime,
        countdown,
        isCountingDown,
        startRecording,
        stopRecording,
        pauseRecording,
        resumeRecording,
        changeScreen,
        clearDrawing,
        startDrawing,
        addDrawingPoint,
        stopDrawing,
        onDrawingMouseMove,
        error
    } = useRecording({
        settings,
        setSettings,
        canvasRef,
        onStop: (url, fileExtension) => setRecordedVideo({ url, fileExtension }),
        hasPermissions
    });

    const usesScreenCapture =
        settings.recordingMode === RecordingMode.SCREEN ||
        settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN;

    const handleStartDrawing = (x: number, y: number) => {
        if (settings.drawing.tool === DrawingTool.TEXT) {
            setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, text: '' } }));
        }
        startDrawing(x, y);
    };

    // If a permission error occurs during usage, reset our permission state so the gate can show again
    useEffect(() => {
        const checkActualAccess = async () => {
            if (hasPermissions) {
                const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
                const hasNoLabels = devices.length > 0 && devices.every(d => d.label === '');
                
                if (hasNoLabels) {
                    console.warn("Permissions seem granted but device names are hidden. Resetting state.");
                    localStorage.removeItem('permissions_granted');
                    setHasPermissions(false);
                }
            }
        };
        
        if (error && (error.includes("Permission") || error.includes("denied"))) {
            // Only reset if we were previously "granted" according to localStorage
            if (localStorage.getItem('permissions_granted') === 'true') {
                localStorage.removeItem('permissions_granted');
                // We'll let the user click "Reset Permissions" manually if they want, 
                // or we can auto-revert. Auto-revert is safer for the "stuck" state.
                setHasPermissions(false);
            }
        } else {
            // Periodic check for label visibility
            const interval = setInterval(checkActualAccess, 5000);
            return () => clearInterval(interval);
        }
    }, [error, hasPermissions]);

    const handleRetryPermissions = () => {
        localStorage.removeItem('permissions_granted');
        setHasPermissions(false);
    };

    const getDevices = useCallback(async () => {
        if (hasPermissions) {
            try {
                const devices = await navigator.mediaDevices.enumerateDevices();
                const audioInputDevices = devices.filter(device => device.kind === 'audioinput');
                const videoInputDevices = devices.filter(device => device.kind === 'videoinput');
                setAudioDevices(audioInputDevices);
                setVideoDevices(videoInputDevices);
            } catch (err) {
                console.error("Error enumerating devices:", err);
            }
        }
    }, [hasPermissions]);

    useEffect(() => {
        getDevices();

        navigator.mediaDevices.addEventListener('devicechange', getDevices);
        return () => {
            navigator.mediaDevices.removeEventListener('devicechange', getDevices);
        };
    }, [getDevices]);
    
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Alt + R to toggle recording
            if (e.altKey && e.key.toLowerCase() === 'r') {
                e.preventDefault();
                if (isRecording) {
                    stopRecording();
                } else if (!recordedVideo) {
                    startRecording();
                }
            }
            // D to toggle drawing
            if (e.key.toLowerCase() === 'd' && !['input', 'textarea'].includes((e.target as HTMLElement).tagName.toLowerCase())) {
                setSettings(prev => ({ 
                    ...prev, 
                    drawing: { ...prev.drawing, isEnabled: !prev.drawing.isEnabled } 
                }));
            }
            
            // Drawing tool shortcuts
            if (settings.drawing.isEnabled && !['input', 'textarea'].includes((e.target as HTMLElement).tagName.toLowerCase())) {
                const key = e.key.toLowerCase();
                if (key === 'v') setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, tool: DrawingTool.SELECT } }));
                if (key === 'p') setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, tool: DrawingTool.PEN } }));
                if (key === 's') setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, tool: DrawingTool.RECTANGLE } }));
                if (key === 'c') setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, tool: DrawingTool.CIRCLE } }));
                if (key === 't') setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, tool: DrawingTool.TEXT } }));
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isRecording, startRecording, stopRecording, recordedVideo]);

    const handlePermissionsGranted = () => {
        localStorage.setItem('permissions_granted', 'true');
        setHasPermissions(true);
    };

    if (!hasPermissions) {
        return <PermissionsGate onPermissionsGranted={handlePermissionsGranted} />;
    }

    return (
        <div className="h-screen bg-gray-900 text-gray-200 flex flex-col p-4 font-sans max-w-full overflow-hidden">
            <Header onInstall={handleInstallClick} showInstallButton={showInstallButton} />
            {error && (
                <div className="bg-red-500/90 text-white p-3 rounded-md mb-4 text-center flex flex-col sm:flex-row items-center justify-center gap-3 shadow-lg backdrop-blur-sm animate-in fade-in slide-in-from-top-4 duration-300">
                    <span className="text-sm font-medium">{error}</span>
                    <div className="flex gap-2">
                        <button 
                            onClick={handleRetryPermissions}
                            className="bg-white/20 hover:bg-white/30 text-white text-xs font-bold py-1.5 px-3 rounded transition-colors whitespace-nowrap"
                        >
                            Reset Permissions
                        </button>
                        <button 
                            onClick={() => window.open(window.location.href, '_blank')}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-1.5 px-3 rounded transition-colors whitespace-nowrap shadow-sm"
                        >
                            Open in New Tab
                        </button>
                    </div>
                </div>
            )}
            <main className="flex-grow flex gap-4 overflow-hidden relative">
                <div 
                    style={{ 
                        width: isSidebarOpen ? `${settings.webcamSize * 100}%` : '0',
                        minWidth: isSidebarOpen ? '300px' : '0'
                    }} 
                    className={`h-full transition-all duration-300 ease-in-out shrink-0 overflow-hidden flex flex-col ${!isSidebarOpen ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
                >
                    <ControlPanel 
                        settings={settings} 
                        setSettings={setSettings} 
                        audioDevices={audioDevices}
                        videoDevices={videoDevices}
                        isRecording={isRecording}
                        profiles={profiles}
                        onSaveProfile={saveProfile}
                        onDeleteProfile={deleteProfile}
                        onLoadProfile={loadProfile}
                        onResetSettings={resetSettings}
                    />
                </div>

                {/* Toggle Button */}
                <div className="flex items-center -ml-4 z-40">
                    <button 
                        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                        className="bg-gray-800 border border-gray-700 p-1.5 rounded-md hover:bg-gray-700 transition-colors shadow-xl h-10 flex items-center justify-center -ml-1 border-l-0 rounded-l-none"
                        title={isSidebarOpen ? "Collapse Panel" : "Expand Panel"}
                    >
                        {isSidebarOpen ? <ChevronLeftIcon className="w-5 h-5 text-gray-400" /> : <ChevronRightIcon className="w-5 h-5 text-indigo-400" />}
                    </button>
                </div>

                <div 
                    className="flex flex-col flex-grow gap-4 overflow-hidden transition-all duration-300"
                >
                    <PreviewWindow 
                        canvasRef={canvasRef} 
                        isPickingColor={settings.isPickingColor}
                        drawingSettings={settings.drawing}
                        settings={settings}
                        onUpdateSettings={(newSettings) => setSettings(prev => ({ ...prev, ...newSettings }))}
                        onStartDrawing={handleStartDrawing}
                        onAddPoint={addDrawingPoint}
                        onStopDrawing={stopDrawing}
                        onMouseMove={onDrawingMouseMove}
                        onClearDrawing={clearDrawing}
                        onToggleDrawing={(enabled) => setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, isEnabled: enabled } }))}
                        onUpdateDrawingSettings={(newSettings) => setSettings(prev => ({ ...prev, drawing: { ...prev.drawing, ...newSettings } }))}
                    />
                    <RecordingControls
                        isRecording={isRecording}
                        isPaused={isPaused}
                        recordingTime={recordingTime}
                        isCountingDown={isCountingDown}
                        onStart={startRecording}
                        onStop={stopRecording}
                        onPause={pauseRecording}
                        onResume={resumeRecording}
                        onChangeScreen={usesScreenCapture ? changeScreen : undefined}
                    />
                </div>
            </main>
            {recordedVideo && (
                <PostRecordingModal 
                    videoUrl={recordedVideo.url}
                    fileExtension={recordedVideo.fileExtension}
                    onClose={() => setRecordedVideo(null)}
                />
            )}
            {isCountingDown && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md">
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                        <div className="text-[12rem] font-bold text-white drop-shadow-2xl animate-pulse">
                            {countdown}
                        </div>
                        <div className="text-2xl font-bold text-red-500 uppercase tracking-widest mt-4">
                            Get Ready!
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
