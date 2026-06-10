
import React from 'react';
import { PlayIcon, StopIcon, PauseIcon, ComputerDesktopIcon } from './Icons';

interface RecordingControlsProps {
    isRecording: boolean;
    isPaused: boolean;
    recordingTime: number;
    isCountingDown: boolean;
    onStart: () => void;
    onStop: () => void;
    onPause: () => void;
    onResume: () => void;
    onChangeScreen?: () => void;
}

export const RecordingControls: React.FC<RecordingControlsProps> = ({
    isRecording,
    isPaused,
    recordingTime,
    isCountingDown,
    onStart,
    onStop,
    onPause,
    onResume,
    onChangeScreen
}) => {
    const formatTime = (seconds: number) => {
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;
        return `${hrs > 0 ? `${hrs.toString().padStart(2, '0')}:` : ''}${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <div className="bg-gray-800 rounded-lg p-4 flex flex-col items-center gap-4">
            {isRecording && (
                <div className="flex items-center gap-3 bg-gray-900 px-4 py-2 rounded-full border border-gray-700 shadow-inner">
                    <div className={`w-3 h-3 rounded-full ${isPaused ? 'bg-yellow-500' : 'bg-red-600 animate-pulse'}`}></div>
                    <span className="font-mono text-2xl font-bold text-gray-100 min-w-[80px] text-center">
                        {formatTime(recordingTime)}
                    </span>
                    {isPaused && <span className="text-[10px] font-bold text-yellow-500 uppercase tracking-widest ml-1">Paused</span>}
                </div>
            )}
            <div className="flex items-center justify-center gap-4">
                {!isRecording ? (
                    <div className="flex gap-2">
                        <button
                            onClick={onStart}
                            disabled={isCountingDown}
                            className={`flex items-center gap-2 font-bold py-3 px-6 rounded-lg transition-colors duration-200 ${
                                isCountingDown 
                                ? 'bg-gray-700 text-gray-500 cursor-not-allowed' 
                                : 'bg-red-600 hover:bg-red-700 text-white'
                            }`}
                        >
                            <div className={`w-3 h-3 rounded-full bg-white ${isCountingDown ? '' : 'animate-pulse'}`}></div>
                            {isCountingDown ? 'Starting...' : 'Start Recording'}
                        </button>
                        {isCountingDown && (
                            <button
                                onClick={onStop}
                                className="flex items-center gap-2 bg-gray-600 hover:bg-gray-500 text-white font-bold py-3 px-6 rounded-lg transition-colors duration-200"
                            >
                                <StopIcon className="w-5 h-5" />
                                Cancel
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        <button
                            onClick={onStop}
                            className="flex items-center gap-2 bg-gray-600 hover:bg-gray-500 text-white font-bold py-3 px-6 rounded-lg transition-colors duration-200"
                        >
                            <StopIcon className="w-5 h-5" />
                            Stop
                        </button>

                        {onChangeScreen && (
                            <button
                                onClick={onChangeScreen}
                                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-lg transition-colors duration-200"
                                title="Change screen/window source"
                            >
                                <ComputerDesktopIcon className="w-5 h-5" />
                                Change Screen
                            </button>
                        )}

                        {isPaused ? (
                            <button
                                onClick={onResume}
                                className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-6 rounded-lg transition-colors duration-200"
                            >
                                <PlayIcon className="w-5 h-5" />
                                Resume
                            </button>
                        ) : (
                            <button
                                onClick={onPause}
                                className="flex items-center gap-2 bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-3 px-6 rounded-lg transition-colors duration-200"
                            >
                                <PauseIcon className="w-5 h-5" />
                                Pause
                            </button>
                        )}
                    </>
                )}
            </div>
            <div className="text-[10px] text-gray-500 font-medium tracking-wider uppercase">
                Hotkey: <kbd className="bg-gray-900 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">Alt + R</kbd> to {isRecording ? 'Stop' : 'Start'}
            </div>
        </div>
    );
};
