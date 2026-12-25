import { redirect } from "next/navigation";

/** The cypher is gone. Old links land on the beats. */
export default function CypherPage() {
  redirect("/beats");
}
