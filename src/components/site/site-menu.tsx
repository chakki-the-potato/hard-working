"use client";

import Link from "@/components/site/site-link";

const MENU_ID = "site-menu";

type SiteMenuProps = Readonly<{
  items: ReadonlyArray<Readonly<{ href: string; label: string }>>;
  pathname: string;
}>;

export function SiteMenu({ items, pathname }: SiteMenuProps) {
  return (
    <>
      <button className="qt-menu-button" popoverTarget={MENU_ID} type="button">
        메뉴
      </button>
      <nav
        aria-label="메뉴"
        className="qt-menu"
        id={MENU_ID}
        key={pathname}
        onClick={(event) => event.currentTarget.hidePopover()}
        popover="auto"
      >
        {items.map((item) => (
          <Link
            className={`qt-menu-link${pathname.startsWith(item.href) ? " is-active" : ""}`}
            href={item.href}
            key={item.href}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
