/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { BentoGrid } from './components/BentoGrid';
import { AimTrainer } from './components/AimTrainer';
import { CreditsSection } from './components/CreditsSection';
import { Footer } from './components/Footer';

export default function App() {
  return (
    <div className="min-h-screen bg-[#090B10] text-gray-100 relative selection:bg-[#F59E0B] selection:text-black">

      {/* Navigation Header */}
      <Navbar />

      {/* Hero Section */}
      <HeroSection />

      {/* Bento Grid: Source 2 Tech, Esports Hub, Arsenal, Maps, Specs, Updates */}
      <BentoGrid />

      {/* 2D AK-47 Aim Trainer Module */}
      <AimTrainer />

      {/* Project Credits & Sources */}
      <CreditsSection />

      {/* Quiet Footer */}
      <Footer />
    </div>
  );
}
