import React, { useState, useRef, useEffect } from 'react';
import { XMarkIcon, ArrowDownTrayIcon, ChatBubbleBottomCenterTextIcon, ClockIcon } from './Icons';
import { geminiService } from '../services/geminiService';
import type { Subtitle, SubtitleStyle } from '../types';

interface PostRecordingModalProps {
    videoUrl: string;
    fileExtension: string;
    onClose: () => void;
}

export const PostRecordingModal: React.FC<PostRecordingModalProps> = ({ videoUrl, fileExtension, onClose }) => {
    const [isTranscribing, setIsTranscribing] = useState(false);
    const [subtitles, setSubtitles] = useState<Subtitle[]>([]);
    const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>({
        fontSize: 24,
        color: '#ffffff',
        backgroundColor: 'rgba(0,0,0,0.6)',
        position: 15
    });
    const [editingIdx, setEditingIdx] = useState<number | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);

    // Editing State
    const [playbackSpeed, setPlaybackSpeed] = useState(1);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        const updateTime = () => setCurrentTime(video.currentTime);
        const handleLoadedMetadata = () => {
            setDuration(video.duration);
        };
        video.addEventListener('timeupdate', updateTime);
        video.addEventListener('loadedmetadata', handleLoadedMetadata);
        return () => {
            video.removeEventListener('timeupdate', updateTime);
            video.removeEventListener('loadedmetadata', handleLoadedMetadata);
        };
    }, []);

    const downloadSRT = () => {
        const srtContent = subtitles.map((sub, i) => {
            const formatTime = (time: number) => {
                const h = Math.floor(time / 3600).toString().padStart(2, '0');
                const m = Math.floor((time % 3600) / 60).toString().padStart(2, '0');
                const s = Math.floor(time % 60).toString().padStart(2, '0');
                const ms = Math.floor((time % 1) * 1000).toString().padStart(3, '0');
                return `${h}:${m}:${s},${ms}`;
            };
            // Clean text without tags
            const text = sub.text;
            return `${i + 1}\n${formatTime(sub.start)} --> ${formatTime(sub.end)}\n${text}\n\n`;
        }).join('');

        const blob = new Blob([srtContent], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `subtitles-${new Date().toISOString()}.srt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleDownload = () => {
        const a = document.createElement('a');
        a.href = videoUrl;
        a.download = `recording-${new Date().toISOString()}.${fileExtension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const handleGenerateSubtitles = async () => {
        try {
            setIsTranscribing(true);
            const response = await fetch(videoUrl);
            const blob = await response.blob();
            const transcript = await geminiService.transcribeAudio(blob);
            setSubtitles(transcript);
        } catch (error) {
            console.error("Transcription failed:", error);
            alert(error instanceof Error ? error.message : "Failed to generate subtitles. Please try again.");
        } finally {
            setIsTranscribing(false);
        }
    };

    const handleSubtitleEdit = (idx: number, newText: string) => {
        const updated = [...subtitles];
        updated[idx] = { ...updated[idx], text: newText };
        setSubtitles(updated);
    };

    const currentSubtitle = subtitles.find(s => currentTime >= s.start - 0.05 && currentTime <= s.end + 0.05);

    return (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-800 rounded-lg shadow-xl w-full max-w-5xl max-h-full flex flex-col">
                <div className="flex justify-between items-center p-4 border-b border-gray-700">
                    <h2 className="text-xl font-bold text-white">Recording Preview</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white">
                        <XMarkIcon className="w-6 h-6" />
                    </button>
                </div>
                
                <div className="flex-grow p-4 flex flex-col md:flex-row gap-4 overflow-hidden">
                    <div className="md:w-3/4 relative bg-black rounded-lg flex items-center justify-center overflow-hidden">
                        <video 
                            ref={videoRef}
                            src={videoUrl} 
                            controls 
                            autoPlay 
                            className="max-w-full max-h-full rounded-lg" 
                        />
                        {currentSubtitle && (
                            <div 
                                className="absolute left-1/2 -translate-x-1/2 w-full max-w-2xl text-center px-4 pointer-events-none transition-all duration-200"
                                style={{ 
                                    bottom: `${subtitleStyle.position}%`,
                                    zIndex: 10
                                }}
                            >
                                <span 
                                    className="px-4 py-2 rounded-lg inline-block shadow-2xl"
                                    style={{ 
                                        backgroundColor: subtitleStyle.backgroundColor,
                                        color: subtitleStyle.color,
                                        fontSize: `${subtitleStyle.fontSize}px`,
                                        fontWeight: '700',
                                        lineHeight: '1.2',
                                        textShadow: '0 2px 4px rgba(0,0,0,0.8)',
                                        border: '1px solid rgba(255,255,255,0.1)'
                                    }}
                                >
                                    {currentSubtitle.text}
                                </span>
                            </div>
                        )}
                    </div>
                    <div className="md:w-1/4 flex flex-col gap-4 overflow-y-auto pr-2">
                         <button
                            onClick={handleDownload}
                            className="w-full flex items-center justify-center gap-2 bg-gray-700 hover:bg-gray-600 text-white font-medium py-3 px-4 rounded-lg transition-colors border border-gray-600"
                        >
                            <ArrowDownTrayIcon className="w-5 h-5" />
                            Original WebM
                        </button>

                        <div className="space-y-4 pt-4 border-t border-gray-700">
                            <h3 className="font-semibold text-gray-300 text-sm uppercase tracking-wider">Preview Settings</h3>
                            
                            {/* Playback Speed UI */}
                            <div className="space-y-2 p-3 bg-gray-900/40 rounded-lg border border-gray-700">
                                <div className="flex items-center gap-2 mb-2">
                                    <ClockIcon className="w-4 h-4 text-indigo-400" />
                                    <span className="text-xs font-bold text-gray-300 uppercase">Playback Speed</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map(speed => (
                                        <button
                                            key={speed}
                                            onClick={() => {
                                                setPlaybackSpeed(speed);
                                                if (videoRef.current) videoRef.current.playbackRate = speed;
                                            }}
                                            className={`text-[10px] px-2 py-1 rounded border ${playbackSpeed === speed ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-white'}`}
                                        >
                                            {speed}x
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <h3 className="font-semibold text-gray-300 text-sm uppercase tracking-wider pt-2 border-t border-gray-700">AI Enhancements</h3>
                            
                            {!subtitles.length ? (
                                <button
                                    onClick={handleGenerateSubtitles}
                                    disabled={isTranscribing}
                                    className={`w-full flex items-center gap-3 p-3 rounded-lg transition-colors ${isTranscribing ? 'bg-indigo-900/50 text-indigo-300 cursor-wait' : 'bg-indigo-600 hover:bg-indigo-500 text-white'}`}
                                >
                                    <ChatBubbleBottomCenterTextIcon className={`w-5 h-5 ${isTranscribing && 'animate-pulse'}`} />
                                    <span className="font-medium">{isTranscribing ? 'Generating...' : 'Generate Subtitles'}</span>
                                </button>
                            ) : (
                                <div className="space-y-4">
                                    <div className="space-y-2 p-3 bg-gray-900/40 rounded-lg border border-indigo-500/30">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-xs font-bold text-indigo-400">Subtitle Style</span>
                                        </div>
                                        
                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className="text-[10px] text-gray-500 block mb-1">Font Size: {subtitleStyle.fontSize}px</label>
                                                <input type="range" min="12" max="64" value={subtitleStyle.fontSize} onChange={(e) => setSubtitleStyle({...subtitleStyle, fontSize: parseInt(e.target.value)})} className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] text-gray-500 block mb-1">Position: {subtitleStyle.position}%</label>
                                                <input type="range" min="5" max="90" value={subtitleStyle.position} onChange={(e) => setSubtitleStyle({...subtitleStyle, position: parseInt(e.target.value)})} className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500" />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 pt-1">
                                            <div>
                                                <label className="text-[10px] text-gray-500 block mb-1">Text Color</label>
                                                <div className="flex gap-1">
                                                    {['#ffffff', '#ffff00', '#00ff00', '#00ffff', '#ff00ff'].map(c => (
                                                        <button key={c} onClick={() => setSubtitleStyle({...subtitleStyle, color: c})} className={`w-4 h-4 rounded-full border border-gray-600 ${subtitleStyle.color === c ? 'ring-2 ring-indigo-500' : ''}`} style={{backgroundColor: c}} />
                                                    ))}
                                                    <input type="color" value={subtitleStyle.color} onChange={(e) => setSubtitleStyle({...subtitleStyle, color: e.target.value})} className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer" />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="text-[10px] text-gray-500 block mb-1">Background</label>
                                                <div className="flex gap-1">
                                                    {['rgba(0,0,0,0.6)', 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0)', 'rgba(79,70,229,0.6)'].map(c => (
                                                        <button key={c} onClick={() => setSubtitleStyle({...subtitleStyle, backgroundColor: c})} className={`w-4 h-4 rounded-full border border-gray-600 ${subtitleStyle.backgroundColor === c ? 'ring-2 ring-indigo-500' : ''}`} style={{backgroundColor: c === 'rgba(0,0,0,0)' ? '#333' : c, backgroundImage: c === 'rgba(0,0,0,0)' ? 'linear-gradient(45deg, #444 25%, transparent 25%, transparent 75%, #444 75%, #444), linear-gradient(45deg, #444 25%, transparent 25%, transparent 75%, #444 75%, #444)' : 'none', backgroundPosition: '0 0, 2px 2px', backgroundSize: '4px 4px'}} title={c} />
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        onClick={downloadSRT}
                                        className="w-full flex items-center justify-center gap-3 p-3 bg-green-600 hover:bg-green-500 text-white rounded-lg transition-colors shadow-lg font-bold"
                                    >
                                        <ArrowDownTrayIcon className="w-5 h-5" />
                                        Download Styled Subtitles (.SRT)
                                    </button>
                                </div>
                            )}
                        </div>

                        {subtitles.length > 0 && (
                            <div className="mt-4 bg-gray-900/50 rounded-lg p-3 border border-gray-700 flex-grow">
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="text-xs font-bold text-gray-500 uppercase">Transcript (Click to Edit)</h4>
                                    <span className="text-[10px] text-indigo-400 font-mono">{subtitles.length} segments</span>
                                </div>
                                <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-gray-700">
                                    {subtitles.map((sub, idx) => (
                                        <div key={idx} className={`p-2 rounded transition-colors ${currentTime >= sub.start && currentTime <= sub.end ? 'bg-indigo-500/20 border-l-2 border-indigo-500' : 'hover:bg-gray-800'}`}
                                        >
                                            <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                                                <span 
                                                    className="cursor-pointer hover:text-indigo-400"
                                                    onClick={() => {
                                                        if (videoRef.current) videoRef.current.currentTime = sub.start;
                                                    }}
                                                >
                                                    {Math.floor(sub.start / 60)}:{(sub.start % 60).toFixed(0).padStart(2, '0')}
                                                </span>
                                                {editingIdx !== idx ? (
                                                    <button onClick={() => setEditingIdx(idx)} className="text-[9px] text-gray-500 hover:text-white uppercase">Edit</button>
                                                ) : (
                                                    <button onClick={() => setEditingIdx(null)} className="text-[9px] text-green-500 hover:text-green-400 uppercase font-bold">Done</button>
                                                )}
                                            </div>
                                            {editingIdx === idx ? (
                                                <textarea
                                                    autoFocus
                                                    value={sub.text}
                                                    onChange={(e) => handleSubtitleEdit(idx, e.target.value)}
                                                    className="w-full bg-gray-900 text-xs text-white p-1 rounded border border-indigo-500 outline-none resize-none"
                                                    rows={2}
                                                />
                                            ) : (
                                                <p className="text-xs text-gray-300 leading-relaxed cursor-text" onClick={() => setEditingIdx(idx)}>{sub.text}</p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
