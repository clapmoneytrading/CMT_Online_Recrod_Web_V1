import { useState, useEffect, useRef } from 'react';

export function useAudioLevel(deviceId: string | null) {
    const [level, setLevel] = useState(0);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const animationFrameRef = useRef<number | null>(null);

    useEffect(() => {
        if (!deviceId || deviceId === 'none') {
            setLevel(0);
            return;
        }

        async function setupAudio() {
            try {
                // Stop previous stream
                if (streamRef.current) {
                    streamRef.current.getTracks().forEach(track => track.stop());
                }

                const constraints = {
                    audio: deviceId === 'default' ? true : { deviceId: { exact: deviceId } }
                };

                // Check if we already have a stream with this deviceId in the window to reuse?
                // For now, just make the request but catch specifically.
                const stream = await navigator.mediaDevices.getUserMedia(constraints)
                    .catch(err => {
                        // If it's a permission error, don't log with console.error as it's handled by the main gate
                        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
                            console.warn("Audio meter access denied. Waiting for main permission gate.");
                            return null;
                        }
                        throw err;
                    });

                if (!stream) {
                    setLevel(0);
                    return;
                }

                streamRef.current = stream;

                const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
                const analyser = audioContext.createAnalyser();
                const source = audioContext.createMediaStreamSource(stream);
                
                analyser.fftSize = 256;
                source.connect(analyser);

                audioContextRef.current = audioContext;
                analyserRef.current = analyser;

                const bufferLength = analyser.frequencyBinCount;
                const dataArray = new Uint8Array(bufferLength);

                const updateLevel = () => {
                    if (!analyserRef.current) return;
                    
                    analyserRef.current.getByteFrequencyData(dataArray);
                    
                    let sum = 0;
                    for (let i = 0; i < bufferLength; i++) {
                        sum += dataArray[i];
                    }
                    
                    const average = sum / bufferLength;
                    // Normalize to 0-100
                    setLevel(Math.min(100, (average / 128) * 100));
                    
                    // Periodically try to resume if suspended (common browser restriction)
                    if (audioContext.state === 'suspended') {
                        audioContext.resume().catch(() => {});
                    }
                    
                    animationFrameRef.current = requestAnimationFrame(updateLevel);
                };

                updateLevel();
            } catch (err) {
                console.error("Error setting up audio meter:", err);
                setLevel(0);
            }
        }

        setupAudio();

        return () => {
            if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
            if (audioContextRef.current) audioContextRef.current.close();
            if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
        };
    }, [deviceId]);

    return level;
}
