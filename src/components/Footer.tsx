import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full bg-[#07090D] border-t border-white/[0.06] py-10 px-4 sm:px-6 lg:px-8 text-gray-400 text-xs">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
          <span className="font-display text-base font-bold text-white tracking-tight shrink-0">
            Counter-Strike 2
          </span>
          <span className="hidden sm:inline text-gray-700" aria-hidden="true">·</span>
          <div className="space-y-1">
            <p className="text-xs text-gray-400">
              © Valve Corporation. Valve, Counter-Strike, Source 2 are trademarks of Valve Corporation.
            </p>
            <p className="text-xs text-gray-300 font-medium">
              팬 메이드 프로젝트 · 공식 아님 (본 사이트는 Valve Corporation의 공식 사이트가 아닙니다.)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs text-gray-300">
          <a
            href="#credits"
            className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center hover:text-[#38BDF8] transition-colors"
          >
            Credits
          </a>
          <a
            href="https://www.counter-strike.net/"
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center hover:text-white transition-colors"
          >
            공식 사이트
          </a>
          <a
            href="https://store.steampowered.com/app/730/CounterStrike_2/"
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center hover:text-white transition-colors"
          >
            Steam 상점
          </a>
          <a
            href="#aim-lab"
            className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center hover:text-[#F59E0B] transition-colors"
          >
            에임 훈련소
          </a>
        </div>
      </div>
    </footer>
  );
};
