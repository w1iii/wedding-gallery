"use client";

import { useEffect, useRef, useState } from "react";
import type { Swiper as SwiperInstance } from "swiper";
import { A11y, EffectCards, Keyboard } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { type VisibleShot } from "@/lib/wall";
import "swiper/css";
import "swiper/css/a11y";
import "swiper/css/effect-cards";

const controlsClass = "button-secondary px-3 sm:px-4";

function tryPlay(video: HTMLVideoElement) {
  // Browsers can block autoplay; the Play button remains available.
  void video.play().catch(() => {});
}

function ActiveVideo({ url }: { url: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    tryPlay(player);
    return () => player.pause();
  }, []);

  function togglePlayback() {
    const player = video.current;
    if (!player) return;
    if (player.paused) tryPlay(player);
    else player.pause();
  }

  function toggleSound() {
    const player = video.current;
    if (!player) return;
    player.muted = !player.muted;
    setMuted(player.muted);
    if (!player.muted && player.paused) tryPlay(player);
  }

  return (
    <>
      <video
        aria-label="Wedding video"
        className="h-full w-full object-contain"
        muted={muted}
        onEnded={() => setPlaying(false)}
        onError={() => setUnavailable(true)}
        onPause={() => setPlaying(false)}
        onPlaying={() => setPlaying(true)}
        playsInline
        ref={video}
        src={url}
      />
      {unavailable ? (
        <p className="absolute inset-0 grid place-items-center px-4 text-center text-muted" role="status">
          This video can’t play in this browser.
        </p>
      ) : (
        <div className="swiper-no-swiping absolute right-2 bottom-2 left-2 flex flex-wrap justify-center gap-2">
          <button className={controlsClass} onClick={togglePlayback} type="button">{playing ? "Pause" : "Play"}</button>
          <button className={controlsClass} onClick={toggleSound} type="button">{muted ? "Tap for sound" : "Mute"}</button>
        </div>
      )}
    </>
  );
}

export function ShotStack({ shots, table }: { shots: VisibleShot[]; table: number }) {
  const swiper = useRef<SwiperInstance | null>(null);
  const [active, setActive] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  return (
    <section aria-label={`Swipe through shots from Table ${table}`} className="w-full max-w-[clamp(15rem,calc(100dvh-18rem),30rem)]">
      <Swiper
        a11y={{ slideLabelMessage: "Shot {{index}} of {{slidesLength}}" }}
        cardsEffect={{ perSlideOffset: 6, perSlideRotate: 2, slideShadows: false }}
        effect="cards"
        followFinger={!reduceMotion}
        keyboard={{ enabled: true, onlyInViewport: true }}
        modules={[A11y, EffectCards, Keyboard]}
        onSlideChange={(instance) => setActive(instance.activeIndex)}
        onSwiper={(instance) => { swiper.current = instance; }}
        speed={reduceMotion ? 0 : 300}
      >
        {shots.map((shot, index) => (
          <SwiperSlide className="h-auto! overflow-visible!" key={shot.id}>
            <article
              aria-hidden={active !== index}
              className="flex h-full flex-col rounded-sm border border-stone-200 bg-white p-2.5 pb-4 text-ink shadow-lg sm:p-3.5 sm:pb-5"
            >
              <div className="relative aspect-square shrink-0 overflow-hidden bg-stone-100">
                {shot.mediaType === "photo" ? (
                  <img
                    alt={`Photo from Table ${table}`}
                    className="h-full w-full object-contain select-none"
                    draggable={false}
                    loading={index === 0 ? "eager" : "lazy"}
                    src={shot.url}
                  />
                ) : active === index ? (
                  <ActiveVideo url={shot.url} />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-muted">Video</span>
                )}
              </div>
              <div className="px-1 pt-3 wrap-break-word">
                <p className="font-serif text-xl leading-tight font-semibold">{shot.name || `Shared by Table ${table}`}</p>
                {shot.message && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{shot.message}</p>}
              </div>
            </article>
          </SwiperSlide>
        ))}
      </Swiper>
      <div className="relative z-10 mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <button className={`${controlsClass} justify-self-start bg-ivory shadow-md hover:bg-paper focus-visible:outline-ivory`} disabled={active === 0} onClick={() => swiper.current?.slidePrev()} type="button">Previous</button>
        <p aria-live="polite" className="rounded-full bg-black/65 px-3 py-1 text-center text-sm whitespace-nowrap tabular-nums">{active + 1} of {shots.length}</p>
        <button className={`${controlsClass} justify-self-end bg-ivory shadow-md hover:bg-paper focus-visible:outline-ivory`} disabled={active === shots.length - 1} onClick={() => swiper.current?.slideNext()} type="button">Next</button>
      </div>
      {shots.length > 1 && <p className="mt-2 text-center text-sm">Swipe to see more shots.</p>}
    </section>
  );
}
