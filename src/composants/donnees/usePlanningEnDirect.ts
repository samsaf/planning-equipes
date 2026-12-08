"use client";

/**
 * L'état du planning, lu dans le navigateur avec la clé publique et tenu à jour
 * par le temps réel : chaque écriture (interface, générateur, Claude) arrive ici
 * sans recharger la page.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import type { BesoinNonCouvert } from "@/domaine/generateur";
import type { Creneau, Etat, Origine } from "@/domaine/types";
import { aujourdhuiAParis } from "@/infra/horloge";
import { lireEtat } from "@/infra/supabase/lecture";
import {
  versAbsence,
  versAffectation,
  type LigneAbsence,
  type LigneAffectation,
  type LigneEvenement,
  type LigneRapport,
} from "@/infra/supabase/lignes";
import { clientNavigateur } from "@/infra/supabase/navigateur";
import { avecAbsence, avecAffectation, enTete, sansAbsence, sansAffectation } from "./etatLocal";

export interface EvenementJournal {
  id: string;
  creeLe: string;
  origine: Origine;
  type: string;
  message: string;
  serviceId: string | null;
  jour: string | null;
  creneau: Creneau | null;
}

export interface RapportEnregistre {
  id: string;
  serviceId: string;
  semaine: string;
  affectationsCreees: number;
  nonCouverts: BesoinNonCouvert[];
  creeLe: string;
}

export interface Direct {
  statut: "chargement" | "pret" | "erreur";
  etat: Etat | null;
  /** La date du jour à Paris, connue une fois dans le navigateur. */
  aujourdhui: string | null;
  /** Les derniers événements, le plus récent d'abord. */
  journal: EvenementJournal[];
  rapports: RapportEnregistre[];
  connexion: "en_cours" | "en_direct" | "interrompue";
  /** Les cases qui viennent de changer (clé « service|jour|créneau »). */
  recents: ReadonlySet<string>;
  /** Le dernier événement arrivé en direct, depuis l'ouverture de l'écran. */
  dernier: EvenementJournal | null;
  recharger: () => void;
  /** Affichage immédiat d'une modification, avant la confirmation du serveur. */
  modifier: (changement: (etat: Etat) => Etat) => void;
}

const TAILLE_DU_JOURNAL = 40;
const DUREE_MISE_EN_EVIDENCE_MS = 2000;

const cle = (ligne: Pick<LigneAffectation, "service_id" | "jour" | "creneau">) =>
  `${ligne.service_id}|${ligne.jour}|${ligne.creneau}`;

const versEvenement = (l: LigneEvenement): EvenementJournal => ({
  id: l.id,
  creeLe: l.cree_le,
  origine: l.origine,
  type: l.type,
  message: l.message,
  serviceId: l.service_id,
  jour: l.jour,
  creneau: l.creneau,
});

const versRapport = (l: LigneRapport): RapportEnregistre => ({
  id: l.id,
  serviceId: l.service_id,
  semaine: l.semaine,
  affectationsCreees: l.affectations_creees,
  nonCouverts: l.non_couverts ?? [],
  creeLe: l.cree_le,
});

