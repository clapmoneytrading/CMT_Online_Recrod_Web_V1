import React, { useRef, useState } from 'react';
import type { Settings, RecordingProfile } from '../types';
import { RecordingMode, AspectRatio, WebcamPosition, VideoFilter, LayoutMode } from '../types';
import { CogIcon, VideoCameraIcon, ComputerDesktopIcon, PhotoIcon, ArrowUpTrayIcon, EyeDropperIcon, XMarkIcon, MicrophoneIcon, Squares2X2Icon } from './Icons';
import { useAudioLevel } from '../hooks/useAudioLevel';

interface AudioMeterProps {
    deviceId: string;
}

const AudioMeter: React.FC<AudioMeterProps> = ({ deviceId }) => {
    const level = useAudioLevel(deviceId);
    
    return (
        <div className="flex items-center gap-2 mt-2">
            <MicrophoneIcon className={`w-4 h-4 ${level > 5 ? 'text-green-400' : 'text-gray-500'}`} />
            <div className="flex-grow h-2 bg-gray-900 rounded-full overflow-hidden border border-gray-700">
                <div 
                    className="h-full bg-gradient-to-r from-green-500 via-yellow-400 to-red-500 transition-all duration-75"
                    style={{ width: `${level}%` }}
                />
            </div>
            <span className="text-[10px] text-gray-500 font-mono w-6 text-right">
                {Math.round(level)}%
            </span>
        </div>
    );
};

