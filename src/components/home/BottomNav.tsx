// Bottom bar on every viewer page, in the neon "lobby" look: five tiles — Home · Rooms · Today (the raised
// coral key in the middle) · Heroes · Profile. The current page's tile lights up green with corner brackets and
// a glow bar. Stories, rewards and My List are reached from Home / Discover and Profile; the wallet opens from
// the Ping balance in the top bar. `dots` puts a small red badge on a tile (e.g. today's card not drawn yet).

import Link from "next/link";
import { BoltIcon, HomeIcon, ProfileCardIcon, RoomsIcon, ShieldCheckIcon } from "@/components/brand/icons";
import { webCopy, type Locale } from "@/lib/web-copy";

export type NavKey = "home" | "rooms" | "today" | "people" | "profile" | "explore" | "rewards" | "list" | null;

const LABELS = {
  ar: { rooms: "الغرف", today: "اليوم", people: "الأبطال" },
  en: { rooms: "Rooms", today: "Today", people: "Heroes" },
} as const;

export function BottomNav({ locale, current, dots = {} }: { locale: Locale; current: NavKey; dots?: Partial<Record<"today" | "people" | "rooms", boolean>> }) {
  const t = webCopy(locale);
  const l = LABELS[locale];
  const cur = (k: NavKey) => (k === current ? ("page" as const) : undefined);
  const tile = (key: NavKey, href: string, label: string, icon: React.ReactNode, dot = false) => (
    <li>
      <Link href={href} className="nb-tile" aria-current={cur(key)}>
        {icon}
        <span>{label}</span>
        {dot ? <i className="nb-dot" aria-hidden="true" /> : null}
      </Link>
    </li>
  );
  return (
    <nav className="wc-nav nb" aria-label={t.navLabel}>
      <ul>
        {tile("home", "/", t.home, <HomeIcon size={24} />)}
        {tile("rooms", "/rooms", l.rooms, <RoomsIcon size={24} />, dots.rooms)}
        <li>
          <Link href="/today" className="nb-today" aria-current={cur("today")}>
            <span className="nb-key">
              <BoltIcon size={30} color="#fff" fill="#fff" />
              {dots.today ? <i className="nb-dot" aria-hidden="true" /> : null}
            </span>
            <span className="nb-today-label">{l.today}</span>
          </Link>
        </li>
        {tile("people", "/people", l.people, <ShieldCheckIcon size={24} />, dots.people)}
        {tile("profile", "/me", t.profile, <ProfileCardIcon size={24} />)}
      </ul>
    </nav>
  );
}
