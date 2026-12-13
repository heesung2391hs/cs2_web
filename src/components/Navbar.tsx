import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export const Navbar: React.FC = () => {
  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-[#090B10]/85 backdrop-blur-md border-b border-white/[0.08]">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 sm:gap-8 px-4 sm:px-6 lg:px-8 h-16">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#"
          className="font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
        >
          <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-[#F59E0B] text-black text-base font-black tracking-tighter shrink-0">
            CS2
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-lg sm:text-xl">Counter-Strike 2</span>
            <span className="text-xs font-sans font-medium text-gray-300 tracking-normal mt-1">
              팬 메이드, 공식 아님
            </span>
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Text Navigation */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-gray-400">
          <button
            onClick={() => scrollTo('game-tech')}
            className="hover:text-white hover:underline underline-offset-4 decoration-[#F59E0B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            엔진 기술
          </button>
          <button
            onClick={() => scrollTo('esports-hub')}
            className="hover:text-white hover:underline underline-offset-4 decoration-[#F59E0B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            이스포츠
          </button>
          <button
            onClick={() => scrollTo('arsenal-maps')}
            className="hover:text-white hover:underline underline-offset-4 decoration-[#F59E0B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            무기 &amp; 맵
          </button>
          <button
            onClick={() => scrollTo('aim-lab')}
            className="text-[#F59E0B] hover:text-[#FBBF24] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            에임 훈련소
          </button>
          <button
            onClick={() => scrollTo('credits')}
            className="hover:text-white hover:underline underline-offset-4 decoration-[#38BDF8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Credits
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <a
            href="https://store.steampowered.com/app/730/CounterStrike_2/"
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 bg-[#F59E0B] hover:bg-[#D97706] text-black font-semibold text-xs rounded-md transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>Steam 플레이</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </header>
  );
};
