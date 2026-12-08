import { construireJeuDeDemo } from "../demo/jeuDeDemo";
import { contratDuDepot } from "./contratDepot";
import { DepotMemoire } from "./depotMemoire";

contratDuDepot("mémoire", async () => new DepotMemoire(construireJeuDeDemo("2026-12-08").etat));
