import SiteLayout from "../(site)/layout";
import { NotFoundView } from "@/components/site/not-found-view";

export default function MissingNotFound() {
  return (
    <SiteLayout writer={null}>
      <NotFoundView />
    </SiteLayout>
  );
}
