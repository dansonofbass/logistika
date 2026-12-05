import { redirect } from "next/navigation";
import { headers } from "next/headers";
export default async function Root() {
  const language = (await headers())
    .get("accept-language")
    ?.split(",")[0]
    .split("-")[0];
  redirect(
    "/" + (["fa", "ru", "hy"].includes(language || "") ? language : "en"),
  );
}
