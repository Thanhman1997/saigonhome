"use client"

import { useState } from "react"
import Image from "next/image"
import {
  BadgeCheck,
  CalendarCheck,
  Flower2,
  Heart,
  HeartHandshake,
  Home,
  Leaf,
  Lock,
  Moon,
  Scale,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useLanguage, pickLocalized } from "@/lib/i18n/language-provider"
import type { getAboutContent, getLotusValues } from "@/lib/data"

type About = Awaited<ReturnType<typeof getAboutContent>>
type LotusValue = Awaited<ReturnType<typeof getLotusValues>>[number]
type ValueVisual = { image: string; icon: LucideIcon }

const ICON_MAP: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  home: Home,
  wallet: Wallet,
  lock: Lock,
  flower: Flower2,
  scale: Scale,
  moon: Moon,
  heart: Heart,
  leaf: Leaf,
}

const VALUE_VISUALS: Array<ValueVisual & { keywords: string[] }> = [
  { keywords: ["convenien", "tiện lợi", "편리"], image: "/images/value-convenience-home.webp", icon: CalendarCheck },
  { keywords: ["privacy", "riêng tư", "프라이버시", "사생활"], image: "/images/value-private-care.webp", icon: ShieldCheck },
  { keywords: ["healing", "chữa lành", "치유", "회복"], image: "/images/value-restorative-care.webp", icon: HeartHandshake },
  { keywords: ["professional", "chuyên nghiệp", "전문"], image: "/images/value-professional-therapist.webp", icon: BadgeCheck },
]

function getValueVisual(value: LotusValue, index: number): ValueVisual {
  const labels = `${value.textEn} ${value.textVi} ${value.textKo}`.toLocaleLowerCase()
  const matchingVisual = VALUE_VISUALS.find(({ keywords }) => keywords.some((keyword) => labels.includes(keyword)))
  if (matchingVisual) return matchingVisual

  const fallback = VALUE_VISUALS[index % VALUE_VISUALS.length]
  return { image: fallback.image, icon: ICON_MAP[value.icon] ?? fallback.icon }
}

function ValueCard({ title, image, icon: Icon }: { title: string; image: string; icon: LucideIcon }) {
  return (
    <article className="group flex min-h-28 w-full max-w-xs justify-self-end items-center gap-3 rounded-[1.25rem] border border-accent/15 bg-accent/10 px-3 py-3 transition-all duration-500 hover:-translate-y-1 hover:bg-accent/15">
      <div className="relative size-24 shrink-0 overflow-hidden rounded-full ring-2 ring-card">
        <Image src={image} alt="" fill sizes="6rem" className="object-cover transition-transform duration-500 group-hover:scale-110" />
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="size-5 shrink-0 text-accent" aria-hidden="true" />
        <h3 className="whitespace-nowrap font-serif text-3xl font-semibold leading-tight text-accent">{title}</h3>
      </div>
    </article>
  )
}

const ABOUT_IMAGE_FALLBACK = "/images/spa-massage.png"

function AboutHeroImage({ src }: { src: string }) {
  const [imageSrc, setImageSrc] = useState(src)

  return (
    <Image
      src={imageSrc}
      alt="Therapist delivering a calming massage at home"
      fill
      loading="lazy"
      className="object-cover transition-transform duration-700 hover:scale-105"
      onError={() => {
        if (imageSrc !== ABOUT_IMAGE_FALLBACK) setImageSrc(ABOUT_IMAGE_FALLBACK)
      }}
    />
  )
}

export function AboutSection({ about, values }: { about: About; values: LotusValue[] }) {
  const { t, locale } = useLanguage()

  const title = about ? pickLocalized({ en: about.titleEn, ko: about.titleKo, vi: about.titleVi }, locale) : t.about.title
  const bodyKey = locale === "ko" ? "bodyKo" : locale === "vi" ? "bodyVi" : "bodyEn"
  const body = about && about[bodyKey].length > 0 ? about[bodyKey] : t.about.body

  return (
    <section id="about" className="bg-header-background py-20 lg:py-28">
      <div className="mx-auto max-w-[80rem] px-8 lg:px-20">
        <div className="mx-auto max-w-3xl text-center">
          <Image src="/images/lotus-philosophy-logo.png" alt="Lotus Wellness" width={720} height={420} className="mx-auto mb-3 h-auto w-48 object-contain mix-blend-multiply sm:w-56 lg:w-64" loading="lazy" />
          <h2 className="section-heading mt-3 text-balance font-serif text-accent">{title}</h2>
          <div className="mt-8 flex flex-col gap-5 text-left">
            {body.map((paragraph, idx) => <p key={idx} className="text-pretty text-base leading-7 text-foreground/80 sm:text-lg">{paragraph}</p>)}
          </div>
        </div>
        <div className="mt-16 grid items-stretch gap-6 lg:grid-cols-[1.4fr_.6fr]">
          <div className="relative min-h-80 overflow-hidden rounded-2xl lg:min-h-[22rem]">
            <AboutHeroImage key={about?.imageUrl || ABOUT_IMAGE_FALLBACK} src={about?.imageUrl || ABOUT_IMAGE_FALLBACK} />
          </div>
          <div className="grid gap-3">
            {values.length > 0 ? values.map((value, index) => {
              const visual = getValueVisual(value, index)
              const text = pickLocalized({ en: value.textEn, ko: value.textKo, vi: value.textVi }, locale)
              return <ValueCard key={value.id} title={text} image={visual.image} icon={visual.icon} />
            }) : t.about.values.map((value, index) => {
              const visual = VALUE_VISUALS[index % VALUE_VISUALS.length]
              return <ValueCard key={value} title={value} image={visual.image} icon={visual.icon} />
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
