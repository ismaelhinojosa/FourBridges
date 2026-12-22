"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, MapPin, Pause, Play } from "lucide-react";

const photos = [
  ["/images/hero/Sevilla-1.png", "seville"],
  ["/images/hero/achill island-1.png", "achill"],
  ["/images/hero/Brighton-1.png", "brighton"],
  ["/images/hero/Cadiz-a.png", "cadiz"],
  ["/images/hero/Dublin-1.png", "dublin"],
  ["/images/hero/eastbourne-1.png", "eastbourne"],
  ["/images/hero/Edimburgo-1.png", "edinburgh"],
  ["/images/hero/Lisboa-1.png", "lisbon"],
  ["/images/hero/newport-1.png", "newport"],
  ["/images/hero/Sevilla-2.png", "seville"],
  ["/images/hero/Brighton-2.png", "brighton"],
  ["/images/hero/Dublin-2.png", "dublin"],
  ["/images/hero/eastbourne-2.png", "eastbourne"],
  ["/images/hero/Edimburgo-2.png", "edinburgh"],
  ["/images/hero/Lisboa-2.png", "lisbon"],
  ["/images/hero/Sevilla-3.png", "seville"],
  ["/images/hero/Brighton-3.png", "brighton"],
  ["/images/hero/Dublin-3.png", "dublin"],
  ["/images/hero/Lisboa-3.png", "lisbon"],
  ["/images/hero/Sevilla-4.png", "seville"],
  ["/images/hero/Brighton-4.png", "brighton"],
  ["/images/hero/Dublin-4.png", "dublin"],
] as const;

export default function HeroCarousel() {
  const t = useTranslations("hero");
  const [viewport, api] = useEmblaCarousel({
    loop: true, duration: 32,
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPlaying(!preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!api) return;
    const update = () => setCurrent(api.selectedScrollSnap());
    const pause = () => setPlaying(false);
    api.on("select", update).on("reInit", update).on("pointerDown", pause);
    update();
    return () => {
      api.off("select", update).off("reInit", update).off("pointerDown", pause);
    };
  }, [api]);

  useEffect(() => {
    if (!api || !playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) api.scrollNext();
    }, 7500);
    return () => window.clearInterval(timer);
  }, [api, playing]);

  return (
    <div role="region" aria-label={t("gallery")} className={playing ? "fb-gallery fb-playing" : "fb-gallery"}>
      <div className="fb-viewport" ref={viewport}>
        <div className="fb-film">
          {photos.map(([src], i) => (
            <div key={src} className={i === current ? "fb-photo fb-current" : "fb-photo"}>
              <Image src={src} alt="" fill priority={i === 0}
                sizes="(max-width: 960px) 100vw, (max-width: 1280px) 46vw, 580px" />
            </div>
          ))}
        </div>
      </div>
      <div className="fb-caption">
        <div className="fb-bar">
          <span className="fb-place" aria-live={playing ? "off" : "polite"}>
            <MapPin size={19} aria-hidden="true" />
            {t(photos[current][1])}
            <span className="sr-only">{current + 1} / {photos.length}</span>
          </span>
          <div className="fb-controls">
            <button type="button" aria-label={t("previous")} onClick={() => { setPlaying(false); api?.scrollPrev(); }}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" aria-label={playing ? t("pause") : t("play")} onClick={() => setPlaying(p => !p)}>
              {playing ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <button type="button" aria-label={t("next")} onClick={() => { setPlaying(false); api?.scrollNext(); }}>
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
        <div className="fb-progress" aria-hidden="true">
          <span style={{ width: ((current + 1) / photos.length) * 100 + "%" }} />
        </div>
      </div>
    </div>
  );
}
