import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Download,
  Smartphone,
  SlidersHorizontal,
  Play,
  ShieldCheck,
  Volume2,
  Sun,
  Tablet,
} from 'lucide-react';

export default function DownloadPage() {
  const navigate = useNavigate();

  const features = [
    {
      icon: Play,
      title: 'Player Native Tanpa WebView',
      desc: 'Pemutar ExoPlayer bawaan Android untuk stream HLS dan MP4 yang cepat dan stabil.',
    },
    {
      icon: Sun,
      title: 'Gesture Kecerahan & Volume',
      desc: 'Geser naik atau turun di sisi kiri layar untuk kecerahan, dan sisi kanan untuk volume.',
    },
    {
      icon: SlidersHorizontal,
      title: 'Geser Horizontal & Double-Tap',
      desc: 'Geser kiri atau kanan untuk mempercepat video, atau ketuk dua kali untuk lompat 10 detik.',
    },
    {
      icon: ShieldCheck,
      title: 'Tanpa Iklan & Ringan',
      desc: 'Antarmuka gelap obsidian khusus layar sentuh dengan riwayat tontonan tersimpan lokal.',
    },
  ];

  return (
    <div className="min-h-screen pt-24 pb-24 px-4 sm:px-6 lg:px-10 max-w-[1100px] mx-auto">
      <button
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition-colors mb-8"
      >
        <ChevronLeft className="w-4 h-4" />
        Kembali ke Beranda
      </button>

      <div className="rounded-3xl bg-[#0A0A0C] border border-white/10 p-6 sm:p-10 mb-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/[0.08] text-zinc-200 border border-white/10 mb-4">
              <Smartphone className="w-3.5 h-3.5" />
              McMovies untuk Android
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
              Tonton Film & Series di Aplikasi Android Native
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 mt-3 leading-relaxed">
              Tampilan dan katalog sama seperti versi web, dioptimalkan khusus untuk layar sentuh
              dengan pemutar video native tanpa WebView serta kontrol gesture layar penuh.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-6">
              <a
                href="/downloads/McMovies.apk"
                download="McMovies-v1.0.0.apk"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-sm transition-all shadow-lg"
              >
                <Download className="w-4 h-4" />
                Unduh APK Android (v1.0.0)
              </a>
              <span className="text-xs text-zinc-400 px-3 py-2 rounded-full bg-white/[0.04] border border-white/[0.08]">
                Android 7.0+ • Gratis • Bebas Iklan
              </span>
            </div>
          </div>

          <div className="w-full lg:w-[320px] rounded-2xl bg-[#141418] border border-white/10 p-5 flex-none">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div>
                <div className="text-lg font-extrabold text-white tracking-tight">
                  McMovies<span className="text-red-500">.</span>
                </div>
                <div className="text-xs text-zinc-400">Package: com.mcmovies.app</div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-bold">
                v1.0.0
              </span>
            </div>
            <div className="space-y-3 pt-4 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span className="text-zinc-500">Pemutar Video</span>
                <span className="font-semibold text-white">Native ExoPlayer</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Minimal OS</span>
                <span className="font-semibold text-white">Android 7.0 (API 24+)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Kontrol Mobile</span>
                <span className="font-semibold text-white">Brightness, Volume, Seek</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Katalog</span>
                <span className="font-semibold text-white">Netflix ID, Film, Series, Dub Indo</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <div
              key={f.title}
              className="rounded-2xl bg-[#0A0A0C] border border-white/10 p-5 flex items-start gap-4"
            >
              <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/10 flex items-center justify-center flex-none">
                <Icon className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">{f.title}</h2>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{f.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl bg-[#0A0A0C] border border-white/10 p-6">
        <h2 className="text-base font-bold text-white mb-4">Cara Instal di Android</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08]">
            <div className="font-bold text-white mb-1">1. Unduh File APK</div>
            <p className="text-zinc-400 leading-relaxed">
              Tekan tombol Unduh APK Android di atas dan tunggu hingga file McMovies-v1.0.0.apk selesai diunduh.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08]">
            <div className="font-bold text-white mb-1">2. Izinkan Sumber Tidak Dikenal</div>
            <p className="text-zinc-400 leading-relaxed">
              Buka file APK dari notifikasi browser, lalu aktifkan izin instalasi dari browser jika diminta Android.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08]">
            <div className="font-bold text-white mb-1">3. Instal & Mulai Nonton</div>
            <p className="text-zinc-400 leading-relaxed">
              Tekan Instal, buka aplikasi McMovies, dan nikmati film serta series langsung dari player native.
            </p>
          </div>
        </div>
      </div>

      {/* iOS (iPhone & iPad) Section */}
      <div className="rounded-3xl bg-[#0A0A0C] border border-white/10 p-6 sm:p-10 mt-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/[0.08] text-zinc-200 border border-white/10 mb-4">
              <Tablet className="w-3.5 h-3.5" />
              McMovies untuk iOS (iPhone &amp; iPad)
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
              Versi iOS Native Tanpa WebView (iPhone &amp; iPad)
            </h2>
            <p className="text-sm text-zinc-400 mt-3 leading-relaxed">
              Dibangun dengan Flutter Native (AVPlayer) dengan tampilan adaptif penuh untuk seluruh
              ukuran layar iPhone dan iPad, kontrol gesture kecerahan/volume/seek, pengatur resolusi
              HLS, serta subtitle kustom.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-6">
              <a
                href="https://github.com/bagaskaradf2/McMovie/releases/download/ios-latest/McMovies.ipa"
                download="McMovies-v1.0.0.ipa"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-sm transition-all shadow-lg"
              >
                <Download className="w-4 h-4" />
                Unduh IPA iOS (v1.0.0)
              </a>
              <span className="text-xs text-zinc-400 px-3 py-2 rounded-full bg-white/[0.04] border border-white/[0.08]">
                iOS 13.0+ • iPhone &amp; iPad • Sideloadly / AltStore
              </span>
            </div>

            <div className="mt-5 p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] text-xs text-zinc-300 leading-relaxed space-y-1.5">
              <div className="font-bold text-white">Cara Instal via Sideloadly (Windows / Mac)</div>
              <p className="text-zinc-400">
                1. Unduh <span className="text-zinc-200 font-semibold">McMovies.ipa</span> di atas. 2. Hubungkan
                iPhone/iPad ke PC via kabel USB, buka <span className="text-zinc-200 font-semibold">Sideloadly</span>,
                seret file <span className="text-zinc-200 font-semibold">.ipa</span>, masukkan Apple ID, lalu tekan{' '}
                <span className="text-zinc-200 font-semibold">Start</span>. 3. Di iPhone/iPad buka{' '}
                <span className="text-zinc-200 font-semibold">Pengaturan &gt; Umum &gt; Manajemen VPN &amp; Perangkat</span>{' '}
                lalu pilih <span className="text-zinc-200 font-semibold">Percayai</span>.
              </p>
            </div>
          </div>

          <div className="w-full lg:w-[320px] rounded-2xl bg-[#141418] border border-white/10 p-5 flex-none">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div>
                <div className="text-lg font-extrabold text-white tracking-tight">
                  McMovies<span className="text-red-500">.</span>
                </div>
                <div className="text-xs text-zinc-400">iOS Universal (iPhone &amp; iPad)</div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-white/10 text-zinc-200 border border-white/15 text-xs font-bold">
                IPA Ready
              </span>
            </div>
            <div className="space-y-3 pt-4 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span className="text-zinc-500">Pemutar Video</span>
                <span className="font-semibold text-white">Native AVPlayer</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Resolusi Layar</span>
                <span className="font-semibold text-white">Semua iPhone &amp; iPad</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Pengaturan Video</span>
                <span className="font-semibold text-white">Resolusi HLS, Speed, Layar</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Subtitle</span>
                <span className="font-semibold text-white">Font, Posisi Bebas, Sync</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
