"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <ul>
      {items.map((it) => {
        const root = it.href === "/admin" || it.href === "/student";
        const active = root ? path === it.href : path === it.href || path.startsWith(it.href + "/");
        return (
          <li key={it.href}>
            <Link href={it.href} aria-current={active ? "page" : undefined} className={active ? "active" : undefined}>
              {it.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Hidden field carrying the current path so the language switch returns to the same page. */
export function BackField() {
  const path = usePathname();
  return <input type="hidden" name="back" value={path} />;
}
