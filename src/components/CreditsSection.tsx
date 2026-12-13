import React from 'react';
import { Image, Bot, UserCheck } from 'lucide-react';

export const CreditsSection: React.FC = () => {
  return (
    <section
      id="credits"
      className="scroll-mt-16 w-full bg-[#0A0D14] border-t border-white/[0.08] py-14 sm:py-16 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08] mb-8">
          <div>
            <div className="text-xs font-mono text-[#38BDF8] mb-1.5">
              Project Credits &amp; Attribution
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
              Credits · 출처 및 제작 기여
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-gray-400 max-w-md leading-relaxed">
            본 사이트는 개인 학습·포트폴리오 목적의 비공식 팬 메이드 프로젝트이며, 사용된 리소스와 역할 분담을 투명하게 표기합니다.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 01. Assets & Sound Sources */}
          <div className="bg-[#10131B] border border-white/[0.08] rounded-xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#38BDF8] mb-2">
                <Image className="w-4 h-4 shrink-0" />
                <span>01. 리소스 · 배경 · 사운드 출처</span>
              </div>
              <h3 className="text-lg font-bold font-display text-white mb-3">
                배경 이미지 &amp; 합성 오디오
              </h3>
              <ul className="space-y-2.5 text-xs sm:text-sm text-gray-300 leading-relaxed">
                <li>
                  <strong className="text-white">히어로 배경 이미지:</strong> Source 2 전술 아레나 콘셉트로 AI 생성한 오리지널 팬 아트 일러스트 (외부 사진 도용 없음)
                </li>
                <li>
                  <strong className="text-white">총기·타격 사운드:</strong> Web Audio API 오실레이터 및 노이즈 필터로 실시간 합성한 프로시저럴 사운드 (외부 음원 파일 미사용)
                </li>
                <li>
                  <strong className="text-white">3D · 맵 · 실시간 피드:</strong> Sketchfab AK-47 3D 모델(제작: blazitt), CS2 공식 Active Duty 레이더, Liquipedia 대진표 및 Steam App 730 뉴스 API
                </li>
              </ul>
            </div>
          </div>

          {/* 02. AI Contribution */}
          <div className="bg-[#10131B] border border-white/[0.08] rounded-xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#F59E0B] mb-2">
                <Bot className="w-4 h-4 shrink-0" />
                <span>02. AI가 한 일</span>
              </div>
              <h3 className="text-lg font-bold font-display text-white mb-3">
                구현 · 시뮬레이션 · API 연동
              </h3>
              <ul className="space-y-2.5 text-xs sm:text-sm text-gray-300 leading-relaxed">
                <li>
                  <strong className="text-white">프론트엔드 &amp; 벤토 UI 개발:</strong> 다크 옵시디언 테마 기반의 반응형 컴포넌트와 단일 HTML 프로토타입 코드 작성
                </li>
                <li>
                  <strong className="text-white">인터랙티브 Canvas 엔진:</strong> 서브틱 vs 64틱 비교 시각화, 탄환 관통 연막탄, 2D Grid Flick · 30발 반동 트레이너 및 PNG 결과지 생성 구현
                </li>
                <li>
                  <strong className="text-white">오디오·실시간 데이터 파이프라인:</strong> Web Audio API 격발음 합성 엔진과 Liquipedia · Steam 패치노트 프록시 연동
                </li>
              </ul>
            </div>
          </div>

          {/* 03. Creator Contribution */}
          <div className="bg-[#10131B] border border-white/[0.08] rounded-xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-gray-200 mb-2">
                <UserCheck className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <span>03. 내가 한 일 (Creator)</span>
              </div>
              <h3 className="text-lg font-bold font-display text-white mb-3">
                서비스 기획 · 디자인 피드백 · 검수
              </h3>
              <ul className="space-y-2.5 text-xs sm:text-sm text-gray-300 leading-relaxed">
                <li>
                  <strong className="text-white">서비스 기획 &amp; 기능 구성:</strong> CS2 핵심 3대 체험(서브틱·AK-47 3D·공식 맵)과 에임 훈련·PNG 결과지 저장 흐름 설계
                </li>
                <li>
                  <strong className="text-white">디자인 및 사용성 피드백:</strong> 핵심 모듈 타이포그래피 강조, 모바일 히어로 어두운 오버레이 보강, 12px 이상 텍스트·큰 터치 영역 개선 요청
                </li>
                <li>
                  <strong className="text-white">실전 테스트 &amp; 최종 검수:</strong> 사양별 프레임 계산, Grid Flick 과녁·탄착점 결과지 렌더링 정합성 및 전체 화면 최종 검증
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
