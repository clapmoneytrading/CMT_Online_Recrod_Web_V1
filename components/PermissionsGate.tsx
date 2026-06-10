
import React, { useState } from 'react';
import { VideoCameraIcon, MicrophoneIcon, ShieldCheckIcon } from './Icons';

interface PermissionsGateProps {
    onPermissionsGranted: () => void;
}

export const PermissionsGate: React.FC<PermissionsGateProps> = ({ onPermissionsGranted }) => {
    const [error, setError] = useState<string | null>(null);

    const isIframe = () => {
        try {
            return window.self !== window.top;
        } catch (e) {
            return true;
        }
    };

    const handleGrantPermissions = async () => {
        setError(null);
        
        if (!window.isSecureContext) {
            setError("Media access requires a secure context (HTTPS). If you are testing locally, please ensure you are using localhost or a secure tunnel.");
            return;
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            setError("Your browser does not support media device access. Please use a modern browser like Chrome, Firefox, or Edge.");
            return;
        }

        try {
            // Attempt to get both first. 
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: true
                });
                stream.getTracks().forEach(track => track.stop());
                onPermissionsGranted();
                return;
            } catch (initialErr: any) {
                console.warn("Combined permission request failed, trying separate requests:", initialErr);
                
                // If it's specifically a NotAllowedError, don't bother trying separately as it's likely a hard block
                if (initialErr.name === 'NotAllowedError') {
                    throw initialErr;
                }

                let videoStream: MediaStream | null = null;
                let audioStream: MediaStream | null = null;

                try {
                    videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
                } catch (vErr) {
                    console.error("Video permission denied:", vErr);
                }

                try {
                    audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                } catch (aErr) {
                    console.error("Audio permission denied:", aErr);
                }

                if (videoStream || audioStream) {
                    videoStream?.getTracks().forEach(t => t.stop());
                    audioStream?.getTracks().forEach(t => t.stop());
                    onPermissionsGranted();
                } else {
                    throw initialErr;
                }
            }
        } catch (err: any) {
            console.error("Permission request failed:", err);
            
            const errorName = err?.name || 'UnknownError';
            const errorMessage = err?.message || String(err);

            if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError" || errorMessage.toLowerCase().includes("denied")) {
                let msg = "Permissions were denied. ";
                if (isIframe()) {
                    msg += "The AI Studio preview window often blocks media access for security. Please click 'Try Opening in New Tab' below to grant permissions and use the app normally.";
                } else {
                    msg += "Please look for a lock or camera icon in your browser's address bar and ensure Both Camera and Microphone are set to 'Allow'.";
                }
                setError(msg);
            } else if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
                setError("No camera or microphone was detected. Please ensure your hardware is properly connected and recognized by your system.");
            } else if (errorName === "NotReadableError" || errorName === "TrackStartError") {
                setError("Your camera or microphone is currently in use by another application (e.g., Zoom, Teams, or another browser tab). Please close those apps and try again.");
            } else {
                setError(`Permissions Error: ${errorMessage} (${errorName}). If you are stuck, please try opening in a new tab.`);
            }
        }
    };

    const openInNewTab = () => {
        window.open(window.location.href, '_blank');
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-gray-900">
            <div className="max-w-lg w-full bg-gray-800 rounded-lg shadow-xl p-8 text-center">
                <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-indigo-500 mb-4">
                    <ShieldCheckIcon className="h-8 w-8 text-white" />
                </div>
                <h2 className="text-2xl font-bold text-white mb-2">Permission Required</h2>
                <p className="text-gray-400 mb-6">To start recording, we need access to your camera and microphone. This allows the app to capture your video and audio feeds.</p>
                
                <div className="text-left bg-gray-900 p-4 rounded-md mb-6 space-y-3">
                    <div className="flex items-center gap-3">
                        <VideoCameraIcon className="w-5 h-5 text-indigo-400" />
                        <span className="text-gray-300">Camera Access</span>
                    </div>
                     <div className="flex items-center gap-3">
                        <MicrophoneIcon className="w-5 h-5 text-indigo-400" />
                        <span className="text-gray-300">Microphone Access</span>
                    </div>
                </div>

                {error && (
                    <div className="mb-6 animate-in fade-in slide-in-from-top-2 duration-300">
                        <p className="text-red-400 bg-red-900/30 border border-red-500/50 p-4 rounded-md text-sm text-left">
                            {error}
                        </p>
                        <button
                            onClick={openInNewTab}
                            className="mt-3 w-full bg-gray-700 hover:bg-gray-600 text-white text-sm font-semibold py-2 px-4 rounded transition-colors"
                        >
                            Try Opening in New Tab
                        </button>
                    </div>
                )}
                
                <button
                    onClick={handleGrantPermissions}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-lg transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-lg shadow-indigo-500/20"
                >
                    Grant Permissions
                </button>

                <p className="mt-6 text-xs text-gray-500 italic">
                    Note: All data stays on your device. We never upload your raw camera or audio feed to any server.
                </p>
            </div>
        </div>
    );
};
