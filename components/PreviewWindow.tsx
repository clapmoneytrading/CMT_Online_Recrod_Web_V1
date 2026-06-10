import React, { useRef, useState } from 'react';
import { VideoCameraIcon, PencilIcon, TrashIcon, XMarkIcon, EraserIcon, TextIcon, SquareIcon, CircleIcon, ArrowsPointingOutIcon } from './Icons';
import { calculateLayoutRects } from '../lib/layout';
import type { DrawingSettings, Settings, ElementRect } from '../types';
import { DrawingTool, AspectRatio } from '../types';

interface PreviewWindowProps {
    canvasRef: React.RefObject<HTMLCanvasElement>;
    isPickingColor: boolean;
    drawingSettings: DrawingSettings;
    settings: Settings;
    onUpdateSettings: (settings: Partial<Settings>) => void;
    onStartDrawing: (x: number, y: number) => void;
    onAddPoint: (x: number, y: number) => void;
    onStopDrawing: () => void;
    onMouseMove: (x: number, y: number) => void;
    onClearDrawing: () => void;
    onToggleDrawing: (enabled: boolean) => void;
    onUpdateDrawingSettings: (settings: Partial<DrawingSettings>) => void;
}

export const PreviewWindow: React.FC<PreviewWindowProps> = ({ 
    canvasRef, 
    isPickingColor, 
    drawingSettings,
    settings,
    onUpdateSettings,
    onStartDrawing,
    onAddPoint,
    onStopDrawing,
    onMouseMove,
    onClearDrawing,
    onToggleDrawing,
    onUpdateDrawingSettings
}) => {
    const isDrawingRef = useRef(false);
    const isDraggingLayoutRef = useRef<{ 
        target: 'screen' | 'webcam'; 
        handle: 'move' | 'tl' | 'tr' | 'bl' | 'br';
        startRect: ElementRect;
        startPos: { x: number; y: number };
    } | null>(null);

    const getLayoutRects = () => {
        const canvas = canvasRef.current;
        if (!canvas) return { screen: null, webcam: null };
        // We use default ratios for calculation in preview if we don't have real media metadata access here
        // Usually these are enough for layout positioning
        return calculateLayoutRects(settings, canvas.width, canvas.height, { screenRatio: 16/9, webcamRatio: 4/3 });
    };

    const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        
        let clientX, clientY;
        if ('touches' in e) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }

        const canvasWidth = canvas.width;
        const canvasHeight = canvas.height;
        const containerWidth = rect.width;
        const containerHeight = rect.height;

        const canvasRatio = canvasWidth / canvasHeight;
        const containerRatio = containerWidth / containerHeight;

        let actualWidth, actualHeight, offsetX = 0, offsetY = 0;

        if (containerRatio > canvasRatio) {
            actualHeight = containerHeight;
            actualWidth = containerHeight * canvasRatio;
            offsetX = (containerWidth - actualWidth) / 2;
        } else {
            actualWidth = containerWidth;
            actualHeight = containerWidth / canvasRatio;
            offsetY = (containerHeight - actualHeight) / 2;
        }

        const x = (clientX - rect.left - offsetX) / actualWidth;
        const y = (clientY - rect.top - offsetY) / actualHeight;
        
        return {
            x: Math.max(0, Math.min(1, x)),
            y: Math.max(0, Math.min(1, y))
        };
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        if (!drawingSettings.isEnabled || isPickingColor) return;
        
        const coords = getCoordinates(e);
        
        if (drawingSettings.tool === DrawingTool.SELECT) {
            const canvas = canvasRef.current;
            if (canvas) {
                const rects = getLayoutRects();
                const cw = canvas.width;
                const ch = canvas.height;
                const hitBuffer = 20;

                const checkHit = (r: ElementRect | null, type: 'screen' | 'webcam') => {
                    if (!r) return false;
                    const x = coords.x * cw;
                    const y = coords.y * ch;

                    // Handles
                    const handles = [
                        { h: 'tl', x: r.x, y: r.y },
                        { h: 'tr', x: r.x + r.width, y: r.y },
                        { h: 'bl', x: r.x, y: r.y + r.height },
                        { h: 'br', x: r.x + r.width, y: r.y + r.height }
                    ];

                    for (const h of handles) {
                        if (Math.abs(x - h.x) <= hitBuffer && Math.abs(y - h.y) <= hitBuffer) {
                            isDraggingLayoutRef.current = { 
                                target: type, 
                                handle: h.h as any, 
                                startRect: { ...r }, 
                                startPos: { ...coords } 
                            };
                            return true;
                        }
                    }

                    // Move
                    if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
                        isDraggingLayoutRef.current = { 
                            target: type, 
                            handle: 'move', 
                            startRect: { ...r }, 
                            startPos: { ...coords } 
                        };
                        return true;
                    }
                    return false;
                };

                if (checkHit(rects.webcam, 'webcam')) return;
                if (checkHit(rects.screen, 'screen')) return;
            }
        }

        isDrawingRef.current = true;
        onStartDrawing(coords.x, coords.y);
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        const coords = getCoordinates(e);
        onMouseMove(coords.x, coords.y);

        if (isDraggingLayoutRef.current) {
            const drag = isDraggingLayoutRef.current;
            const canvas = canvasRef.current;
            if (!canvas) return;

            const dx = coords.x - drag.startPos.x;
            const dy = coords.y - drag.startPos.y;
            const cw = canvas.width;
            const ch = canvas.height;

            const newRect = { ...drag.startRect };
            const dxPixels = dx * cw;
            const dyPixels = dy * ch;

            if (drag.handle === 'move') {
                newRect.x += dxPixels;
                newRect.y += dyPixels;
            } else if (drag.handle === 'tl') {
                newRect.x += dxPixels;
                newRect.y += dyPixels;
                newRect.width -= dxPixels;
                newRect.height -= dyPixels;
            } else if (drag.handle === 'tr') {
                newRect.y += dyPixels;
                newRect.width += dxPixels;
                newRect.height -= dyPixels;
            } else if (drag.handle === 'bl') {
                newRect.x += dxPixels;
                newRect.width -= dxPixels;
                newRect.height += dyPixels;
            } else if (drag.handle === 'br') {
                newRect.width += dxPixels;
                newRect.height += dyPixels;
            }

            // Update manual layout
            const normalizedRect = {
                x: newRect.x / cw,
                y: newRect.y / ch,
                width: newRect.width / cw,
                height: newRect.height / ch
            };

            const existingManual = settings.manualLayout || {};
            onUpdateSettings({
                manualLayout: {
                    ...existingManual,
                    [drag.target]: normalizedRect
                }
            });
            return;
        }

        if (!isDrawingRef.current) return;
        onAddPoint(coords.x, coords.y);
    };

    const handleMouseUp = () => {
        isDrawingRef.current = false;
        isDraggingLayoutRef.current = null;
        onStopDrawing();
    };

    const layoutRects = getCoordinates ? getLayoutRects() : { screen: null, webcam: null };
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const canvasWidth = canvasRef.current?.width || 1;
    const canvasHeight = canvasRef.current?.height || 1;
    
    // Calculate UI position factor
    const canvasDisplayRatio = canvasRect ? canvasRect.width / canvasWidth : 1;

    const renderHandles = (r: ElementRect | null, type: 'screen' | 'webcam') => {
        if (!r || !canvasRect || drawingSettings.tool !== DrawingTool.SELECT || !drawingSettings.isEnabled) return null;
        
        // Find offsets based on containment logic in getCoordinates
        const canvasRatio = canvasWidth / canvasHeight;
        const containerRatio = canvasRect.width / canvasRect.height;
        let actualWidth, actualHeight, offsetX = 0, offsetY = 0;

        if (containerRatio > canvasRatio) {
            actualHeight = canvasRect.height;
            actualWidth = canvasRect.height * canvasRatio;
            offsetX = (canvasRect.width - actualWidth) / 2;
        } else {
            actualWidth = canvasRect.width;
            actualHeight = canvasRect.width / canvasRatio;
            offsetY = (canvasRect.height - actualHeight) / 2;
        }

        const scaleX = actualWidth / canvasWidth;
        const scaleY = actualHeight / canvasHeight;

        const style = {
            left: offsetX + r.x * scaleX,
            top: offsetY + r.y * scaleY,
            width: r.width * scaleX,
            height: r.height * scaleY,
        };

        return (
            <div 
                key={type}
                className="absolute border-2 border-indigo-500/50 pointer-events-none z-30"
                style={style}
            >
                <div className="absolute top-0 left-0 w-3 h-3 bg-white border-2 border-indigo-600 rounded-full -translate-x-1/2 -translate-y-1/2" />
                <div className="absolute top-0 right-0 w-3 h-3 bg-white border-2 border-indigo-600 rounded-full translate-x-1/2 -translate-y-1/2" />
                <div className="absolute bottom-0 left-0 w-3 h-3 bg-white border-2 border-indigo-600 rounded-full -translate-x-1/2 translate-y-1/2" />
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-white border-2 border-indigo-600 rounded-full translate-x-1/2 translate-y-1/2" />
                <div className="absolute inset-0 bg-indigo-500/10 flex items-center justify-center">
                    <span className="text-[10px] text-indigo-200 font-bold uppercase tracking-widest">{type}</span>
                </div>
            </div>
        );
    };

    const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ffffff'];

    return (
        <div className="flex-grow bg-black rounded-lg flex items-center justify-center relative overflow-hidden group">
             <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-600 z-0">
                <VideoCameraIcon className="w-16 h-16 mb-4" />
                <p className="text-lg">Live Preview</p>
                <p className="text-sm">Your camera and/or screen will appear here.</p>
            </div>
            
            {/* Layout Rect Handles */}
            {renderHandles(layoutRects.screen, 'screen')}
            {renderHandles(layoutRects.webcam, 'webcam')}
            
            {/* Drawing Toolbar Overlay */}
            <div className="absolute top-4 right-4 z-20 flex gap-2 transition-opacity duration-200">
                <div className={`flex items-center gap-2 bg-gray-800/90 backdrop-blur-sm p-1.5 rounded-lg border border-gray-700 shadow-xl ${drawingSettings.isEnabled ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                    <button 
                        onClick={() => onToggleDrawing(!drawingSettings.isEnabled)}
                        className={`p-2 rounded-md transition-colors ${drawingSettings.isEnabled ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700 text-gray-400'}`}
                        title="Drawing Mode (D)"
                    >
                        <PencilIcon className="w-5 h-5" />
                    </button>
                    
                    {drawingSettings.isEnabled && (
                        <>
                            <div className="w-px h-6 bg-gray-700 mx-1" />
                            <div className="flex gap-1">
                                <button 
                                    onClick={() => onUpdateDrawingSettings({ tool: DrawingTool.SELECT, isEraser: false })}
                                    className={`p-2 rounded-md transition-colors ${drawingSettings.tool === DrawingTool.SELECT ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700 text-gray-400'}`}
                                    title="Select & Layout (V)"
                                >
                                    <ArrowsPointingOutIcon className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => onUpdateDrawingSettings({ tool: DrawingTool.PEN, isEraser: false, width: drawingSettings.width === 50 ? 12 : drawingSettings.width })}
                                    className={`p-2 rounded-md transition-colors ${drawingSettings.tool === DrawingTool.PEN && !drawingSettings.isEraser ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700 text-gray-400'}`}
                                    title="Pen Tool"
                                >
                                    <PencilIcon className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => onUpdateDrawingSettings({ tool: DrawingTool.RECTANGLE, isEraser: false, width: drawingSettings.width === 50 ? 4 : drawingSettings.width })}
                                    className={`p-2 rounded-md transition-colors ${drawingSettings.tool === DrawingTool.RECTANGLE ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700 text-gray-400'}`}
                                    title="Rectangle Tool"
                                >
                                    <SquareIcon className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => onUpdateDrawingSettings({ tool: DrawingTool.CIRCLE, isEraser: false, width: drawingSettings.width === 50 ? 4 : drawingSettings.width })}
                                    className={`p-2 rounded-md transition-colors ${drawingSettings.tool === DrawingTool.CIRCLE ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700 text-gray-400'}`}
                                    title="Circle Tool"
                                >
                                    <CircleIcon className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => onUpdateDrawingSettings({ tool: DrawingTool.TEXT, isEraser: false, text: '', width: 50 })}
                                    className={`p-2 rounded-md transition-colors ${drawingSettings.tool === DrawingTool.TEXT ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700 text-gray-400'}`}
                                    title="Text Tool"
                                >
                                    <TextIcon className="w-4 h-4" />
                                </button>
                                <button 
                                    onClick={() => onUpdateDrawingSettings({ tool: DrawingTool.ERASER, isEraser: true })}
                                    className={`p-2 rounded-md transition-colors ${(drawingSettings.tool === DrawingTool.ERASER || drawingSettings.isEraser) ? 'bg-indigo-600 text-white' : 'hover:bg-gray-700 text-gray-400'}`}
                                    title="Eraser Tool"
                                >
                                    <EraserIcon className="w-4 h-4" />
                                </button>
                            </div>

                            {drawingSettings.tool === DrawingTool.TEXT && (
                                <>
                                    <div className="w-px h-6 bg-gray-700 mx-1" />
                                    <input 
                                        type="text" 
                                        value={drawingSettings.text}
                                        onChange={(e) => onUpdateDrawingSettings({ text: e.target.value })}
                                        placeholder="Text to draw"
                                        className="bg-gray-900 border border-gray-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 w-32"
                                    />
                                </>
                            )}

                            <div className="w-px h-6 bg-gray-700 mx-1" />
                            <div className="flex gap-1">
                                {colors.map(c => (
                                    <button
                                        key={c}
                                        onClick={() => onUpdateDrawingSettings({ color: c })}
                                        className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${drawingSettings.color === c ? 'border-indigo-500 scale-110' : 'border-transparent'}`}
                                        style={{ backgroundColor: c }}
                                    />
                                ))}
                            </div>
                            <div className="w-px h-6 bg-gray-700 mx-1" />
                            <div className="flex items-center gap-2 px-2 shrink-0">
                                <span className="text-[10px] font-bold text-gray-500 uppercase">Size</span>
                                <input 
                                    type="range" 
                                    min="1" 
                                    max={drawingSettings.tool === DrawingTool.TEXT ? "100" : "50"}
                                    value={drawingSettings.width} 
                                    onChange={(e) => onUpdateDrawingSettings({ width: parseInt(e.target.value) })}
                                    className="w-20 h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                    title={`${drawingSettings.tool === DrawingTool.TEXT ? 'Font Size' : 'Thickness'}: ${drawingSettings.width}px`}
                                />
                            </div>
                            <div className="w-px h-6 bg-gray-700 mx-1" />
                            <button 
                                onClick={onClearDrawing}
                                className="p-2 rounded-md hover:bg-red-600/20 text-gray-400 hover:text-red-400 transition-colors"
                                title="Clear All"
                            >
                                <TrashIcon className="w-5 h-5" />
                            </button>
                        </>
                    )}
                </div>
            </div>

            <canvas 
                ref={canvasRef} 
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onTouchStart={(e) => {
                    if (!drawingSettings.isEnabled) return;
                    e.preventDefault();
                    isDrawingRef.current = true;
                    const coords = getCoordinates(e as any);
                    onStartDrawing(coords.x, coords.y);
                }}
                onTouchMove={(e) => {
                    if (!isDrawingRef.current) return;
                    e.preventDefault();
                    const coords = getCoordinates(e as any);
                    onAddPoint(coords.x, coords.y);
                }}
                onTouchEnd={() => {
                    isDrawingRef.current = false;
                    onStopDrawing();
                }}
                className={`w-full h-full object-contain z-10 transition-all ${isPickingColor ? 'cursor-crosshair' : drawingSettings.isEnabled ? 'cursor-crosshair bg-white/5' : ''}`}
            />
        </div>
    );
};