interface ControlPanelProps {
    settings: Settings;
    setSettings: React.Dispatch<React.SetStateAction<Settings>>;
    audioDevices: MediaDeviceInfo[];
    videoDevices: MediaDeviceInfo[];
    isRecording: boolean;
    profiles: RecordingProfile[];
    onSaveProfile: (name: string) => void;
    onDeleteProfile: (id: string) => void;
    onLoadProfile: (profile: RecordingProfile) => void;
    onResetSettings: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ 
    settings, 
    setSettings, 
    audioDevices, 
    videoDevices, 
    isRecording, 
    profiles,
    onSaveProfile,
    onDeleteProfile,
    onLoadProfile,
    onResetSettings
}) => {
    const [profileName, setProfileName] = useState('');

    const handleSettingChange = <K extends keyof Settings>(key: K, value: Settings[K]) => {
        setSettings(prev => {
            if (key === 'recordingMode') {
                const recordingMode = value as Settings['recordingMode'];
                return {
                    ...prev,
                    recordingMode,
                    isScreenActive: recordingMode === RecordingMode.SCREEN,
                };
            }

            return { ...prev, [key]: value };
        });
    };

    const applyLightingPreset = (brightness: number, contrast: number, saturation: number, shadowLift: number) => {
        setSettings(prev => ({
            ...prev,
            brightness,
            contrast,
            saturation,
            smartLighting: shadowLift > 0,
            shadowLift,
            videoFilter: VideoFilter.NONE,
        }));
    };

    return (
        <div className="bg-gray-800 rounded-lg p-4 flex flex-col gap-6 h-full overflow-y-auto custom-scrollbar">
            <div className="flex items-center gap-2 text-lg font-bold border-b border-gray-700 pb-2">
                <CogIcon className="w-6 h-6 text-indigo-400" />
                <span>Control Panel</span>
            </div>

            {/* Recording Mode */}
            <div className="space-y-4">
                <div className="space-y-2">
                    <label className="font-semibold text-gray-300">Recording Mode</label>
                    <div className="grid grid-cols-1 gap-2">
                        <ModeButton icon={<VideoCameraIcon />} label="Webcam Only" value={RecordingMode.WEBCAM} settings={settings} onClick={handleSettingChange} disabled={isRecording}/>
                        <ModeButton icon={<ComputerDesktopIcon />} label="Screen Only" value={RecordingMode.SCREEN} settings={settings} onClick={handleSettingChange} disabled={isRecording}/>
                        <ModeButton icon={<PhotoIcon />} label="Webcam & Screen" value={RecordingMode.WEBCAM_AND_SCREEN} settings={settings} onClick={handleSettingChange} disabled={isRecording}/>
                    </div>
                </div>

                {settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN && (
                    <div className="space-y-4 pt-2 border-t border-gray-700/50">
                        <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">Layout Type</label>
                        <div className="grid grid-cols-1 gap-2">
                            <button
                                onClick={() => handleSettingChange('layoutMode', LayoutMode.PIP)}
                                className={`flex items-center gap-3 p-2.5 rounded-md text-sm font-medium transition-all ${settings.layoutMode === LayoutMode.PIP ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'bg-gray-700/50 text-gray-400 hover:bg-gray-700'}`}
                            >
                                <Squares2X2Icon className="w-4 h-4" />
                                <span>PIP (Overlay)</span>
                            </button>
                            <button
                                onClick={() => handleSettingChange('layoutMode', LayoutMode.SIDEBAR)}
                                className={`flex items-center gap-3 p-2.5 rounded-md text-sm font-medium transition-all ${settings.layoutMode === LayoutMode.SIDEBAR ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'bg-gray-700/50 text-gray-400 hover:bg-gray-700'}`}
                            >
                                <div className="w-4 h-4 flex border border-current rounded-[1px] overflow-hidden shrink-0">
                                    <div className="w-1/3 bg-current opacity-50 h-full"></div>
                                    <div className="w-2/3 h-full"></div>
                                </div>
                                <span>Sidebar (30/70)</span>
                            </button>
                        </div>

                        <div className="flex items-center justify-between bg-gray-700/50 p-3 rounded-md border border-gray-700">
                            <div className="flex flex-col gap-1">
                                <span className="text-sm font-semibold text-gray-300">Active Screen Share</span>
                                <span className={`self-start rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${settings.isScreenActive ? 'bg-green-500/15 text-green-300' : 'bg-gray-900 text-gray-500 border border-gray-700'}`}>
                                    {settings.isScreenActive ? 'On' : 'Off'}
                                </span>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                    type="checkbox" 
                                    className="sr-only peer" 
                                    checked={settings.isScreenActive} 
                                    onChange={(e) => handleSettingChange('isScreenActive', e.target.checked)}
                                />
                                <div className="w-11 h-6 bg-gray-600 rounded-full peer peer-focus:ring-2 peer-focus:ring-indigo-500 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                            </label>
                        </div>

                        <div className="space-y-2 p-3 bg-gray-900/30 rounded-md border border-gray-700/50">
                            <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">Webcam Height / Shape</label>
                            <div className="grid grid-cols-4 gap-1.5">
                                {[
                                    { label: 'Wide', value: '4:3' },
                                    { label: 'Square', value: '1:1' },
                                    { label: 'Tall', value: '3:4' },
                                    { label: 'Full Y', value: '16:9' }
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        onClick={() => handleSettingChange('webcamAspectRatio', opt.value as any)}
                                        className={`py-1.5 rounded text-[10px] font-bold transition-colors ${settings.webcamAspectRatio === opt.value ? 'bg-indigo-600 text-white shadow-md' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'}`}
                                        title={opt.label}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN && (
                    <div className="space-y-3">
                        {settings.isScreenActive && (
                            <div className="space-y-4 p-3 bg-gray-900/30 rounded-md border border-gray-700/50">
                                {settings.layoutMode === LayoutMode.PIP && (
                                    <div className="space-y-2">
                                        <label htmlFor="webcam-size" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Webcam Size: {Math.round(settings.webcamSize * 100)}%</label>
                                        <input 
                                            type="range" 
                                            id="webcam-size" 
                                            min="0.1" 
                                            max="0.5" 
                                            step="0.01" 
                                            value={settings.webcamSize} 
                                            onChange={(e) => handleSettingChange('webcamSize', parseFloat(e.target.value))} 
                                            className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" 
                                        />
                                    </div>
                                )}

                                {settings.layoutMode === LayoutMode.SIDEBAR && (
                                    <div className="space-y-2">
                                        <label htmlFor="sidebar-width" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Sidebar Width: {Math.round(settings.webcamSize * 100)}%</label>
                                        <input 
                                            type="range" 
                                            id="sidebar-width" 
                                            min="0.1" 
                                            max="0.5" 
                                            step="0.01" 
                                            value={settings.webcamSize} 
                                            onChange={(e) => handleSettingChange('webcamSize', parseFloat(e.target.value))} 
                                            className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" 
                                        />
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                        {settings.layoutMode === LayoutMode.PIP ? 'Webcam Position' : 'Sidebar Side'}
                                    </label>
                                    <div className="grid grid-cols-3 gap-2">
                                        <button
                                            onClick={() => handleSettingChange('webcamPosition', WebcamPosition.LEFT)}
                                            className={`py-1.5 px-2 rounded text-xs font-bold transition-colors ${settings.webcamPosition === WebcamPosition.LEFT ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'}`}
                                        >
                                            {settings.layoutMode === LayoutMode.PIP ? 'Left' : 'Left Side'}
                                        </button>
                                        {settings.layoutMode === LayoutMode.PIP && (
                                            <button
                                                onClick={() => handleSettingChange('webcamPosition', WebcamPosition.CENTER)}
                                                className={`py-1.5 px-2 rounded text-xs font-bold transition-colors ${settings.webcamPosition === WebcamPosition.CENTER ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'}`}
                                            >
                                                Center
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleSettingChange('webcamPosition', WebcamPosition.RIGHT)}
                                            className={`py-1.5 px-2 rounded text-xs font-bold transition-colors ${settings.webcamPosition === WebcamPosition.RIGHT ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'}`}
                                        >
                                            {settings.layoutMode === LayoutMode.PIP ? 'Right' : 'Right Side'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Quality Settings */}
            <div className="space-y-2">
                 <label className="font-semibold text-gray-300">Quality & Format</label>
                 <div className="grid grid-cols-2 gap-2">
                    <button
                        onClick={() => handleSettingChange('aspectRatio', AspectRatio.RATIO_16_9)}
                        disabled={isRecording}
                        className={`py-2 px-3 rounded-md text-sm font-medium transition-colors ${settings.aspectRatio === AspectRatio.RATIO_16_9 ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}
                    >
                        16:9 Landscape
                    </button>
                    <button
                        onClick={() => handleSettingChange('aspectRatio', AspectRatio.RATIO_9_16)}
                        disabled={isRecording}
                        className={`py-2 px-3 rounded-md text-sm font-medium transition-colors ${settings.aspectRatio === AspectRatio.RATIO_9_16 ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}
                    >
                        9:16 Portrait
                    </button>
                 </div>

                <select 
                    value={settings.resolution}
                    onChange={(e) => handleSettingChange('resolution', e.target.value)}
                    disabled={isRecording}
                    className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <option value="1280x720">720p (1280x720)</option>
                    <option value="1920x1080">1080p (1920x1080)</option>
                    <option value="2560x1440">1440p (2560x1440)</option>
                    <option value="3840x2160">4K (3840x2160)</option>
                </select>
                <select
                    value={settings.frameRate}
                    onChange={(e) => handleSettingChange('frameRate', parseInt(e.target.value))}
                    disabled={isRecording}
                    className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <option value={24}>24 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                </select>
            </div>
            
             {/* Video Source */}
            {(settings.recordingMode === RecordingMode.WEBCAM || settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN) && (
                <div className="space-y-2">
                    <label htmlFor="video-source" className="font-semibold text-gray-300">Webcam Source</label>
                    <select
                        id="video-source"
                        value={settings.videoSource}
                        onChange={(e) => handleSettingChange('videoSource', e.target.value)}
                        disabled={isRecording || videoDevices.length === 0}
                        className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                        <option value="default">Default Webcam</option>
                        {videoDevices.map((device, index) => (
                            <option key={device.deviceId} value={device.deviceId}>
                                {device.label || `Camera ${index + 1}`}
                            </option>
                        ))}
                    </select>
                </div>
            )}

             {/* Audio Source */}
            <div className="space-y-2">
                <label htmlFor="audio-source" className="font-semibold text-gray-300">Audio Source</label>
                <select
                    id="audio-source"
                    value={settings.audioSource}
                    onChange={(e) => handleSettingChange('audioSource', e.target.value)}
                    disabled={isRecording}
                    className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <option value="default">Default Microphone</option>
                    {audioDevices.map(device => (
                        <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${device.deviceId.slice(0, 5)}`}</option>
                    ))}
                     <option value="none">No Audio</option>
                </select>
                {audioDevices.length > 0 && audioDevices.every(d => !d.label) && (
                    <button 
                        onClick={() => {
                            navigator.mediaDevices.getUserMedia({ audio: true, video: true })
                                .then(s => s.getTracks().forEach(t => t.stop()))
                                .then(() => window.location.reload());
                        }}
                        className="w-full mt-1 text-[10px] bg-red-900/30 text-red-400 py-1 px-2 rounded border border-red-900/50 hover:bg-red-900/50 transition-colors"
                    >
                        ⚠ Names hidden. Click to request full access.
                    </button>
                )}
                {!isRecording && settings.audioSource !== 'none' && (
                    <>
                        <AudioMeter deviceId={settings.audioSource} />
                        <div className="flex flex-wrap gap-1.5 mt-2.5">
                            <span 
                                className={`text-[9px] font-semibold px-2 py-0.5 rounded border flex items-center gap-1.5 shrink-0 transition-all duration-250 ${
                                    settings.noiseSuppression 
                                        ? 'bg-green-500/10 text-green-300 border-green-500/25 shadow-[0_0_8px_rgba(34,197,94,0.05)]' 
                                        : 'bg-gray-800 text-gray-500 border-gray-700'
                                }`} 
                                title={settings.noiseSuppression ? "Actively filtering out background hums and buzzes" : "Built-in Noise Suppression is disabled"}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${settings.noiseSuppression ? 'bg-green-450 animate-pulse' : 'bg-gray-600'}`}></span>
                                Noise Suppression
                            </span>
                            <span 
                                className={`text-[9px] font-semibold px-2 py-0.5 rounded border flex items-center gap-1.5 shrink-0 transition-all duration-250 ${
                                    settings.echoCancellation 
                                        ? 'bg-green-500/10 text-green-300 border-green-500/25 shadow-[0_0_8px_rgba(34,197,94,0.05)]' 
                                        : 'bg-gray-800 text-gray-500 border-gray-700'
                                }`} 
                                title={settings.echoCancellation ? "Acoustic echo cancellation active" : "Built-in Echo Cancellation is disabled"}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${settings.echoCancellation ? 'bg-green-450 animate-pulse' : 'bg-gray-600'}`}></span>
                                Echo Cancellation
                            </span>
                            <span 
                                className={`text-[9px] font-semibold px-2 py-0.5 rounded border flex items-center gap-1.5 shrink-0 transition-all duration-250 ${
                                    settings.autoGainControl 
                                        ? 'bg-green-500/10 text-green-300 border-green-500/25 shadow-[0_0_8px_rgba(34,197,94,0.05)]' 
                                        : 'bg-gray-800 text-gray-500 border-gray-700'
                                }`} 
                                title={settings.autoGainControl ? "Auto gain actively leveling your volume" : "Built-in Auto Gain Control is disabled"}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${settings.autoGainControl ? 'bg-green-450 animate-pulse' : 'bg-gray-600'}`}></span>
                                Auto Gain Control
                            </span>
                        </div>

                        {/* Audio Tuning & Voice Optimization Sub-section */}
                        <div className="mt-4 pt-3.5 border-t border-gray-700/60 space-y-4">
                            <label className="text-[10px] font-extrabold text-indigo-400 uppercase tracking-widest block">Voice Optimization & DSP</label>
                            
                            {/* Microphone Gain / Boost Slider */}
                            <div className="space-y-1">
                                <div className="flex justify-between text-xs font-semibold text-gray-300">
                                    <span>Mic Input Boost</span>
                                    <span className="text-indigo-400 font-bold bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">{Math.round(settings.micGain * 100)}%</span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="2" 
                                    step="0.05" 
                                    value={settings.micGain} 
                                    onChange={(e) => handleSettingChange('micGain', parseFloat(e.target.value))} 
                                    className="w-full h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer text-indigo-500 accent-indigo-500 focus:outline-none" 
                                />
                                <span className="text-[10px] text-gray-500 block leading-tight">Increase or decrease microphone input volume manually.</span>
                            </div>

                            {/* Vocal Crispness EQ Peaking Filter */}
                            <div className="flex items-start justify-between gap-3 pt-1">
                                <div className="space-y-0.5">
                                    <span className="text-xs font-bold text-gray-200 block">Vocal Crispness (Studio EQ)</span>
                                    <span className="text-[10px] text-gray-500 block leading-tight">Boosts speech presence (+4dB at 3kHz) & cuts low-end structural rumble below 100Hz.</span>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                                    <input 
                                        type="checkbox" 
                                        checked={settings.vocalCrispness} 
                                        onChange={(e) => handleSettingChange('vocalCrispness', e.target.checked)}
                                        className="sr-only peer" 
                                    />
                                    <div className="w-8 h-4 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-650"></div>
                                </label>
                            </div>

                            {/* Noise Gate */}
                            <div className="flex items-start justify-between gap-3 pt-1">
                                <div className="space-y-0.5">
                                    <span className="text-xs font-bold text-gray-200 block">Ambient Noise Gate</span>
                                    <span className="text-[10px] text-gray-500 block leading-tight">Silences microphone completely when you are silent to eliminate keyboard clicks & fan hum.</span>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                                    <input 
                                        type="checkbox" 
                                        checked={settings.noiseGate} 
                                        onChange={(e) => handleSettingChange('noiseGate', e.target.checked)}
                                        className="sr-only peer" 
                                    />
                                    <div className="w-8 h-4 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-650"></div>
                                </label>
                            </div>

                            {/* Built-in Hardware Toggles */}
                            <div className="pt-3.5 border-t border-gray-800 space-y-2.5">
                                <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest block">Built-in Hardware Filters</span>
                                
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-300 font-medium">Hardware Noise Suppression</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            checked={settings.noiseSuppression} 
                                            onChange={(e) => handleSettingChange('noiseSuppression', e.target.checked)}
                                            className="sr-only peer" 
                                        />
                                        <div className="w-7 h-3.5 bg-gray-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-600"></div>
                                    </label>
                                </div>

                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-300 font-medium">Acoustic Echo Cancellation</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            checked={settings.echoCancellation} 
                                            onChange={(e) => handleSettingChange('echoCancellation', e.target.checked)}
                                            className="sr-only peer" 
                                        />
                                        <div className="w-7 h-3.5 bg-gray-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-600"></div>
                                    </label>
                                </div>

                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-gray-300 font-medium">Automatic Gain Control</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            checked={settings.autoGainControl} 
                                            onChange={(e) => handleSettingChange('autoGainControl', e.target.checked)}
                                            className="sr-only peer" 
                                        />
                                        <div className="w-7 h-3.5 bg-gray-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-600"></div>
                                    </label>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* Video Filters */}
            <div className="space-y-4 pt-3 border-t border-gray-700">
                <label className="font-semibold text-gray-300">Display Filters & Enhancements</label>
                
                <div className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Brightness: {Math.round(settings.brightness * 100)}%</label>
                        <input type="range" min="0" max="3" step="0.01" value={settings.brightness} onChange={(e) => handleSettingChange('brightness', parseFloat(e.target.value))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer mt-1" />
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Contrast: {Math.round(settings.contrast * 100)}%</label>
                        <input type="range" min="0" max="2" step="0.01" value={settings.contrast} onChange={(e) => handleSettingChange('contrast', parseFloat(e.target.value))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer mt-1" />
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Color Intensity: {Math.round(settings.saturation * 100)}%</label>
                        <input type="range" min="0" max="2" step="0.01" value={settings.saturation} onChange={(e) => handleSettingChange('saturation', parseFloat(e.target.value))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer mt-1" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <button
                            onClick={() => applyLightingPreset(1, 1, 1, 0)}
                            className="py-1.5 px-2 rounded text-xs font-bold bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors"
                        >
                            Natural
                        </button>
                        <button
                            onClick={() => applyLightingPreset(1.45, 0.9, 1.08, 1.15)}
                            className="py-1.5 px-2 rounded text-xs font-bold bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors"
                        >
                            Low Light
                        </button>
                        <button
                            onClick={() => applyLightingPreset(1.75, 0.82, 1.05, 1.45)}
                            className="py-1.5 px-2 rounded text-xs font-bold bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors"
                        >
                            Backlit
                        </button>
                    </div>
                    <div className="flex items-center justify-between bg-gray-700/40 p-2 rounded-md border border-gray-700">
                        <div className="flex flex-col">
                            <span className="text-xs font-semibold text-gray-300">Smart Face Lighting</span>
                            <span className="text-[10px] text-gray-500">Brightens shadows without blowing out the wall</span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={Boolean(settings.smartLighting)}
                                onChange={(e) => handleSettingChange('smartLighting', e.target.checked)}
                            />
                            <div className="w-10 h-5 bg-gray-600 rounded-full peer peer-focus:ring-2 peer-focus:ring-indigo-500 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                        </label>
                    </div>
                    {settings.smartLighting && (
                        <div>
                            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Shadow Recovery: {Math.round((settings.shadowLift ?? 0) * 100)}%</label>
                            <input type="range" min="0" max="1.5" step="0.01" value={settings.shadowLift ?? 0} onChange={(e) => handleSettingChange('shadowLift', parseFloat(e.target.value))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer mt-1" />
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-2 mt-4">
                    {Object.values(VideoFilter).map((filter) => (
                        <button
                            key={filter}
                            onClick={() => handleSettingChange('videoFilter', filter)}
                            className={`py-2 px-3 rounded-md text-xs font-medium transition-colors capitalize ${settings.videoFilter === filter ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}
                        >
                            {filter.replace('-', ' ')}
                        </button>
                    ))}
                </div>
            </div>

            {/* Webcam Styling */}
            {(settings.recordingMode === RecordingMode.WEBCAM || settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN) && (
                <div className="space-y-4 pt-3 border-t border-gray-700">
                    <label className="font-semibold text-gray-300">Webcam Styling</label>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <label htmlFor="webcam-mirror" className="text-sm text-gray-400">Mirror Webcam</label>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input type="checkbox" id="webcam-mirror" className="sr-only peer" checked={settings.mirroredWebcam} onChange={(e) => handleSettingChange('mirroredWebcam', e.target.checked)} disabled={isRecording} />
                                <div className="w-11 h-6 bg-gray-600 rounded-full peer peer-focus:ring-2 peer-focus:ring-indigo-500 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600 font-sans"></div>
                            </label>
                        </div>
                        <div className="flex items-center justify-between">
                            <label htmlFor="webcam-border" className="text-sm text-gray-400">Show Border</label>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input type="checkbox" id="webcam-border" className="sr-only peer" checked={settings.webcamBorderEnabled} onChange={(e) => handleSettingChange('webcamBorderEnabled', e.target.checked)} disabled={isRecording} />
                                <div className="w-11 h-6 bg-gray-600 rounded-full peer peer-focus:ring-2 peer-focus:ring-indigo-500 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                            </label>
                        </div>
                    </div>
                    {settings.webcamBorderEnabled && (
                        <div className="space-y-3 pl-2 border-l-2 border-gray-700">
                             <div className="flex items-center gap-3">
                               <label htmlFor="border-color" className="text-sm font-semibold text-gray-400">Border Color</label>
                               <input type="color" id="border-color" value={settings.webcamBorderColor} onChange={(e) => handleSettingChange('webcamBorderColor', e.target.value)} 
                               className="w-10 h-10 p-0 border-none rounded-md cursor-pointer bg-transparent" disabled={isRecording} style={{'backgroundColor': settings.webcamBorderColor}}/>
                            </div>
                            <div>
                                <label htmlFor="border-width" className="text-sm text-gray-400">Border Width: {settings.webcamBorderWidth}px</label>
                                <input type="range" id="border-width" min="1" max="20" value={settings.webcamBorderWidth} onChange={(e) => handleSettingChange('webcamBorderWidth', parseInt(e.target.value))} 
                                className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer" disabled={isRecording} />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Screen Header & Disclaimer Styling (Moved to Bottom) */}
            {settings.recordingMode === RecordingMode.WEBCAM_AND_SCREEN && (
                <div className="space-y-4 pt-3 border-t border-gray-700">
                    <label className="font-semibold text-gray-300">Screen Header & Disclaimer Styling</label>
                    <div className="space-y-4 p-3 bg-gray-900/30 rounded-md border border-gray-700/50">
                        <div className="space-y-2">
                            <label htmlFor="screen-header-text" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Screen Header</label>
                            <input
                                id="screen-header-text"
                                type="text"
                                value={settings.screenHeaderText}
                                onChange={(e) => handleSettingChange('screenHeaderText', e.target.value)}
                                className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="screen-disclaimer-text" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Screen Disclaimer</label>
                            <textarea
                                id="screen-disclaimer-text"
                                value={settings.screenDisclaimerText}
                                onChange={(e) => handleSettingChange('screenDisclaimerText', e.target.value)}
                                rows={2}
                                className="w-full resize-none bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="space-y-2">
                                <label htmlFor="screen-header-font-size" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Header Size: {settings.screenHeaderFontSize}px</label>
                                <input
                                    id="screen-header-font-size"
                                    type="range"
                                    min="18"
                                    max="96"
                                    step="1"
                                    value={settings.screenHeaderFontSize}
                                    onChange={(e) => handleSettingChange('screenHeaderFontSize', parseInt(e.target.value, 10))}
                                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="screen-disclaimer-font-size" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Disclaimer Size: {settings.screenDisclaimerFontSize}px</label>
                                <input
                                    id="screen-disclaimer-font-size"
                                    type="range"
                                    min="12"
                                    max="48"
                                    step="1"
                                    value={settings.screenDisclaimerFontSize}
                                    onChange={(e) => handleSettingChange('screenDisclaimerFontSize', parseInt(e.target.value, 10))}
                                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="space-y-2">
                                <label htmlFor="screen-header-text-color" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Header Text Color</label>
                                <input
                                    id="screen-header-text-color"
                                    type="color"
                                    value={settings.screenHeaderTextColor}
                                    onChange={(e) => handleSettingChange('screenHeaderTextColor', e.target.value)}
                                    className="w-full h-10 p-1 border border-gray-600 rounded-md bg-gray-700"
                                />
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="screen-disclaimer-text-color" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Disclaimer Text Color</label>
                                <input
                                    id="screen-disclaimer-text-color"
                                    type="color"
                                    value={settings.screenDisclaimerTextColor}
                                    onChange={(e) => handleSettingChange('screenDisclaimerTextColor', e.target.value)}
                                    className="w-full h-10 p-1 border border-gray-600 rounded-md bg-gray-700"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="space-y-2">
                                <label htmlFor="screen-header-background-color" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Header Background</label>
                                <input
                                    id="screen-header-background-color"
                                    type="color"
                                    value={settings.screenHeaderBackgroundColor}
                                    onChange={(e) => handleSettingChange('screenHeaderBackgroundColor', e.target.value)}
                                    className="w-full h-10 p-1 border border-gray-600 rounded-md bg-gray-700"
                                />
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="screen-disclaimer-background-color" className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Disclaimer Background</label>
                                <input
                                    id="screen-disclaimer-background-color"
                                    type="color"
                                    value={settings.screenDisclaimerBackgroundColor}
                                    onChange={(e) => handleSettingChange('screenDisclaimerBackgroundColor', e.target.value)}
                                    className="w-full h-10 p-1 border border-gray-600 rounded-md bg-gray-700"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Reset Settings */}
            <div className="pt-4 border-t border-gray-700 space-y-2">
                {settings.manualLayout && (
                    <button
                        onClick={() => handleSettingChange('manualLayout', undefined)}
                        className="w-full bg-orange-600/10 hover:bg-orange-600/20 text-orange-400 font-semibold py-2 px-4 rounded-md border border-orange-600/20 transition-colors flex items-center justify-center gap-2"
                    >
                        <XMarkIcon className="w-4 h-4" />
                        <span>Reset Manual Layout</span>
                    </button>
                )}
                <button
                    onClick={onResetSettings}
                    disabled={isRecording}
                    className="w-full bg-gray-700 hover:bg-gray-600 text-gray-300 font-semibold py-2 px-4 rounded-md transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                    <ArrowUpTrayIcon className="w-4 h-4 rotate-180" />
                    <span>Reset Settings to Default</span>
                </button>
            </div>

            {/* Recording Profiles (Moved to End) */}
            <div className="space-y-3 pt-4 border-t border-gray-700">
                <label className="font-semibold text-gray-300">Recording Profiles</label>
                <div className="flex gap-2">
                    <input 
                        type="text" 
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        placeholder="New profile name"
                        className="flex-grow bg-gray-900 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button 
                        onClick={() => {
                            if (profileName.trim()) {
                                onSaveProfile(profileName.trim());
                                setProfileName('');
                            }
                        }}
                        disabled={!profileName.trim() || isRecording}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-3 py-1.5 rounded-md transition-colors disabled:opacity-50"
                    >
                        Save
                    </button>
                </div>
                {profiles.length > 0 && (
                    <div className="flex flex-col gap-2 max-h-32 overflow-y-auto pr-1">
                        {profiles.map(profile => (
                            <div key={profile.id} className="flex items-center justify-between bg-gray-700 p-2 rounded-md group">
                                <button 
                                    onClick={() => onLoadProfile(profile)}
                                    disabled={isRecording}
                                    className="flex-grow text-left text-sm text-gray-200 hover:text-white truncate"
                                >
                                    {profile.name}
                                </button>
                                <button 
                                    onClick={() => onDeleteProfile(profile.id)}
                                    disabled={isRecording}
                                    className="text-gray-400 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                    <XMarkIcon className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

interface ModeButtonProps {
    icon: React.ReactNode;
    label: string;
    value: RecordingMode;
    settings: Settings;
    onClick: (key: 'recordingMode', value: RecordingMode) => void;
    disabled: boolean;
}

const ModeButton: React.FC<ModeButtonProps> = ({ icon, label, value, settings, onClick, disabled }) => {
    const isActive = settings.recordingMode === value;
    return (
        <button
            onClick={() => onClick('recordingMode', value)}
            disabled={disabled}
            className={`flex items-center gap-3 p-3 rounded-md text-left transition-colors duration-200 w-full ${isActive ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
            <div className="w-5 h-5">{icon}</div>
            <span>{label}</span>
        </button>
    );
};
