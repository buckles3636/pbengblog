import { redirect } from "next/navigation";
import { site } from "../../../../site/config";
import ProjectIdeas from "../../components/ProjectIdeas";

export const dynamic = "force-dynamic";

export default function Page() {
  if (site.ideasUrl) redirect(site.ideasUrl);
  return <ProjectIdeas />;
}
