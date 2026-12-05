"use client"

import { useEffect, useState, type CSSProperties, type MouseEvent } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X } from "lucide-react"
import { LanguageSwitcher } from "@/components/language-switcher"
import { pickLocalized, useLanguage } from "@/lib/i18n/language-provider"
import { isLocalizedHomePath, localizePath, stripLocalePrefix } from "@/lib/i18n/routes"

type NavigationSetting = { menuKey: string; labelEn: string; labelVi: string; labelKo: string; href: string; visible: boolean; fontFamily?: string; fontSize?: string; fontWeight?: string; textColor?: string; hoverColor?: string }

export function Header({ navigationSettings = [] }: { navigationSettings?: NavigationSetting[] }) {
  const [open, setOpen] = useState(false)
  const { locale, t } = useLanguage()
  const pathname = usePathname()
  const [activeSection, setActiveSection] = useState("")
  const isHome = isLocalizedHomePath(pathname)
  const normalizedPathname = stripLocalePrefix(pathname)

  useEffect(() => {
    if (!isHome) return
    const sectionIds = ["top", "services", "experts", "faq", "reviews", "contact"]
    const updateActiveSection = () => {
      const visibleSections = sectionIds
        .map((id) => ({ id, top: document.getElementById(id)?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY }))
        .filter((section) => section.top <= 160)
      const current = visibleSections.at(-1)?.id ?? "top"
      setActiveSection(current === "top" ? "home" : current)
    }
    updateActiveSection()
    window.addEventListener("scroll", updateActiveSection, { passive: true })
    return () => window.removeEventListener("scroll", updateActiveSection)
  }, [pathname, isHome])

  const resolveHref = (href: string) => {
    if (href.startsWith("#")) return isHome ? href : `${localizePath("/", locale)}${href}`
    return localizePath(href, locale)
  }
  const isActive = (link: { menuKey: string; href: string }) => isHome
    ? (link.href.startsWith("#") ? activeSection === link.menuKey : false)
    : (link.href.startsWith("/") && normalizedPathname.startsWith(stripLocalePrefix(link.href)))
  const handleHashNavigation = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!href.startsWith("#") || !isHome) return

    event.preventDefault()
    const target = document.querySelector(href)
    if (target) {
      const headerOffset = 96
      const top = target.getBoundingClientRect().top + window.scrollY - headerOffset
      window.scrollTo({ top, behavior: "instant" })
    }
    setOpen(false)
    setActiveSection(href === "#top" ? "home" : href.slice(1))
  }

  const renderNavigationItem = (link: (typeof links)[number], className: string, style: CSSProperties) => {
    const href = resolveHref(link.href)
    const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
      handleHashNavigation(event, href)
      setOpen(false)
    }
    const props = { href, onClick, className, style }

    return href.startsWith("/") && !href.startsWith("//")
      ? <Link key={link.menuKey} {...props}>{link.label}</Link>
      : <a key={link.menuKey} {...props}>{link.label}</a>
  }

  const defaultLinks: NavigationSetting[] = [
    { menuKey: "home", labelEn: "HOME", labelVi: "TRANG CHỦ", labelKo: "홈", href: "#top", visible: true },
    { menuKey: "services", labelEn: t.nav.services, labelVi: t.nav.services, labelKo: t.nav.services, href: "#services", visible: true },
    { menuKey: "booking", labelEn: "Booking", labelVi: "Đặt lịch", labelKo: "예약", href: "/booking", visible: true },
    { menuKey: "experts", labelEn: t.nav.experts, labelVi: t.nav.experts, labelKo: t.nav.experts, href: "#experts", visible: true },
    { menuKey: "reviews", labelEn: t.nav.reviews, labelVi: t.nav.reviews, labelKo: t.nav.reviews, href: "#reviews", visible: true },
    { menuKey: "faq", labelEn: t.nav.faq, labelVi: t.nav.faq, labelKo: t.nav.faq, href: "#faq", visible: true },
    { menuKey: "contact", labelEn: t.nav.contact, labelVi: t.nav.contact, labelKo: t.nav.contact, href: "#contact", visible: true },
  ]
  const allowedMenuKeys = new Set(["home", "services", "experts", "contact", "faq", "reviews", "booking"])
  const configuredKeys = new Set(navigationSettings.map((link) => link.menuKey))
  const links = [...navigationSettings.filter((link) => allowedMenuKeys.has(link.menuKey)), ...defaultLinks.filter((link) => !configuredKeys.has(link.menuKey))]
    .filter((link) => allowedMenuKeys.has(link.menuKey) && link.visible)
    .map((link) => ({ ...link, label: pickLocalized({ en: link.labelEn, vi: link.labelVi, ko: link.labelKo }, locale) }))

  return (
    <header className="sticky top-0 z-50 border-b-2 border-[#d96b8a] bg-header-background backdrop-blur-md">
      <div className="mx-auto flex h-20 min-w-0 w-full max-w-[96rem] items-center justify-between gap-2 px-3 sm:h-24 sm:px-5 lg:h-24 lg:pr-5 lg:pl-12">
        <a href={resolveHref("#top")} onClick={(event) => handleHashNavigation(event, "#top")} className="group flex items-center" aria-label="Lotus Wellness home">
          <Image src="/images/lotus-wellness-logo.png" alt="Lotus Wellness Massage" width={150} height={112} priority className="h-14 max-w-[44vw] w-auto object-contain mix-blend-multiply sm:h-16 sm:max-w-none lg:h-24" />
        </a>
        <nav className="hidden items-center gap-5 lg:flex xl:gap-7" aria-label="Primary navigation">
          {links.map((link) => renderNavigationItem(
            link,
            `relative tracking-[0.08em] transition-colors ${locale === "en" || locale === "vi" ? "uppercase" : ""} ${isActive(link) ? "text-accent after:absolute after:-bottom-3 after:left-0 after:h-0.5 after:w-7 after:bg-accent" : "text-foreground/80"}`,
            { fontFamily: locale === "ko" ? '"Spoqa Han Sans Neo", "Noto Sans KR", sans-serif' : locale === "en" || locale === "vi" ? '"Palatino Linotype", Palatino, Georgia, serif' : link.fontFamily === "inherit" ? undefined : link.fontFamily, fontSize: locale === "vi" ? "1.15rem" : locale === "en" ? "1.15rem" : locale === "ko" ? "1.5rem" : (link.fontSize === "lg" ? "2.25rem" : link.fontSize === "md" ? "2rem" : "1.5rem"), fontWeight: locale === "ko" ? 600 : 500, color: isActive(link) ? "var(--accent)" : link.textColor === "inherit" ? undefined : link.textColor },
          ))}
        </nav>
        <div className="flex min-w-0 items-center lg:hidden">
          <LanguageSwitcher />
        </div>
        <button
          className="flex size-11 shrink-0 items-center justify-center lg:hidden"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        <div className="hidden items-center lg:flex">
          <LanguageSwitcher />
        </div>
      </div>
      {open && (
        <nav id="mobile-menu" className="border-t border-border bg-card px-5 py-6 lg:hidden" aria-label="Mobile navigation">
          <div className="flex flex-col gap-5">
            {links.map((link) => renderNavigationItem(
            link,
            `font-serif text-4xl font-bold ${locale === "en" ? "uppercase" : ""} ${isActive(link) ? "text-accent" : "text-foreground"}`,
            { fontFamily: link.fontFamily === "inherit" ? undefined : link.fontFamily, fontSize: locale === "vi" ? (link.fontSize === "lg" ? "2.2rem" : link.fontSize === "md" ? "1.9rem" : "1.6rem") : locale === "en" ? (link.fontSize === "lg" ? "2.7rem" : link.fontSize === "md" ? "2.25rem" : "1.8rem") : (link.fontSize === "lg" ? "3rem" : link.fontSize === "md" ? "2.5rem" : "2rem"), fontWeight: 800, color: isActive(link) || link.textColor === "inherit" ? undefined : link.textColor },
          ))}
          </div>
        </nav>
      )}
    </header>
  )
}
