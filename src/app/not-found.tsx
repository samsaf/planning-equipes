import Link from "next/link";
import { TitrePage } from "@/composants/charte";

/** Adresse inconnue ou date mal écrite : on le dit, et on ramène au planning. */
export default function Introuvable() {
  return (
    <>
      <TitrePage titre="Page introuvable" sousTitre="Cette adresse ne correspond à aucun écran du planning." />
      <p>
        <Link className="am-btn am-btn-secondaire" href="/planning">
          Revenir au planning
        </Link>
      </p>
    </>
  );
}
