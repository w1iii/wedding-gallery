"use client";

import { useEffect, useRef, useState } from "react";
import type { Swiper as SwiperInstance } from "swiper";
import { A11y, EffectCards, Keyboard } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { type VisibleShot } from "@/lib/wall";
import "swiper/css";
import "swiper/css/a11y";
import "swiper/css/effect-cards";

const controlsClass = "min-h-12 rounded-lg border border-stone-300 bg-white px-4 font-medium disabled:opacity-40";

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
        <p className="absolute inset-0 grid place-items-center px-4 text-center text-stone-600" role="status">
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

  return (
    <section aria-label={`Swipe through shots from Table ${table}`} className="mx-auto w-full max-w-lg">
      <Swiper
        a11y={{ slideLabelMessage: "Shot {{index}} of {{slidesLength}}" }}
        cardsEffect={{ perSlideOffset: 6, perSlideRotate: 2, slideShadows: false }}
        effect="cards"
        keyboard={{ enabled: true, onlyInViewport: true }}
        modules={[A11y, EffectCards, Keyboard]}
        onSlideChange={(instance) => setActive(instance.activeIndex)}
        onSwiper={(instance) => { swiper.current = instance; }}
      >
        {shots.map((shot, index) => (
          <SwiperSlide key={shot.id}>
            <article
              aria-hidden={active !== index}
              className="grid h-[min(64dvh,38rem)] min-h-64 grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-2xl border border-stone-200 bg-white"
            >
              <div className="relative min-h-0 bg-stone-100">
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
                  <span className="absolute inset-0 grid place-items-center text-stone-600">Video</span>
                )}
              </div>
              <div className="px-4 py-3 wrap-break-word">
                <p className="text-sm font-medium">{shot.name || `Shared by Table ${table}`}</p>
                {shot.message && <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">{shot.message}</p>}
              </div>
            </article>
          </SwiperSlide>
        ))}
      </Swiper>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button className={controlsClass} disabled={active === 0} onClick={() => swiper.current?.slidePrev()} type="button">Previous</button>
        <p aria-live="polite" className="text-center text-sm text-stone-600">{active + 1} of {shots.length}</p>
        <button className={controlsClass} disabled={active === shots.length - 1} onClick={() => swiper.current?.slideNext()} type="button">Next</button>
      </div>
    </section>
  );
}
