import NextLink from "next/link";
import type { ComponentProps } from "react";

type SiteLinkProps = Omit<ComponentProps<typeof NextLink>, "prefetch">;

export default function SiteLink(props: SiteLinkProps) {
  return <NextLink {...props} prefetch={false} />;
}