export function usePlanningEnDirect(du: string, au: string): Direct {
  const [statut, setStatut] = useState<Direct["statut"]>("chargement");
  const [etat, setEtat] = useState<Etat | null>(null);
  const [aujourdhui, setAujourdhui] = useState<string | null>(null);
  const [journal, setJournal] = useState<EvenementJournal[]>([]);
  const [rapports, setRapports] = useState<RapportEnregistre[]>([]);
  const [connexion, setConnexion] = useState<Direct["connexion"]>("en_cours");
  const [recents, setRecents] = useState<ReadonlySet<string>>(new Set());
  const [dernier, setDernier] = useState<EvenementJournal | null>(null);

  const etatCourant = useRef<Etat | null>(null);
  const lecture = useRef(0);

  useEffect(() => {
    etatCourant.current = etat;
  }, [etat]);

  const mettreEnEvidence = useCallback((cles: string[]) => {
    if (cles.length === 0) return;
    setRecents((avant) => new Set([...avant, ...cles]));
    window.setTimeout(() => {
      setRecents((avant) => {
        const apres = new Set(avant);
        for (const c of cles) apres.delete(c);
        return apres;
      });
    }, DUREE_MISE_EN_EVIDENCE_MS);
  }, []);

  const charger = useCallback(async () => {
    const numero = ++lecture.current;
    try {
      const client = clientNavigateur();
      const [nouvelEtat, evenements, lesRapports] = await Promise.all([
        lireEtat(client, { du, au }),
        client
          .from("evenements")
          .select("id, cree_le, origine, type, message, service_id, jour, creneau")
          .order("cree_le", { ascending: false })
          .limit(TAILLE_DU_JOURNAL)
          .returns<LigneEvenement[]>(),
        client
          .from("rapports_generation")
          .select("id, service_id, semaine, affectations_creees, non_couverts, cree_le")
          .gte("semaine", du)
          .lte("semaine", au)
          .order("cree_le", { ascending: false })
          .limit(30)
          .returns<LigneRapport[]>(),
      ]);
      if (evenements.error) throw new Error(evenements.error.message);
      if (lesRapports.error) throw new Error(lesRapports.error.message);
      if (numero !== lecture.current) return; // une lecture plus récente est partie entre-temps
      setEtat(nouvelEtat);
      setJournal((evenements.data ?? []).map(versEvenement));
      setRapports((lesRapports.data ?? []).map(versRapport));
      setAujourdhui(aujourdhuiAParis());
      setStatut("pret");
    } catch (erreur) {
      console.error("[planning] lecture impossible", erreur);
      if (numero === lecture.current) setStatut((avant) => (avant === "pret" ? "pret" : "erreur"));
    }
  }, [du, au]);

  useEffect(() => {
    let client: ReturnType<typeof clientNavigateur>;
    try {
      client = clientNavigateur();
    } catch (erreur) {
      console.error("[planning]", erreur);
      queueMicrotask(() => setStatut("erreur"));
      return;
    }
    const dansLaFenetre = (jour: string) => jour >= du && jour <= au;

    const surAffectation = (charge: RealtimePostgresChangesPayload<LigneAffectation>) => {
      if (charge.eventType === "DELETE") {
        const id = charge.old.id;
        if (!id) return;
        const ancienne = etatCourant.current?.affectations.find((a) => a.id === id);
        if (ancienne) {
          mettreEnEvidence([`${ancienne.serviceId}|${ancienne.jour}|${ancienne.creneau}`]);
        }
        setEtat((avant) => (avant ? sansAffectation(avant, id) : avant));
        return;
      }
      const ligne = charge.new;
      const ancienne = etatCourant.current?.affectations.find((a) => a.id === ligne.id);
      const cles = [cle(ligne)];
      if (ancienne) cles.push(`${ancienne.serviceId}|${ancienne.jour}|${ancienne.creneau}`);
      mettreEnEvidence([...new Set(cles)]);
      setEtat((avant) => {
        if (!avant) return avant;
        return dansLaFenetre(ligne.jour) ? avecAffectation(avant, versAffectation(ligne)) : sansAffectation(avant, ligne.id);
      });
    };

    const surAbsence = (charge: RealtimePostgresChangesPayload<LigneAbsence>) => {
      if (charge.eventType === "DELETE") {
        const id = charge.old.id;
        if (id) setEtat((avant) => (avant ? sansAbsence(avant, id) : avant));
        return;
      }
      const ligne = charge.new;
      setEtat((avant) => (avant ? avecAbsence(avant, versAbsence(ligne)) : avant));
    };

    const surEvenement = (charge: RealtimePostgresChangesPayload<LigneEvenement>) => {
      if (charge.eventType === "DELETE") {
        const id = charge.old.id;
        if (id) setJournal((avant) => avant.filter((e) => e.id !== id));
        return;
      }
      const evenement = versEvenement(charge.new);
      setJournal((avant) => enTete(avant, evenement, TAILLE_DU_JOURNAL));
      setDernier(evenement);
      // Une réinitialisation ou une génération écrit beaucoup de lignes : on relit tout
      // pour être certain de ne rien avoir manqué.
      if (evenement.type === "reinitialisation" || evenement.type === "generation") void charger();
    };

    const surRapport = (charge: RealtimePostgresChangesPayload<LigneRapport>) => {
      if (charge.eventType === "DELETE") {
        const id = charge.old.id;
        if (id) setRapports((avant) => avant.filter((r) => r.id !== id));
        return;
      }
      const rapport = versRapport(charge.new);
      setRapports((avant) => enTete(avant, rapport, 30));
    };

    const canal = client
      .channel(`planning-${du}-${au}`)
      .on<LigneAffectation>("postgres_changes", { event: "*", schema: "public", table: "affectations" }, surAffectation)
      .on<LigneAbsence>("postgres_changes", { event: "*", schema: "public", table: "absences" }, surAbsence)
      .on<LigneEvenement>("postgres_changes", { event: "*", schema: "public", table: "evenements" }, surEvenement)
      .on<LigneRapport>("postgres_changes", { event: "*", schema: "public", table: "rapports_generation" }, surRapport)
      .subscribe((etatDuCanal) => {
        if (etatDuCanal === "SUBSCRIBED") {
          setConnexion("en_direct");
          // À la première connexion comme à chaque reconnexion, on relit : rien n'a pu être manqué.
          void charger();
        } else {
          setConnexion("interrompue");
        }
      });

    return () => {
      void client.removeChannel(canal);
    };
  }, [du, au, charger, mettreEnEvidence]);

  const modifier = useCallback((changement: (etat: Etat) => Etat) => {
    setEtat((avant) => (avant ? changement(avant) : avant));
  }, []);

  const recharger = useCallback(() => {
    setStatut((avant) => (avant === "erreur" ? "chargement" : avant));
    void charger();
  }, [charger]);

  return { statut, etat, aujourdhui, journal, rapports, connexion, recents, dernier, recharger, modifier };
}
