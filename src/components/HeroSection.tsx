import React, { useState } from 'react';
import { ArrowRight, ArrowUpRight, Volume2 } from 'lucide-react';
import { soundEngine } from '../utils/audio';
import heroBackdrop from '../assets/images/cs2_tactical_hero_1794816031125.jpg';

export const HeroSection: React.FC = () => {
  const [muzzleFlash, setMuzzleFlash] = useState<boolean>(false);

  const handleHeroAudioPreview = () => {
    soundEngine.playAK47Shot();
    setMuzzleFlash(true);
    setTimeout(() => setMuzzleFlash(false), 90);
  };

  const scrollToAimLab = () => {
    const el = document.getElementById('aim-lab');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section className="relative w-full bg-[#090B10] border-b border-white/[0.08] overflow-hidden">
      {/* Full-bleed Architectural Source 2 Hero Backdrop */}
      <div className="relative min-h-[600px] lg:min-h-[640px] flex items-end">
        <img
          src={heroBackdrop}
          alt="Counter-Strike 2 Source 2 volumetric sunlight tactical arena"
          className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
        />

        {/* Mobile readability dark scrim + measured editorial contrast scrims */}
        <div className="absolute inset-0 bg-[#090B10]/65 md:bg-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#090B10]/95 via-[#090B10]/85 to-[#090B10]/70 md:from-[#090B10] md:via-[#090B10]/85 md:to-[#090B10]/30 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/55 md:via-transparent to-[#090B10]/75 md:to-[#090B10]/50 pointer-events-none" />

        {muzzleFlash && (
          <div className="absolute inset-0 bg-[#F59E0B]/10 pointer-events-none transition-opacity duration-75" />
        )}

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12">
          <div className="max-w-2xl">
            {/* Unboxed Clean Kicker Metadata */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-gray-300 mb-5">
              <span className="text-[#F59E0B] font-semibold">Source 2 Engine</span>
              <span className="text-gray-600" aria-hidden="true">·</span>
              <span>Sub-Tick Architecture</span>
              <span className="text-gray-600" aria-hidden="true">·</span>
              <span>Volumetric Smoke</span>
            </div>

            {/* Balanced Editorial Display Headline */}
            <h1
              className="font-display font-bold text-white tracking-tight leading-[0.98] mb-5"
              style={{ fontSize: 'clamp(2.6rem, 5.2vw, 4.4rem)', textWrap: 'balance' }}
            >
              Beyond the Tick.
              <br />
              <span className="text-[#F59E0B]">Precision Rebuilt.</span>
            </h1>

            <p className="text-sm sm:text-base text-gray-300 leading-relaxed max-w-xl mb-8">
              탄환에 반응해 흩어지는 입체 연막탄, 틱 간격 없는 밀리초 단위 서브틱 판정,
              실시간 프로 대회 일정과 브라우저 AK-47 에임 트레이너까지 한 화면에서 경험하세요.
            </p>

            {/* Primary & Secondary Action Group */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={scrollToAimLab}
                className="min-h-[44px] px-6 py-3 bg-[#F59E0B] hover:bg-[#D97706] text-black font-semibold text-sm rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>AK-47 에임 훈련 시작</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href="https://store.steampowered.com/app/730/CounterStrike_2/"
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-5 py-3 bg-[#10131B]/90 hover:bg-[#161A24] border border-white/[0.14] text-white font-medium text-sm rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Steam 무료 설치</span>
                <ArrowUpRight className="w-4 h-4 text-gray-400" />
              </a>

              <button
                onClick={handleHeroAudioPreview}
                className="min-h-[44px] px-4 py-3 text-gray-200 hover:text-[#F59E0B] text-xs font-mono transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                title="Web Audio API AK-47 격발음 테스트"
              >
                <Volume2 className="w-4 h-4" />
                <span>AK-47 격발음 테스트</span>
              </button>
            </div>
          </div>

          {/* 4-Column Key Platform Strip */}
          <div className="mt-14 pt-6 border-t border-white/[0.12] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="text-xs sm:text-[11px] font-mono text-gray-300 sm:text-gray-400 mb-1">Network Tickless</div>
              <div className="text-base font-semibold text-white">Sub-Tick 정밀 판정</div>
            </div>
            <div>
              <div className="text-xs sm:text-[11px] font-mono text-gray-300 sm:text-gray-400 mb-1">Esports Feed</div>
              <div className="text-base font-semibold text-white">Liquipedia 실시간 대진표</div>
            </div>
            <div>
              <div className="text-xs sm:text-[11px] font-mono text-gray-300 sm:text-gray-400 mb-1">3D &amp; Radar</div>
              <div className="text-base font-semibold text-white">AK-47 3D · 공식 맵 레이더</div>
            </div>
            <div>
              <div className="text-xs sm:text-[11px] font-mono text-gray-300 sm:text-gray-400 mb-1">Aim Engine</div>
              <div className="text-base font-semibold text-white">1:1 Grid Flick &amp; 30발 반동</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
