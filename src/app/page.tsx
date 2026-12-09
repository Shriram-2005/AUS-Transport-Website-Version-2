'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  Truck,
  Thermometer,
  ShieldCheck,
  Clock,
  Wind,
  Activity,
  MapPin,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  ClipboardCheck,
  Navigation,
  Layers,
  PhoneCall,
} from 'lucide-react';
import { Header } from '@/components/Header';
import { BrandLogo } from '@/components/BrandLogo';
import Hyperspeed from '@/components/Hyperspeed';
import { useTheme } from '@/components/ThemeProvider';

export default function HomePage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data: { user } }) => {
        setIsSignedIn(Boolean(user));
      }).catch(() => setIsSignedIn(false));
    } catch {
      setIsSignedIn(false);
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col relative bg-slate-50 dark:bg-[#060609] text-gray-900 dark:text-zinc-100 transition-colors duration-300">
      {/* FULL-PAGE INTERACTIVE HYPERSPEED 3D BACKGROUND */}
      <div className="fixed inset-0 z-0 pointer-events-auto">
        <Hyperspeed
          curve="winding"
          curvature={1}
          speed={1.1}
          boost={3}
          fov={90}
          boostFov={130}
          lanes={3}
          roadWidth={10}
          medianWidth={2}
          density={52}
          trailLength={1.15}
          lightSize={1.05}
          poles={28}
          dust={140}
          glow={isDark ? 0.9 : 0.6}
          reflections={0.65}
          roadOpacity={isDark ? 0.42 : 0.28}
          steer={0.35}
          tailColors={isDark ? ['#f43f5e', '#d946ef', '#8b5cf6'] : ['#e11d48', '#9333ea', '#6366f1']}
          headColors={isDark ? ['#06b6d4', '#3b82f6', '#38bdf8'] : ['#0284c7', '#2563eb', '#0891b2']}
          poleColors={isDark ? ['#22d3ee', '#818cf8'] : ['#0284c7', '#4f46e5']}
          interactive
          theme={theme}
          roadColor={isDark ? '#07070b' : '#e4e4ec'}
          lineColor={isDark ? '#2c2c38' : '#b8b8c6'}
        />
        <div
          className={`absolute inset-0 pointer-events-none transition-colors duration-300 ${
            isDark
              ? 'bg-gradient-to-b from-black/35 via-black/45 to-black/75'
              : 'bg-gradient-to-b from-white/45 via-white/50 to-white/80'
          }`}
        />
      </div>

      <Header />

      <main className="flex-1 relative z-10 pointer-events-none">
        {/* SECTION 1: HERO */}
        <section className="relative min-h-[min(86dvh,740px)] flex items-center justify-center border-b border-black/10 dark:border-white/10">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 md:px-10 py-14 sm:py-20 text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-black/15 dark:border-white/15 bg-white/75 dark:bg-zinc-900/75 backdrop-blur-md text-xs font-bold tracking-wide uppercase text-gray-800 dark:text-zinc-200 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Specialized Day-Old Chicks Logistics</span>
            </div>

            <h1 className="text-[clamp(2rem,4.8vw,4rem)] font-black tracking-tight leading-[1.08] text-gray-950 dark:text-white max-w-4xl mx-auto drop-shadow-xs">
              Climate-Controlled Transit for{' '}
              <span className="bg-gradient-to-r from-cyan-600 via-blue-600 to-purple-600 dark:from-cyan-400 dark:via-blue-400 dark:to-fuchsia-400 bg-clip-text text-transparent">
                Day-Old Chicks
              </span>
            </h1>

            <p className="text-[clamp(0.95rem,1.5vw,1.2rem)] text-gray-800 dark:text-zinc-200 max-w-2xl mx-auto leading-relaxed font-medium">
              AUS Transport delivers precision-ventilated, biosecure hatchery-to-farm transportation engineered to protect chick vitality across every kilometer.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 pointer-events-auto">
              <Link
                href={isSignedIn ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-black text-white dark:bg-white dark:text-black font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all shadow-lg"
              >
                <span>{isSignedIn ? 'Open Fleet Dashboard' : 'Sign In to Fleet Console'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#services"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-black/20 dark:border-white/20 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md text-gray-900 dark:text-white font-bold text-sm hover:bg-black/5 dark:hover:bg-white/10 transition-all"
              >
                <span>Explore Chick Transport Services</span>
              </a>
              <a
                href="#workflow"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-black/15 dark:border-white/15 bg-white/65 dark:bg-zinc-900/65 backdrop-blur-md text-gray-800 dark:text-zinc-200 font-bold text-sm hover:bg-black/5 dark:hover:bg-white/10 transition-all"
              >
                <span>See Dispatch Process</span>
              </a>
            </div>

            <p className="text-[11px] font-mono font-semibold text-gray-600 dark:text-zinc-300 pt-2">
              Move cursor to steer &middot; Press and hold anywhere on the background to boost
            </p>
          </div>
        </section>

        {/* SECTION 2: KEY OPERATIONAL METRICS */}
        <section className="py-12 sm:py-16 px-4 sm:px-6 md:px-10 max-w-6xl mx-auto pointer-events-auto">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {[
              {
                label: 'Chick Viability',
                value: '99.4%',
                sub: 'Low-stress thermal stability',
                icon: ShieldCheck,
                accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
              },
              {
                label: 'Thermal Precision',
                value: '30 - 32°C',
                sub: 'Active airflow regulation',
                icon: Thermometer,
                accent: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
              },
              {
                label: 'Dispatch Window',
                value: '24 / 7',
                sub: 'Priority night-corridor runs',
                icon: Clock,
                accent: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
              },
              {
                label: 'Biosecurity Protocol',
                value: '100%',
                sub: 'Sanitized before every load',
                icon: ClipboardCheck,
                accent: 'text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/20',
              },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="p-4 sm:p-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-zinc-900/70 backdrop-blur-md space-y-2 shadow-xs"
                >
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${stat.accent}`}>
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <p className="text-[11px] uppercase font-bold tracking-wider text-gray-500 dark:text-zinc-400">
                    {stat.label}
                  </p>
                  <p className="text-[clamp(1.25rem,2.4vw,2rem)] font-black font-mono text-gray-950 dark:text-white">
                    {stat.value}
                  </p>
                  <p className="text-xs text-gray-600 dark:text-zinc-400">{stat.sub}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: CORE SERVICES */}
        <section
          id="services"
          className="py-12 sm:py-16 px-4 sm:px-6 md:px-10 border-y border-black/10 dark:border-white/10 bg-white/55 dark:bg-zinc-950/55 backdrop-blur-md pointer-events-auto"
        >
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                Our Services
              </span>
              <h2 className="text-[clamp(1.5rem,3vw,2.25rem)] font-black tracking-tight text-gray-950 dark:text-white">
                Built Exclusively for Live Day-Old Chicks
              </h2>
              <p className="text-sm sm:text-base text-gray-700 dark:text-zinc-300">
                Every vehicle, route schedule, and handling step is designed around fresh-hatched poultry welfare and zero-delay farm delivery.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {[
                {
                  title: 'Ventilated Chick Vans',
                  desc: 'Purpose-built insulated cabins with forced-air circulation to prevent heat buildup and CO2 pockets.',
                  icon: Wind,
                },
                {
                  title: 'Hatchery-to-Farm Express',
                  desc: 'Direct point-to-point dispatch timed immediately after chick grading and boxing at the hatchery.',
                  icon: Truck,
                },
                {
                  title: 'Night-Transit Corridors',
                  desc: 'Cool-hour highway scheduling to minimize ambient heat stress during peak summer seasons.',
                  icon: Navigation,
                },
                {
                  title: 'Multi-Tier Box Securing',
                  desc: 'Custom spacing channels between chick boxes ensuring uniform airflow across every stack.',
                  icon: Layers,
                },
                {
                  title: 'Sanitization & Biosecurity',
                  desc: 'High-pressure disinfectant washdowns and cabin fumigation logs prior to every hatchery dock-in.',
                  icon: ShieldCheck,
                },
                {
                  title: 'Transparent Trip Billing',
                  desc: 'Accurate kilometer tracking, digital DC logs, toll reconciliation, and clean monthly invoicing.',
                  icon: Activity,
                },
              ].map((svc) => {
                const Icon = svc.icon;
                return (
                  <div
                    key={svc.title}
                    className="p-5 sm:p-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white/80 dark:bg-zinc-900/75 backdrop-blur-md hover:border-cyan-500/50 transition-all space-y-3 shadow-2xs"
                  >
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-gray-950 dark:text-white">{svc.title}</h3>
                    <p className="text-xs sm:text-sm text-gray-600 dark:text-zinc-300 leading-relaxed">{svc.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 4: CLIMATE & BIOSECURITY ENGINEERING */}
        <section id="environment" className="py-12 sm:py-16 px-4 sm:px-6 md:px-10 max-w-6xl mx-auto pointer-events-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-10 items-center">
            <div className="p-6 sm:p-8 rounded-3xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-zinc-900/70 backdrop-blur-md space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                Cabin Environment
              </span>
              <h2 className="text-[clamp(1.5rem,3vw,2.25rem)] font-black tracking-tight text-gray-950 dark:text-white">
                Balanced Airflow &amp; Biosecurity on Every Route
              </h2>
              <p className="text-sm sm:text-base text-gray-700 dark:text-zinc-300 leading-relaxed">
                Day-old chicks cannot regulate body temperature during their first 48 hours. Our carriers maintain continuous fresh-air exchange and cushioned ride stability from loading bay to brooder house.
              </p>

              <ul className="space-y-2.5 pt-2">
                {[
                  'Dual-fan intake & exhaust circulation with backup battery power',
                  'Insulated composite panels reducing external solar heat transfer',
                  'Dedicated clean-zone driver & handler entry checklists',
                  'Immediate post-unloading washdown between farm deliveries',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-800 dark:text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  title: 'Target Cabin Temp',
                  metric: '30 - 32°C',
                  detail: 'Monitored at front, center, and rear box zones.',
                },
                {
                  title: 'Relative Humidity',
                  metric: '55 - 65%',
                  detail: 'Prevents dehydration on long inter-state routes.',
                },
                {
                  title: 'Air Exchange',
                  metric: 'Continuous',
                  detail: 'Channel-guided flow across all perforated chick crates.',
                },
                {
                  title: 'Shock Damping',
                  metric: 'Low-Vibration',
                  detail: 'Balanced suspension for smooth highway & rural farm roads.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="p-5 rounded-2xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-zinc-900/75 backdrop-blur-md space-y-1.5 shadow-2xs"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                    {card.title}
                  </p>
                  <p className="text-xl font-black font-mono text-gray-950 dark:text-white">{card.metric}</p>
                  <p className="text-xs text-gray-600 dark:text-zinc-300 leading-relaxed">{card.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 5: HATCHERY DISPATCH WORKFLOW */}
        <section id="workflow" className="py-12 sm:py-16 px-4 sm:px-6 md:px-10 border-y border-black/10 dark:border-white/10 bg-white/55 dark:bg-zinc-950/55 backdrop-blur-md pointer-events-auto">
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400">
                Dispatch Workflow
              </span>
              <h2 className="text-[clamp(1.5rem,3vw,2.25rem)] font-black tracking-tight text-gray-950 dark:text-white">
                From Hatcher Tray to Brooder Floor
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  step: '01',
                  title: 'Sanitize & Pre-Condition',
                  desc: 'Vehicle interior is disinfected, dried, and stabilized to target temperature before arrival.',
                },
                {
                  step: '02',
                  title: 'Balanced Box Loading',
                  desc: 'Ventilated chick boxes are stacked with spacing rails and DC quantities verified.',
                },
                {
                  step: '03',
                  title: 'Express Highway Transit',
                  desc: 'Trained poultry drivers follow non-stop routes with scheduled cabin checks.',
                },
                {
                  step: '04',
                  title: 'Farm Handover & Log',
                  desc: 'Chicks are unloaded directly at the brooder shed with opening/closing KM & DC sign-off.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-5 rounded-2xl border border-black/10 dark:border-white/10 bg-white/80 dark:bg-zinc-900/75 backdrop-blur-md space-y-2.5"
                >
                  <span className="inline-block px-2.5 py-1 rounded-lg bg-black text-white dark:bg-white dark:text-black font-mono text-xs font-black">
                    STEP {item.step}
                  </span>
                  <h3 className="text-base font-bold text-gray-950 dark:text-white">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-zinc-300 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 6: FLEET CONFIGURATIONS */}
        <section id="fleet" className="py-12 sm:py-16 px-4 sm:px-6 md:px-10 max-w-6xl mx-auto space-y-8 pointer-events-auto">
          <div className="max-w-2xl space-y-2 p-5 rounded-2xl bg-white/75 dark:bg-zinc-900/70 backdrop-blur-md border border-black/10 dark:border-white/10">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              Fleet Configurations
            </span>
            <h2 className="text-[clamp(1.5rem,3vw,2.25rem)] font-black tracking-tight text-gray-950 dark:text-white">
              Scalable Capacity for Every Hatch Size
            </h2>
            <p className="text-sm sm:text-base text-gray-700 dark:text-zinc-300">
              Whether dispatching regional broiler batches or high-volume inter-state breeder stock, our fleet scales cleanly to your hatch schedule.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {[
              {
                name: 'Regional Chick Van',
                capacity: '10,000 - 18,000 Chicks',
                ideal: 'Short-haul farm clusters & rural approach roads',
                specs: ['Compact wheelbase maneuverability', 'Forced roof-mounted ventilation', 'Fast turn-around sanitization'],
              },
              {
                name: 'Medium Insulated Carrier',
                capacity: '20,000 - 35,000 Chicks',
                ideal: 'Daily commercial hatchery distribution',
                specs: ['Multi-zone cabin air ducts', 'Racked airflow channels', 'GPS & odometer trip logging'],
              },
              {
                name: 'Long-Haul Express Unit',
                capacity: '40,000+ Chicks',
                ideal: 'Inter-state overnight express corridors',
                specs: ['Full thermal wall insulation', 'Dual-driver overnight capability', 'Backup auxiliary fan power'],
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className="p-5 sm:p-6 rounded-2xl border border-black/10 dark:border-white/10 bg-white/80 dark:bg-zinc-900/75 backdrop-blur-md flex flex-col justify-between space-y-4 shadow-2xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base sm:text-lg font-extrabold text-gray-950 dark:text-white">{tier.name}</h3>
                    <MapPin className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  </div>
                  <p className="font-mono text-sm font-black text-blue-600 dark:text-blue-400">{tier.capacity}</p>
                  <p className="text-xs text-gray-600 dark:text-zinc-400">{tier.ideal}</p>
                </div>

                <ul className="space-y-2 pt-3 border-t border-black/10 dark:border-white/10">
                  {tier.specs.map((sp) => (
                    <li key={sp} className="flex items-center gap-2 text-xs text-gray-700 dark:text-zinc-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{sp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 7: OPERATIONS PORTAL & DISPATCH CTA (100% Theme-Toggle Oriented) */}
        <section className="py-12 sm:py-16 px-4 sm:px-6 md:px-10 max-w-6xl mx-auto pointer-events-auto">
          <div className="relative overflow-hidden rounded-3xl border border-black/15 dark:border-white/15 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-xl text-gray-950 dark:text-white p-6 sm:p-10 md:p-12 flex flex-col md:flex-row md:items-center md:justify-between gap-6 shadow-xl transition-colors duration-300">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                <PhoneCall className="w-3.5 h-3.5" />
                <span>AUS Transport Operations Console</span>
              </div>
              <h2 className="text-[clamp(1.35rem,2.6vw,2rem)] font-black tracking-tight">
                Manage Fleet Trips, Invoices, Fuel &amp; P&amp;L in One Place
              </h2>
              <p className="text-xs sm:text-sm text-gray-600 dark:text-zinc-300 leading-relaxed">
                Authorized dispatchers and fleet administrators can sign in to track vehicle kilometers, driver settlements, documents, and live trip ledgers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href={isSignedIn ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-black text-white dark:bg-white dark:text-black font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all shadow-md"
              >
                <span>{isSignedIn ? 'Open Fleet Dashboard' : 'Sign In to Console'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#fleet"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-black/20 dark:border-white/25 bg-black/5 dark:bg-white/10 text-gray-900 dark:text-white font-bold text-sm hover:bg-black/10 dark:hover:bg-white/20 transition-all"
              >
                <span>View Fleet Capacity</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-black/10 dark:border-white/10 bg-white/80 dark:bg-black/80 backdrop-blur-md py-8 px-4 sm:px-6 md:px-10">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-600 dark:text-zinc-400">
          <div className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">
            <BrandLogo size="sm" showText={false} />
            <span>AUS Transport &middot; Day-Old Chicks Logistics</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-semibold">
            <Link href="/" className="hover:text-black dark:hover:text-white transition-colors">
              Home
            </Link>
            <a href="#services" className="hover:text-black dark:hover:text-white transition-colors">
              Services
            </a>
            <a href="#workflow" className="hover:text-black dark:hover:text-white transition-colors">
              Workflow
            </a>
            <a href="#fleet" className="hover:text-black dark:hover:text-white transition-colors">
              Fleet
            </a>
            <Link href={isSignedIn ? '/dashboard' : '/login'} className="hover:text-black dark:hover:text-white transition-colors">
              {isSignedIn ? 'Dashboard' : 'Login'}
            </Link>
          </div>
          <p className="font-mono text-[11px]">
            &copy; {new Date().getFullYear()} AUS Transport. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
