
import React from 'react';
import { ArrowDownTrayIcon } from './Icons';

interface HeaderProps {
    onInstall?: () => void;
    showInstallButton?: boolean;
}

export const Header: React.FC<HeaderProps> = ({ onInstall, showInstallButton }) => {
    return (
        <header className="relative mb-4 min-h-[72px] flex items-center justify-center px-2">
            <div className="pointer-events-none flex flex-col items-center text-center">
                <h1 className="metallic-gold-title text-[clamp(1.9rem,4vw,3.75rem)] font-black uppercase leading-none">
                    Clap Money Trading
                </h1>
                <div className="mt-2 h-px w-[min(460px,72vw)] bg-gradient-to-r from-transparent via-yellow-300/80 to-transparent shadow-[0_0_18px_rgba(250,204,21,0.75)]" />
            </div>
            
            {showInstallButton && (
                <button 
                    onClick={onInstall}
                    className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg transition-all duration-200 shadow-lg shadow-indigo-500/20 active:scale-95"
                >
                    <ArrowDownTrayIcon className="w-5 h-5" />
                    <span className="font-medium">Install App</span>
                </button>
            )}
        </header>
    );
};
